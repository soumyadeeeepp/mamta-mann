// Clinician console: the queue of mothers who need a person, with deadlines, escalations,
// explanations, trends, approvals for irreversible steps, and FHIR export.
import { esc, chip, rel, fmtDateTime, lineChart, drawer, closeDrawer, toast, ROLE_LABEL } from '../ui.js';
import { QUESTIONS, LANGS } from '../../../engine/i18n.js';

export async function render(root, { api, params }) {
  const st = { facility: '', role: '', actor: 'mo' };
  let snap = await api.call('snapshot');
  root.innerHTML = `<div class="grid" style="gap:16px">
    <div class="card"><div class="row" style="justify-content:space-between">
      <div class="row"><select id="fac" style="width:auto"><option value="">All facilities</option>${Object.values(snap.facilities).map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>
      <select id="role" style="width:auto"><option value="">All roles</option>${Object.entries(ROLE_LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="row small">Acting as <select id="actor" style="width:auto"><option value="mo">Medical Officer</option><option value="counsellor">Tele-MANAS counsellor</option><option value="anm">ANM</option><option value="asha">ASHA</option></select></div></div></div>
    <div class="grid g4" id="kpis"></div>
    <div class="card"><h3>Mothers who need a person <span class="sub">sorted by tier, then deadline</span></h3><div id="q"></div></div></div>`;
  const $ = (s) => root.querySelector(s);

  async function draw() {
    snap = await api.call('snapshot');
    const cases = await api.call('listCases', { facility: st.facility || null, role: st.role || null });
    const now = snap.clock;
    const open = cases.length, crisis = cases.filter((c) => c.tier === 'CRISIS').length, red = cases.filter((c) => c.tier === 'RED').length, overdue = cases.filter((c) => c.overdue).length;
    $('#kpis').innerHTML = [[open, 'open cases'], [crisis, 'safety-now (crisis)'], [red, 'needs care (red)'], [overdue, 'with a missed deadline']].map(([v, l], i) => `<div class="card kpi"><b style="color:${i === 1 && v ? 'var(--crisis)' : i === 3 && v ? 'var(--red)' : ''}">${v}</b><span>${l}</span></div>`).join('');
    $('#q').innerHTML = cases.length ? `<table><tr><th>Tier</th><th>Mother</th><th>Why</th><th>Next step</th><th>Deadline</th><th></th></tr>${cases.map((c) => {
      const m = c.mother; const next = c.tasks.filter((x) => x.status !== 'done').sort((a, b) => a.dueAt - b.dueAt)[0];
      const esc2 = c.tasks.some((x) => x.escalations?.length);
      return `<tr class="click" data-c="${c.id}"><td>${chip(c.tier)}</td><td><b>${esc(m.firstName)} ${esc(m.lastName)}</b><div class="tiny muted">${esc(m.village)} · ${LANGS[m.lang]?.native || ''} · ${esc(snap.facilities[c.facility]?.name || '')}</div></td>
        <td class="small">${esc(c.reasons?.[0] || '')}${c.reasons?.length > 1 ? ` <span class="muted">+${c.reasons.length - 1}</span>` : ''}</td>
        <td class="small">${next ? `<b>${ROLE_LABEL[next.escalatedTo || next.role]}</b>: ${esc(next.title)}` : '<span class="muted">All tasks done</span>'}</td>
        <td class="small">${next ? `<span class="${next.status === 'pending' && now > next.ackBy ? 'pill bad' : 'pill'}">${rel(next.dueAt, now)}</span>` : ''} ${esc2 ? '<span class="pill warn">escalated</span>' : ''}</td><td>›</td></tr>`;
    }).join('')}</table>` : '<div class="empty">No open cases for this filter.</div>';
    root.querySelectorAll('[data-c]').forEach((r) => r.onclick = () => open_(r.dataset.c));
  }

  async function open_(caseId) {
    const actor = `${st.actor}:${snap.cases[caseId].facility}`;
    const m = await api.call('viewRecord', snap.cases[caseId].motherId, actor); // logged: she can see who viewed her record
    snap = await api.call('snapshot');
    const c = snap.cases[caseId];
    const now = snap.clock;
    const hist = m.history.slice(-8);
    const last = hist.at(-1);
    const approvals = Object.values(snap.approvals).filter((a) => a.caseId === caseId);
    const d = drawer(`<div class="row" style="justify-content:space-between"><div><div class="tiny muted">${esc(c.id)} · opened ${fmtDateTime(c.createdAt)}</div><h2 style="margin:4px 0">${esc(m.firstName)} ${esc(m.lastName)} ${chip(c.tier)}</h2>
      <div class="small muted">${m.age} y · ${esc(m.village)}, ${esc(snap.facilities[c.facility].name)} · ${LANGS[m.lang].native} · baby day ${Math.round((now - m.deliveryAt) / 86400000)} · ASHA ${esc(snap.ashas[m.ashaId].name)}</div></div><button class="btn ghost" id="x">✕</button></div>
      <div class="notice" style="margin:12px 0">You opened this record as <b>${esc(actor)}</b>. This view was written to the audit chain, and she can see it in “Who saw my record”.</div>
      <div class="grid g2"><div class="card"><h3>Check-in scores</h3>${lineChart(hist.map((h) => h.epds), { bands: [{ from: 13, to: 30, color: '#FBE5E4', label: '≥13 probable' }, { from: 10, to: 13, color: '#FCF1D8', label: '10–12 possible' }], labels: hist.map((h) => new Date(h.at + 19800000).toUTCString().slice(5, 11)), w: 330, h: 170 })}</div>
      <div class="card"><h3>Last answers <span class="sub">0 fine … 3 most of the time</span></h3>${last ? QUESTIONS.map((q, i) => `<div style="display:grid;grid-template-columns:1fr 70px;gap:8px;align-items:center;font-size:12px;margin:3px 0"><span>${esc(q.domain)}</span><div style="display:flex;gap:2px">${[0, 1, 2].map((k) => `<i style="flex:1;height:8px;border-radius:3px;background:${(last.answers[i] ?? -1) > k ? (i === 9 ? '#8E1B3A' : '#D9534F') : '#EEE8DF'}"></i>`).join('')}</div></div>`).join('') : '<div class="muted small">—</div>'}</div></div>
      <div class="card" style="margin-top:14px"><h3>Why this case exists</h3><ul class="small" style="margin:0;padding-left:18px">${c.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <div class="tiny muted" style="margin-top:6px">Safety tiers come from fixed rules. The model score (${c.p != null ? (c.p * 100).toFixed(0) + '%' : 'n/a'}) only orders work. Voice notes are experimental and can only add a review.</div></div>
      <div class="card" style="margin-top:14px"><h3>Tasks &amp; deadlines</h3>${c.tasks.map((tk) => `<div style="padding:9px 0;border-bottom:1px solid var(--line-2)"><div class="row" style="justify-content:space-between"><b class="small">${esc(tk.title)}</b><span class="pill ${tk.status === 'done' ? 'ok' : tk.status === 'pending' && now > tk.ackBy ? 'bad' : ''}">${tk.status}</span></div>
        <div class="tiny muted">${ROLE_LABEL[tk.role]}${tk.escalatedTo ? ` → escalated to <b style="color:#B83431">${ROLE_LABEL[tk.escalatedTo]}</b>` : ''} · due ${rel(tk.dueAt, now)} · acknowledge by ${fmtDateTime(tk.ackBy)}</div>
        ${tk.status !== 'done' ? `<div class="row" style="margin-top:6px">${tk.status === 'pending' ? `<button class="btn" data-ack="${tk.id}">Acknowledge</button>` : ''}<button class="btn" data-done="${tk.id}">Mark done</button></div>` : tk.note ? `<div class="tiny" style="margin-top:4px">Note: ${esc(tk.note)}</div>` : ''}</div>`).join('')}</div>
      <div class="card" style="margin-top:14px"><h3>Decisions that need a named human</h3>
        <div class="row"><button class="btn" id="ref">Request psychiatry referral</button><button class="btn" id="fam">Contact family (needs her consent)</button><button class="btn" id="close">Close case</button></div>
        <div style="margin-top:10px">${approvals.map((a) => `<div class="row small" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line-2)"><span><b>${esc(a.action.replace(/_/g, ' '))}</b> · requested by ${esc(a.requestedBy)} · <span class="pill ${a.status === 'approved' ? 'ok' : a.status === 'rejected' ? 'bad' : 'warn'}">${a.status}</span></span>${a.status === 'pending' ? `<span class="row"><button class="btn" data-ap="${a.id}" data-ok="1">Approve</button><button class="btn" data-ap="${a.id}" data-ok="0">Reject</button></span>` : `<span class="tiny muted">${esc(a.decidedBy || '')}</span>`}</div>`).join('') || '<div class="tiny muted">No pending approvals. Only a Medical Officer can approve these, and every decision is audited.</div>'}</div></div>
      <div class="card" style="margin-top:14px"><h3>Notes</h3>${c.notes.map((n) => `<div class="small" style="margin:4px 0"><b>${esc(n.by)}</b> <span class="tiny muted">${fmtDateTime(n.at)}</span><br>${esc(n.text)}</div>`).join('') || '<div class="tiny muted">No notes yet.</div>'}
        <div class="row" style="margin-top:8px"><input type="text" id="note" placeholder="Add a clinical note…"><button class="btn" id="addn">Add</button></div></div>
      <div class="card" style="margin-top:14px"><h3>Interoperability <span class="sub">HL7 FHIR R4 · LOINC 71354-5</span></h3><div class="small muted">Send this case to an ABDM-compliant EMR, JANANI/RCH or Tele-MANAS without anyone re-typing it. Names never leave; a pseudonymous id travels.</div>
        <button class="btn" id="fhir" style="margin-top:8px">Show FHIR bundle</button><div id="fhirOut"></div></div>`);
    const q = (s) => d.querySelector(s);
    q('#x').onclick = closeDrawer;
    d.querySelectorAll('[data-ack]').forEach((b) => b.onclick = async () => { await api.call('ackTask', caseId, b.dataset.ack, actor); toast('Acknowledged'); open_(caseId); draw(); });
    d.querySelectorAll('[data-done]').forEach((b) => b.onclick = async () => { await api.call('completeTask', caseId, b.dataset.done, actor, q('#note').value || ''); toast('Marked done'); open_(caseId); draw(); });
    q('#ref').onclick = async () => { await api.call('requestApproval', caseId, 'psychiatry_referral', actor, 'District hospital psychiatry OPD'); open_(caseId); };
    q('#fam').onclick = async () => { const r = await api.call('requestApproval', caseId, 'family_contact', actor); if (r.refused) toast(r.reason, 4500); open_(caseId); };
    q('#close').onclick = async () => { const r = await api.call('resolveCase', caseId, actor); toast(r.status === 'pending' ? 'Closing a RED/CRISIS case needs Medical Officer approval — request created.' : 'Case closed'); open_(caseId); draw(); };
    d.querySelectorAll('[data-ap]').forEach((b) => b.onclick = async () => { const r = await api.call('decide', b.dataset.ap, actor, b.dataset.ok === '1'); if (r.refused) toast(r.reason, 4500); else toast(`Decision recorded by ${actor}`); open_(caseId); draw(); });
    q('#addn').onclick = async () => { const v = q('#note').value.trim(); if (!v) return; await api.call('addNote', caseId, actor, v); open_(caseId); };
    q('#fhir').onclick = async () => { const b = await api.call('fhirBundle', caseId); q('#fhirOut').innerHTML = `<pre class="json">${esc(JSON.stringify(b, null, 2))}</pre>`; };
  }

  $('#fac').onchange = (e) => { st.facility = e.target.value; draw(); };
  $('#role').onchange = (e) => { st.role = e.target.value; draw(); };
  $('#actor').onchange = (e) => { st.actor = e.target.value; };
  const off = api.on((ev) => { if (['case', 'escalation', 'assessment', 'reset', 'clock'].includes(ev.type)) draw(); });
  await draw();
  if (params[0]) { const c = Object.values(snap.cases).find((x) => x.motherId === params[0] && x.status !== 'resolved'); if (c) open_(c.id); }
  return () => { off(); closeDrawer(); };
}
