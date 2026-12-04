// District dashboard: coverage, risk mix, deadlines kept, fairness across languages, model card, cost & rollout.
import { esc, columns, barsH, fmtDateTime } from '../ui.js';
import { LANGS } from '../../../engine/i18n.js';
import { costModel, ASSUMPTIONS } from '../../../engine/cost.js';

export async function render(root, { api, nav }) {
  async function draw() {
    const o = await api.call('overview');
    const snap = await api.call('snapshot');
    const c = costModel();
    const m = o.model;
    const tierTotal = Object.values(o.tiers).reduce((a, b) => a + b, 0) || 1;
    const colors = { GREEN: '#2E9E6B', AMBER: '#E0A11B', RED: '#D9534F', CRISIS: '#8E1B3A' };
    root.innerHTML = `<div class="grid" style="gap:16px">
    <div class="grid g4">
      ${[[o.mothers, 'mothers enrolled (2 pilot districts)'], [o.screened30, 'checked in, last 30 days'], [o.openCases, 'open cases with a named owner'], [`${o.slaOnTime}%`, 'deadlines met on time'],
        [`${o.basicPhoneShare}%`, 'on a basic (non-smart) phone'], [o.escalations, 'automatic escalations'], [`₹${c.perScreen}`, 'running cost per check-in'], [o.audit.ok ? '✓ intact' : '✗ broken', `audit chain · ${o.audit.length} entries`]]
        .map(([v, l]) => `<div class="card kpi"><b>${v}</b><span>${l}</span></div>`).join('')}
    </div>
    <div class="grid g2">
      <div class="card"><h3>Where mothers are today <span class="sub">latest check-in tier</span></h3>
        <div class="bars">${Object.entries(o.tiers).map(([k, v]) => `<div style="width:${(100 * v) / tierTotal}%;background:${colors[k]}" title="${k} ${v}"></div>`).join('')}</div>
        <div class="legend">${Object.entries(o.tiers).map(([k, v]) => `<span><i style="background:${colors[k]}"></i>${k} ${v}</span>`).join('')}</div>
        <h3 style="margin-top:18px">Weekly check-ins vs flagged</h3>${columns([o.trend.map((x) => x.screens), o.trend.map((x) => x.flagged)], { labels: o.trend.map((x) => 'W' + x.week), colors: ['#0F5E6E', '#D4456C'] })}
        <div class="legend"><span><i style="background:#0F5E6E"></i>check-ins</span><span><i style="background:#D4456C"></i>flagged for a person</span></div></div>
      <div class="card"><h3>Fairness across languages <span class="sub">does any language get more or fewer flags?</span></h3>
        <table><tr><th>Language</th><th>Mothers</th><th>Flagged now</th><th>Model AUC*</th><th>Model flag rate*</th></tr>
        ${Object.entries(o.byLang).map(([l, v]) => `<tr><td>${LANGS[l].native} <span class="muted small">${LANGS[l].name}</span></td><td>${v.mothers}</td><td>${Math.round((100 * v.flagged) / v.mothers)}%</td><td>${m.by_language[l]?.auc ?? '—'}</td><td>${m.by_language[l] ? Math.round(m.by_language[l].flag_rate * 100) + '%' : '—'}</td></tr>`).join('')}</table>
        <div class="tiny muted" style="margin-top:6px">“Flagged now” uses this tiny synthetic pilot (n=${o.mothers}), so it swings a lot. *Model columns use the synthetic hold-out set (n=${m.n_test}); a gap of more than 5 points between languages blocks a model release.</div>
        <h3 style="margin-top:16px">By pilot district</h3>${Object.entries(o.byDistrict).map(([d, v]) => `<div class="small" style="margin:6px 0"><b>${esc(snap.districts[d].name)}, ${esc(snap.districts[d].state)}</b> · ${v.mothers} mothers · ${v.screened} checked in · ${v.flagged} flagged</div>`).join('')}</div>
    </div>
    <div class="grid g2">
      <div class="card"><h3>Model card <span class="sub">${esc(m.version || o.model.version)} · trained on SYNTHETIC data</span></h3>
        <div class="grid g3" style="gap:10px"><div class="kpi"><b>${m.auc}</b><span>AUC, next-screen risk</span></div><div class="kpi"><b>${m.auc_epds_only}</b><span>AUC, score alone</span></div><div class="kpi"><b>${m.brier}</b><span>Brier score</span></div></div>
        <p class="small" style="margin:10px 0 0">The model <b>never decides safety</b>. Self-harm, score ≥ 13 and crisis words are fixed rules. The model only orders follow-up and can add a “watch” visit (threshold 35%: sensitivity ${Math.round(m.sensitivity_at_thr * 100)}%, specificity ${Math.round(m.specificity_at_thr * 100)}%).</p>
        <p class="small">Voice attention rule (experimental): recovers <b>${Math.round(m.voice_attention_rule.recovered_share * 100)}%</b> of high-risk mothers the questionnaire misses, at a cost of <b>${m.voice_attention_rule.extra_reviews_per_100_low_risk}</b> extra ASHA reviews per 100 low-risk mothers (synthetic). Proving this on consented pilot data is the first research question.</p></div>
      <div class="card"><h3>Running cost &amp; scale <span class="sub">assumptions are editable in engine/cost.js</span></h3>
        ${barsH(Object.entries(c.breakdown).map(([k, v]) => ({ label: { telephony: 'Phone minutes (with retries)', sms: 'SMS', speechAi: 'Speech AI (self-hosted)', computeStorage: 'Compute & storage', opsSupport: 'Ops & support' }[k], value: v })), { fmt: (v) => '₹' + v })}
        <div class="small" style="margin-top:10px">= <b>₹${c.perScreen}</b> per check-in · <b>₹${c.perMother}</b> per mother (${ASSUMPTIONS.screensPerMother} check-ins) · <b>₹${c.districtYearLakh} lakh</b> a year for a district with ${ASSUMPTIONS.birthsPerYearDistrict.toLocaleString('en-IN')} births (~${c.callsPerDayDistrict} calls/day).</div>
        <div class="small" style="margin-top:6px">All-India (2.5 crore births): ~${c.national.callsPerDay.toLocaleString('en-IN')} calls/day, peak ~${c.national.peakCallsPerHour.toLocaleString('en-IN')}/hour, ~${c.national.concurrentAtPeak.toLocaleString('en-IN')} concurrent lines · ₹${c.national.yearCostCr} crore/year.</div>
        <button class="btn" style="margin-top:10px" id="toLab">Run the peak-day load test →</button></div>
    </div>
    <div class="card"><h3>First-district rollout</h3>
      <div class="grid g4" style="gap:12px">${[
        ['Month 0–1', 'Ethics & partners', 'IEC approval; MoU with District Health Society; Tele-MANAS cell & PHC MOs named as escalation owners; validated EPDS translations licensed.'],
        ['Month 2–3', 'Pilot: 2 blocks', 'Rajnagar + Pattamundai (Kendrapara). ~400 mothers. ASHAs trained in 1 day. Clinician double-checks every RED/CRISIS.'],
        ['Month 4–6', 'Prove it', 'Measure reach, time-to-human, missed-case rate vs usual care; recalibrate model on consented data; fairness audit per language.'],
        ['Month 7–12', 'District, then state', 'Whole district (assumed ~25,000 births a year, ~₹7.6 lakh a year), then Chengalpattu (TN) as the second-language template; handover to NHM.'],
      ].map(([a, b, c2]) => `<div><div class="tiny" style="color:var(--teal);font-weight:700;letter-spacing:1px">${a.toUpperCase()}</div><b>${b}</b><div class="small muted" style="margin-top:4px">${c2}</div></div>`).join('')}</div></div>
    <div class="tiny muted">Data as of ${fmtDateTime(o.clock)} IST (simulated clock). All mothers, names and numbers are synthetic.</div></div>`;
    root.querySelector('#toLab').onclick = () => nav('lab');
  }
  const off = api.on((ev) => { if (['assessment', 'escalation', 'clock', 'reset'].includes(ev.type)) draw(); });
  await draw();
  return off;
}
