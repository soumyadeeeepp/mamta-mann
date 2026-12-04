// Failure lab: break the system on purpose and watch what it does. Judges can run every drill live.
import { esc, chip } from '../ui.js';

export async function render(root, { api, nav }) {
  const drills = await api.call('drills');
  const top = ['crisis_busy', 'someone_else', 'call_drop'];
  root.innerHTML = `<div class="grid" style="gap:16px">
    <div class="card"><div class="row" style="justify-content:space-between"><div><h3 style="margin:0">Break it on purpose</h3><div class="small muted">Each drill runs against the live engine and writes to the same audit chain. The top three are the most likely real-world failures.</div></div>
      <button class="btn primary" id="all">Run all ${Object.keys(drills).length} drills</button></div></div>
    <div class="lab" id="cards">${Object.entries(drills).map(([k, d]) => `<div class="card drill" id="d-${k}"><div class="row" style="justify-content:space-between"><span class="drill pillar">${esc(d.pillar)}</span>${top.includes(k) ? '<span class="pill warn">Top-3 risk</span>' : ''}</div><h4>${esc(d.title)}</h4><button class="btn" data-run="${k}">Run drill</button><div class="steps" id="s-${k}"></div></div>`).join('')}</div>
    <div class="card"><h3>Peak-day load test <span class="sub">complete calls through the real state machine, rules, case engine and audit chain</span></h3>
      <div class="row"><select id="n" style="width:auto"><option value="1000">1,000 calls</option><option value="3000" selected>3,000 calls</option><option value="10000">10,000 calls</option></select><button class="btn primary" id="load">Run load test</button><span id="lres" class="small"></span></div>
      <div class="tiny muted" style="margin-top:8px">All-India need at peak is ~51,000 calls/hour (2.5 crore births × 5 check-ins). The engine is not the bottleneck; phone lines and speech servers are, and both scale horizontally.</div></div></div>`;
  async function run(k) {
    const box = root.querySelector('#s-' + k);
    box.innerHTML = '<div class="small muted">Running…</div>';
    const r = await api.call('runDrill', k);
    box.innerHTML = r.steps.map((s) => `<div class="${s.kind}"><span class="at">${esc(s.at.replace(' IST', ''))}</span><span>${esc(s.text)}</span></div>`).join('') + (r.caseId ? `<button class="btn" data-case="${r.motherId}" style="margin-top:4px">Open case ${esc(r.caseId)} →</button>` : '');
    box.querySelector('[data-case]')?.addEventListener('click', (e) => nav('clinic/' + e.target.dataset.case));
  }
  root.querySelectorAll('[data-run]').forEach((b) => b.onclick = () => run(b.dataset.run));
  root.querySelector('#all').onclick = async () => { for (const k of Object.keys(drills)) await run(k); };
  root.querySelector('#load').onclick = async () => {
    const n = Number(root.querySelector('#n').value);
    root.querySelector('#lres').textContent = 'Running…';
    const r = await api.call('loadTest', n);
    root.querySelector('#lres').innerHTML = `<b>${r.calls.toLocaleString('en-IN')}</b> calls in <b>${r.ms} ms</b> → <b>${r.perMinute.toLocaleString('en-IN')} calls/min</b> on one CPU core · ${Object.entries(r.tiers).map(([t, v]) => `${['GREEN', 'AMBER', 'RED', 'CRISIS'].includes(t) ? chip(t) : t} ${v}`).join(' ')} · audit ${r.auditEntries.toLocaleString('en-IN')} entries ${r.auditOk ? '✓ intact' : '✗'}`;
  };
}
