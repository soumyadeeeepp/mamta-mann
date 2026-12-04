// ASHA's phone app: today's visits in priority order, why each mother was flagged, what to say,
// a Behavioural Activation checklist, assisted check-ins, and an offline queue that syncs safely.
import { esc, chip, rel, fmtTime, toast, ROLE_LABEL } from '../ui.js';
import { QUESTIONS, LANGS, t, options } from '../../../engine/i18n.js';

const BA = ['Ask how her days usually go, from morning to night', 'Together, pick ONE small thing she used to enjoy (sitting in the sun with the baby, calling her mother, a short walk)', 'Fix when she will do it this week', 'If she agrees, ask one family member to give her that time', 'Tell her when you will come back (and that 14416 is free, any time)'];

export async function render(root, { api, params }) {
  let snap = await api.call('snapshot');
  const firstMother = params[0] && snap.mothers[params[0]];
  const st = { ashaId: firstMother ? firstMother.ashaId : 'asha_sunita', tab: 'today', sel: null, offline: false, queue: loadQ(), lastSync: null, assisted: null };
  if (firstMother) {
    const c = Object.values(snap.cases).find((x) => x.motherId === firstMother.id && x.status !== 'resolved');
    if (c) st.sel = c.id;
  }
  function loadQ() { try { return JSON.parse(localStorage.getItem('mm-asha-queue') || '[]'); } catch { return []; } }
  function saveQ() { try { localStorage.setItem('mm-asha-queue', JSON.stringify(st.queue)); } catch { /* memory only */ } }

  root.innerHTML = `<div class="ashawrap"><div class="smart"><div class="scr" id="scr"></div></div><div class="grid" id="side" style="gap:14px"></div></div>`;
  const scr = root.querySelector('#scr'), side = root.querySelector('#side');

  async function act(op) {
    op.opId = `op-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (st.offline) { st.queue.push(op); saveQ(); toast(`Saved on the phone (no network). ${st.queue.length} action(s) will sync later.`); return draw(); }
    const r = await api.call('syncAshaQueue', st.ashaId, [op]);
    toast(r[0].status === 'applied' ? 'Saved and sent to the PHC' : r[0].status);
    snap = await api.call('snapshot');
    draw();
  }

  async function sync() {
    if (!st.queue.length) return;
    const ops = [...st.queue];
    const r1 = await api.call('syncAshaQueue', st.ashaId, ops);
    const r2 = await api.call('syncAshaQueue', st.ashaId, ops); // phones retry; the server must not double-apply
    st.lastSync = { applied: r1.filter((x) => x.status === 'applied').length, dup: r2.filter((x) => x.status === 'duplicate_ignored').length, n: ops.length };
    st.queue = []; saveQ();
    snap = await api.call('snapshot');
    toast(`Synced ${st.lastSync.applied} action(s). A retry of the same queue was ignored (${st.lastSync.dup} duplicates) — nothing happens twice.`, 4500);
    draw();
  }

  async function draw() {
    const asha = snap.ashas[st.ashaId];
    const plan = await api.call('ashaPlan', st.ashaId);
    const now = snap.clock;
    const myMothers = Object.values(snap.mothers).filter((m) => m.ashaId === st.ashaId && m.status !== 'erased');
    let body = '';
    if (st.assisted) body = assistedForm(st.assisted);
    else if (st.sel) body = await detail(st.sel, now);
    else if (st.tab === 'today') {
      body = plan.visits.length ? plan.visits.map((v) => `<div class="visit" data-case="${v.caseId}"><div class="top2"><b>${esc(v.mother.firstName)} ${esc(v.mother.lastName)}</b>${chip(v.tier)}</div>
        <div class="small" style="margin:4px 0">${esc(v.title)}</div>
        <div class="row tiny muted" style="justify-content:space-between"><span>${esc(v.mother.village)} · walk ${v.walkMin} min</span><span class="due ${v.dueAt < now ? 'late' : ''}">due ${rel(v.dueAt, now)}</span></div></div>`).join('')
        + (plan.deferred.length ? `<div class="tiny muted">+${plan.deferred.length} lower-priority visit(s) moved to tomorrow (4-hour day).</div>` : '')
        : '<div class="empty">No visits due today.</div>';
      body = `<div class="tiny muted" style="padding:0 2px">Ordered by urgency × deadline × risk, fitted into your 4 hours including walking. ${plan.usedMin} of ${plan.budgetMin} min planned.</div>` + body;
    } else if (st.tab === 'mothers') {
      body = myMothers.map((m) => `<div class="visit"><div class="top2"><b>${esc(m.firstName)} ${esc(m.lastName)}</b>${chip(m.lastTier || 'GREEN')}</div><div class="tiny muted">${esc(m.village)} · ${LANGS[m.lang].native} · day ${Math.round((now - m.deliveryAt) / 86400000)} · ${m.phoneType} phone${m.sharedPhone ? ', shared' : ''}</div>
        <div class="row" style="margin-top:6px;justify-content:space-between"><span class="tiny">Next call: ${m.nextCallAt ? rel(m.nextCallAt, now) : 'paused'}</span><button class="btn" style="padding:4px 9px;font-size:12px" data-assist="${m.id}">Assisted check-in</button></div></div>`).join('');
    } else {
      const sms = (await api.call('smsLog', 120)).filter((x) => x.to === 'asha' && x.ashaId === st.ashaId);
      body = `<div class="tiny muted">When there is no data network, alerts arrive as one SMS. The app decodes it — no internet needed.</div>` + (sms.length ? sms.map((x) => { const p = x.text.split('|'); return `<div class="visit"><div class="mono" style="font-size:11px;word-break:break-all">${esc(x.text)}</div><div class="small" style="margin-top:6px">→ ${chip({ C: 'CRISIS', R: 'RED', A: 'AMBER', G: 'GREEN' }[p[1]] || 'GREEN')} <b>${esc(p[3])}</b>, ${esc(p[4])} · case ${esc(p[2])}</div></div>`; }).join('') : '<div class="empty">No SMS alerts</div>');
    }
    scr.innerHTML = `<div class="sb"><span>${fmtTime(now)}</span><span>${st.offline ? 'no network' : '▂▄▆ 4G'} · 61%</span></div>
      <div class="app-h"><div class="row"><div><b>${esc(asha.name)}</b><div class="tiny" style="opacity:.8">ASHA · ${esc(snap.facilities[asha.facility].name)}</div></div>
      <button class="btn" id="net" style="padding:5px 10px;font-size:12px;background:rgba(255,255,255,.15);color:#fff;border-color:rgba(255,255,255,.25)">${st.offline ? 'Go online' : 'Go offline'}</button></div></div>
      ${st.offline || st.queue.length ? `<div class="offline-bar"><span>${st.offline ? 'Offline mode' : 'Back online'} · ${st.queue.length} queued</span>${!st.offline && st.queue.length ? '<button class="btn" id="sync" style="padding:2px 8px;font-size:11px">Sync now</button>' : ''}</div>` : ''}
      ${st.sel || st.assisted ? '' : `<div class="app-tabs"><button data-tab="today" class="${st.tab === 'today' ? 'on' : ''}">Today (${plan.visits.length})</button><button data-tab="mothers" class="${st.tab === 'mothers' ? 'on' : ''}">Mothers</button><button data-tab="sms" class="${st.tab === 'sms' ? 'on' : ''}">SMS alerts</button></div>`}
      <div class="app-body">${body}</div>`;
    scr.querySelector('#net').onclick = () => { st.offline = !st.offline; draw(); };
    scr.querySelector('#sync')?.addEventListener('click', sync);
    scr.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { st.tab = b.dataset.tab; draw(); });
    scr.querySelectorAll('[data-case]').forEach((b) => b.onclick = () => { st.sel = b.dataset.case; draw(); });
    scr.querySelectorAll('[data-assist]').forEach((b) => b.onclick = () => { st.assisted = { motherId: b.dataset.assist, answers: Array(10).fill(null) }; draw(); });
    wireDetail();
    drawSide(asha, plan, now);
  }

  async function detail(caseId, now) {
    const c = snap.cases[caseId];
    if (!c) { st.sel = null; return ''; }
    const m = snap.mothers[c.motherId];
    const tp = await api.call('talkingPoints', m.id);
    const tasks = c.tasks.filter((x) => x.status !== 'done' && ((x.escalatedTo || x.role) === 'asha' || x.role === 'asha'));
    const last = m.history.at(-1);
    return `<button class="btn ghost" id="back" style="align-self:flex-start;padding:4px 8px">← Back</button>
      <div class="visit"><div class="top2"><b>${esc(m.firstName)} ${esc(m.lastName)}, ${m.age}</b>${chip(c.tier)}</div>
      <div class="tiny muted">${esc(m.village)} · baby ${m.baby.sex === 'F' ? 'girl' : 'boy'}, day ${Math.round((now - m.deliveryAt) / 86400000)} · speaks ${LANGS[m.lang].native}${m.sharedPhone ? ' · <b>shared phone: talk in private</b>' : ''}</div></div>
      <div class="visit"><b class="small">Why she needs you</b><ul class="small" style="margin:6px 0 0;padding-left:16px">${(c.reasons || []).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      ${last ? `<div class="tiny muted" style="margin-top:6px">Check-in score ${last.epds}/30 · ${last.channel === 'asha_assisted' ? 'assisted' : 'phone'} · ${rel(last.at, now).replace('late', 'ago')}</div>` : ''}</div>
      ${tp.length ? `<div class="visit"><b class="small">What she told the call</b>${tp.slice(0, 4).map((x) => `<div class="small" style="margin-top:6px"><b>${esc(x.domain)}</b>: ${esc(x.level)}<div class="tiny muted">${esc(x.question)}</div></div>`).join('')}</div>` : ''}
      <div class="visit"><b class="small">Open gently</b><div class="small" style="margin-top:4px">“Didi, I came to see <i>you</i> today, not only the baby. Many mothers feel tired and low after a birth. It is common, and it gets better with help.”</div></div>
      <div class="visit ba"><b class="small">Behavioural Activation · session 1</b><ul style="list-style:none;padding:0;margin:6px 0 0" class="small">${BA.map((x, i) => `<li><label><input type="checkbox" data-ba="${i}">${esc(x)}</label></li>`).join('')}</ul></div>
      ${tasks.map((tk) => `<div class="visit"><div class="small"><b>${esc(tk.title)}</b></div><div class="tiny muted">due ${rel(tk.dueAt, now)} · ${tk.status}${tk.escalations?.length ? ` · <span style="color:#B83431">escalated to ${esc(ROLE_LABEL[tk.escalatedTo])}</span>` : ''}</div>
        <div class="row" style="margin-top:8px">${tk.status === 'pending' ? `<button class="btn primary" data-ack="${tk.id}" style="padding:6px 10px">Acknowledge</button>` : ''}<button class="btn" data-done="${tk.id}" style="padding:6px 10px">Mark visited</button></div></div>`).join('')}
      <div class="visit" style="background:#FFF4F4;border-color:#F3C9C8"><b class="small">If she is not safe right now</b><div class="tiny" style="margin-top:4px">Stay with her. Call <b>14416</b> (Tele-MANAS) or <b>112</b>. Then tap below — the doctor is alerted instantly.</div><button class="btn danger" id="unsafe" style="margin-top:8px;padding:6px 10px">Escalate to the doctor now</button></div>
      <textarea id="note" rows="2" placeholder="Visit note (stays inside the health system)…"></textarea>`;
  }

  function wireDetail() {
    scr.querySelector('#back')?.addEventListener('click', () => { st.sel = null; st.assisted = null; draw(); });
    scr.querySelectorAll('[data-ack]').forEach((b) => b.onclick = () => act({ type: 'ack', caseId: st.sel, taskId: b.dataset.ack }));
    scr.querySelectorAll('[data-done]').forEach((b) => b.onclick = () => act({ type: 'done', caseId: st.sel, taskId: b.dataset.done, note: scr.querySelector('#note')?.value || 'Visited; BA session 1 done.' }));
    scr.querySelector('#unsafe')?.addEventListener('click', () => act({ type: 'note', caseId: st.sel, note: 'ASHA: mother NOT safe — urgent doctor review requested' }).then(() => toast('Doctor alerted. Stay with her; 14416 / 112.')));
    scr.querySelectorAll('[data-opt]').forEach((b) => b.onclick = () => { const [q, v] = b.dataset.opt.split(':').map(Number); st.assisted.answers[q] = v; draw(); });
    scr.querySelector('#submitAssist')?.addEventListener('click', async () => {
      const r = await api.call('assistedScreen', st.assisted.motherId, st.assisted.answers, `asha:${st.ashaId}`);
      toast(r.blocked ? r.reason : `Assisted check-in saved: ${r.assessment.epds}/30 · ${r.assessment.tier}`);
      st.assisted = null; snap = await api.call('snapshot'); draw();
    });
  }

  function assistedForm(a) {
    const m = snap.mothers[a.motherId];
    const done = a.answers.every((x) => x != null);
    return `<button class="btn ghost" id="back" style="align-self:flex-start;padding:4px 8px">← Back</button>
      <div class="visit"><b>Assisted check-in · ${esc(m.firstName)}</b><div class="tiny muted">Read each question aloud in ${LANGS[m.lang].native}, tap her answer. Works offline. Same rules, same safety path.</div></div>
      ${QUESTIONS.map((q, i) => `<div class="visit"><div class="small"><b>Q${i + 1}.</b> ${esc(t(m.lang, q.id))}</div><div class="row" style="margin-top:6px;gap:5px">${options(m.lang, i).map((o, k) => `<button class="btn ${a.answers[i] === k ? 'primary' : ''}" style="padding:4px 8px;font-size:11.5px" data-opt="${i}:${k}">${esc(o)}</button>`).join('')}</div></div>`).join('')}
      <button class="btn primary" id="submitAssist" ${done ? '' : 'disabled'}>Save check-in</button>`;
  }

  function drawSide(asha, plan, now) {
    side.innerHTML = `<div class="card"><h3>ASHA</h3><select id="ashaSel">${Object.values(snap.ashas).map((a) => `<option value="${a.id}" ${a.id === st.ashaId ? 'selected' : ''}>${esc(a.name)} · ${esc(snap.facilities[a.facility].name)}</option>`).join('')}</select>
      <p class="small muted" style="margin:10px 0 0">ASHAs are the human heart of Mamta Mann. The AI does the calling and sorting, so her time goes to the mothers who need her most, with the words to start the conversation.</p></div>
      <div class="card"><h3>Why the order?</h3><div class="small">Each visit is scored <span class="kbd">tier weight × deadline urgency × (1 + model risk)</span>, then fitted into her available hours with walking time between hamlets. Crisis visits always fit.</div>
      <table style="margin-top:10px"><tr><th>#</th><th>Mother</th><th>Tier</th><th>ETA</th></tr>${plan.visits.map((v, i) => `<tr><td>${i + 1}</td><td>${esc(v.mother.firstName)}</td><td>${chip(v.tier)}</td><td class="small">+${v.etaMin} min</td></tr>`).join('') || '<tr><td colspan="4" class="muted small">No visits</td></tr>'}</table></div>
      <div class="card"><h3>Works on a weak network</h3><div class="small">Tap <b>Go offline</b>, then acknowledge a visit. The action is stored on the phone with a unique id. When the network returns, <b>Sync now</b> sends the queue — and the app deliberately sends it <i>twice</i> to prove the server never applies an action twice.</div>
      ${st.lastSync ? `<div class="pill ok" style="margin-top:8px;display:inline-block">Last sync: ${st.lastSync.applied} applied · ${st.lastSync.dup} duplicate(s) ignored</div>` : ''}</div>`;
    side.querySelector('#ashaSel').onchange = (e) => { st.ashaId = e.target.value; st.sel = null; st.assisted = null; draw(); };
  }

  const off = api.on(async (ev) => { if (['case', 'escalation', 'assessment', 'reset'].includes(ev.type)) { snap = await api.call('snapshot'); draw(); } });
  await draw();
  return off;
}
