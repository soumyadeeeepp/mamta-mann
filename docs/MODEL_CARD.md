# Model card: Mamta Mann follow-up prioritisation model

**Version:** mm-risk-0.3-synthetic · **Code:** `scripts/train_risk_model.py` → `engine/model.js`

## What it is for
It estimates the probability that a mother's **next** check-in (2 weeks later) will be ≥ 13 (probable-depression range). It is used **only** to order follow-up work inside a tier, and to add a "watch" ASHA visit (threshold 35%).

## What it is NOT for
Safety routing. Self-harm answers, screen ≥ 13, a fast rise and crisis words are **fixed rules** in `engine/risk.js`. The model cannot lower a tier, close a case or contact anyone.

## Features
Today's score, anxiety items, item 10, change since the last call, voice composite (if consented), missed calls, context flags (history, low support, violence at home, infant unwell, adolescent mother) and days since birth.

## Data
**Synthetic only.** 24,000 generated mothers. The generating assumptions are in the script, including that some mothers under-report on a questionnaire ("masking") while their voice does not. These are assumptions, not evidence.

## Results (synthetic hold-out, n = 6000)
| Metric | Value |
|---|---|
| AUC, full model | 0.877 |
| AUC, screen score alone | 0.842 |
| AUC, without voice | 0.876 |
| Brier score | 0.0985 |
| Sensitivity / specificity at 35% | 0.604 / 0.915 |
| AUC by language | en 0.881, hi 0.873, bn 0.875, or 0.88, ta 0.884 |

**Voice attention rule** (flatter than her own baseline, z ≥ 1, and screen ≥ 7 → human review): recovers 12% of high-risk mothers the questionnaire misses, at 1.82 extra reviews per 100 low-risk mothers. On this synthetic data the voice adds almost nothing to the model's overall AUC. That is why it is only an attention flag.

![Evaluation](model_eval.png)

## Before any real use
Ethics approval; a consented pilot; recalibration on pilot data; a fairness audit by language, age and district. If any language's AUC or flag rate differs by more than 5 points, the release is blocked. Re-validation every 6 months.
