"""Train Mamta Mann's follow-up prioritisation model on SYNTHETIC data and export it to engine/model.js.

What the model does: estimates the probability that a mother's next screen (2 weeks later) will be
in the probable-depression range (score >= 13), from today's screen, its trend, context flags and the
experimental voice signal. It is used ONLY to order follow-up work inside a tier and to flag
"watch" mothers for an ASHA visit. Safety-critical routing (self-harm, score >= 13) is done by fixed
rules in engine/risk.js and is never delegated to this model.

The data-generating process below is a stated assumption, not evidence. Real coefficients must come
from a consented pilot (see docs/MODEL_CARD.md).
"""
import json, os, datetime
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, brier_score_loss
from sklearn.calibration import calibration_curve

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(20261204)
N = 24000
LANGS = np.array(["en", "hi", "bn", "or", "ta"])
lang = rng.choice(LANGS, size=N, p=[0.12, 0.38, 0.17, 0.18, 0.15])

history = rng.random(N) < 0.12
support_low = rng.random(N) < 0.25
ipv = rng.random(N) < 0.12
infant_unwell = rng.random(N) < 0.10
adolescent = rng.random(N) < 0.08

s0 = rng.normal(0, 1, N) + 0.9 * history + 0.6 * support_low + 0.8 * ipv + 0.4 * infant_unwell + 0.3 * adolescent - 0.55
drift_prev = rng.normal(0.10, 0.6, N)
drift = rng.normal(0.15 * (support_low + ipv) - 0.10, 0.6, N)
s1 = s0 + drift

def epds_from(s):
    return np.clip(np.round(8.0 + 4.2 * s + rng.normal(0, 2.2, len(s))), 0, 30)

epds_now = epds_from(s0)
# Assumption under test in the pilot: some mothers under-report on a questionnaire because of stigma
# ("masking"). Masking is likelier with intimate-partner violence or low support. The voice signal is
# not affected by masking, which is the only reason it is in the model at all.
mask = rng.random(N) < (0.12 + 0.15 * ipv + 0.08 * support_low)
epds_now = np.clip(epds_now - mask * rng.integers(3, 8, N), 0, 30)
epds_prev = epds_from(s0 - drift_prev)
epds_next = epds_from(s1)
anx = np.clip(np.round(3 + 1.4 * s0 + rng.normal(0, 1.2, N)), 0, 9)
p_i10 = 1 / (1 + np.exp(-(-4.2 + 1.3 * s0)))
item10 = np.where(rng.random(N) < p_i10, rng.choice([1, 2, 3], size=N, p=[0.6, 0.3, 0.1]), 0)
anx = np.clip(anx - mask * rng.integers(1, 4, N), 0, 9)          # masking also lowers the anxiety items
item10 = np.where(mask & (rng.random(N) < 0.5), 0, item10)       # and hides some self-harm answers
voice_avail = rng.random(N) < 0.7
voice_z = np.where(voice_avail, 0.45 * s0 + rng.normal(0, 0.9, N), 0.0)
missed = rng.poisson(0.3 + 0.25 * np.maximum(s0, 0))
days_pp = rng.uniform(10, 90, N)

y = (epds_next >= 13).astype(int)

FEATURES = ["epds", "anx", "item10", "delta", "voice_z", "voice_avail", "missed", "history", "support_low", "ipv", "infant_unwell", "adolescent", "days_pp"]

def design(idx=None):
    X = np.column_stack([
        epds_now / 30, anx / 9, item10 / 3, np.clip(epds_now - epds_prev, -15, 15) / 15,
        np.clip(voice_z, -3, 3) / 3, voice_avail.astype(float), np.minimum(missed, 5) / 5,
        history, support_low, ipv, infant_unwell, adolescent, days_pp / 90,
    ]).astype(float)
    return X if idx is None else X[idx]

X = design()
perm = rng.permutation(N)
tr, te = perm[: int(0.75 * N)], perm[int(0.75 * N):]
model = LogisticRegression(C=1.0, max_iter=2000).fit(X[tr], y[tr])
p = model.predict_proba(X[te])[:, 1]
auc = roc_auc_score(y[te], p)
brier = brier_score_loss(y[te], p)

base = LogisticRegression(max_iter=1000).fit(X[tr][:, [0]], y[tr])
auc_epds_only = roc_auc_score(y[te], base.predict_proba(X[te][:, [0]])[:, 1])
no_voice = [i for i, f in enumerate(FEATURES) if f not in ("voice_z", "voice_avail")]
nv = LogisticRegression(max_iter=2000).fit(X[tr][:, no_voice], y[tr])
auc_no_voice = roc_auc_score(y[te], nv.predict_proba(X[te][:, no_voice])[:, 1])

THR = 0.35
by_lang = {}
for L in LANGS:
    m = lang[te] == L
    by_lang[str(L)] = {
        "n": int(m.sum()),
        "auc": round(float(roc_auc_score(y[te][m], p[m])), 3),
        "flag_rate": round(float((p[m] >= THR).mean()), 3),
        "base_rate": round(float(y[te][m].mean()), 3),
    }
sens = float(((p >= THR) & (y[te] == 1)).sum() / max(1, (y[te] == 1).sum()))
spec = float(((p < THR) & (y[te] == 0)).sum() / max(1, (y[te] == 0).sum()))
p_nv = nv.predict_proba(X[te][:, no_voice])[:, 1]
mm = mask[te] & (y[te] == 1)
masked_recall_voice = float((p[mm] >= THR).mean())
masked_recall_novoice = float((p_nv[mm] >= THR).mean())
rule = voice_avail & (voice_z >= 1.0) & (epds_now >= 7)
missed_by_screen = (y == 1) & (epds_now < 10)
voice_rule = {
    "screen_misses_per_1000": round(float(missed_by_screen.mean() * 1000), 1),
    "recovered_share": round(float(rule[missed_by_screen].mean()), 3),
    "extra_reviews_per_100_low_risk": round(float((rule & (y == 0) & (epds_now < 10)).mean() * 100), 2),
}
frac_pos, mean_pred = calibration_curve(y[te], p, n_bins=10, strategy="quantile")

out = {
    "version": "mm-risk-0.3-synthetic",
    "trained": datetime.date.today().isoformat(),
    "features": FEATURES,
    "coef": {f: round(float(c), 4) for f, c in zip(FEATURES, model.coef_[0])},
    "intercept": round(float(model.intercept_[0]), 4),
    "threshold_watch": THR,
    "metrics": {
        "n_train": int(len(tr)), "n_test": int(len(te)), "prevalence": round(float(y.mean()), 3),
        "auc": round(float(auc), 3), "auc_epds_only": round(float(auc_epds_only), 3), "auc_without_voice": round(float(auc_no_voice), 3),
        "brier": round(float(brier), 4),
        "masked_cases_test": int(mm.sum()), "masked_recall_with_voice": round(masked_recall_voice, 3), "masked_recall_without_voice": round(masked_recall_novoice, 3), "sensitivity_at_thr": round(sens, 3), "specificity_at_thr": round(spec, 3),
        "by_language": by_lang,
        "voice_attention_rule": voice_rule,
        "calibration": {"mean_pred": [round(float(x), 3) for x in mean_pred], "frac_pos": [round(float(x), 3) for x in frac_pos]},
    },
    "data": "SYNTHETIC — generated by scripts/train_risk_model.py; not clinical evidence",
}
with open(os.path.join(ROOT, "engine", "model.js"), "w", encoding="utf-8") as fh:
    fh.write("// AUTO-GENERATED by scripts/train_risk_model.py — do not edit by hand.\n")
    fh.write("// Trained on SYNTHETIC data. Used only to order follow-up work; never to decide safety routing.\n")
    fh.write("export const MODEL = " + json.dumps(out, indent=2, ensure_ascii=False) + ";\n")
os.makedirs(os.path.join(ROOT, "docs"), exist_ok=True)
with open(os.path.join(ROOT, "docs", "model_metrics.json"), "w") as fh:
    json.dump(out["metrics"], fh, indent=2)

try:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(1, 2, figsize=(9, 3.6), dpi=160)
    ax[0].plot([0, 1], [0, 1], "--", color="#9aa4ad", lw=1)
    ax[0].plot(mean_pred, frac_pos, "o-", color="#0F5E6E", lw=2)
    ax[0].set_title("Calibration (synthetic hold-out)", fontsize=10)
    ax[0].set_xlabel("Predicted probability"); ax[0].set_ylabel("Observed rate")
    names = ["Screen score only", "Without voice", "Full model"]
    vals = [auc_epds_only, auc_no_voice, auc]
    ax[1].barh(names, vals, color=["#cfd8dc", "#9fc1c8", "#0F5E6E"])
    for i, v in enumerate(vals):
        ax[1].text(v + 0.005, i, f"{v:.3f}", va="center", fontsize=9)
    ax[1].set_xlim(0.5, 1.0); ax[1].set_title("AUC: next-screen risk", fontsize=10)
    for a in ax: a.spines[["top", "right"]].set_visible(False)
    fig.tight_layout(); fig.savefig(os.path.join(ROOT, "docs", "model_eval.png"))
except Exception as e:  # pragma: no cover
    print("plot skipped:", e)

print(json.dumps(out["metrics"], indent=1)[:900])
print("coef", out["coef"], "intercept", out["intercept"])
