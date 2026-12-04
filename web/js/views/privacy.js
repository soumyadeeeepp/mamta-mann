// The mother's side: what is held about her, who looked at it, consent per purpose, stop everything,
// and her plain-language status ("what happens next") — the same text the IVR reads out on a missed call.
import { esc, chip, fmtDateTime, toast } from '../ui.js';
import { PURPOSES } from '../../../engine/consent.js';
import { LANGS } from '../../../engine/i18n.js';

export async function render(root, { api, params }) {
  let snap = await api.call('snapshot');
  const list = Object.values(snap.mothers).filter((m) => m.status !== 'erased');
  let id = params[0] && snap.mothers[params[0]] ? params[0] : list.find((m) => m.firstName === 'Rina')?.id || list[0].id;
  async function draw() {
    snap = await api.call('snapshot');
    const m = snap.mothers[id];
    const mine = await api.call('exportMyData', id);
    const status = await api.call('motherStatus', id);
    const c = m.consent;
    root.innerHTML = `<div class="grid g2" style="align-items:start">
      <div class="grid" style="gap:16px">
        <div class="card"><h3>Whose data?</h3><select id="who">${list.map((x) => `<option value="${x.id}" ${x.id === id ? 'selected' : ''}>${esc(x.firstName)} ${esc(x.lastName)} · ${esc(x.village)}</option>`).join('')}</select>
          <p class="small muted" style="margin:10px 0 0">On a basic phone she reaches this by giving a free missed call and pressing <span class="kbd">5</span>; her ASHA can show it on her app. Under the DPDP Act 2023 she can see, correct and erase her data and withdraw consent as easily as she gave it.</p></div>
        <div class="card"><h3>What happens next for ${esc(m.firstName)} <span class="sub">read out in ${LANGS[m.lang].native}</span></h3>${status.lines.map((l) => `<div class="small" style="margin:6px 0">• ${esc(l)}</div>`).join('')}</div>
        <div class="card"><h3>Consent, purpose by purpose</h3>
          ${c.withdrawnAll ? `<div class="notice">All calls stopped. Data will be erased on <b>${fmtDateTime(c.erasureDueAt)}</b> unless she restarts. <button class="btn" id="restore" style="margin-left:6px">Restart</button></div>` : ''}
          ${Object.entries(PURPOSES).map(([k, p]) => `<div class="consent-row"><div><b class="small">${esc(p.label)}</b><div class="tiny muted">${p.required ? 'Needed for the service' : 'Optional'} · kept ${p.retentionDays} days · changed ${fmtDateTime(c.purposes[k].at)} via ${esc(c.purposes[k].channel)}</div></div><button class="switch ${c.purposes[k].granted ? 'on' : ''}" data-p="${k}" ${c.withdrawnAll ? 'disabled' : ''}></button></div>`).join('')}
          ${c.withdrawnAll ? '' : '<button class="btn danger" id="stop" style="margin-top:12px">Stop all calls &amp; erase my data</button>'}
          <div class="tiny muted" style="margin-top:8px">Turning off voice measurements deletes the stored numbers immediately. There are never recordings to delete.</div></div>
      </div>
      <div class="grid" style="gap:16px">
        <div class="card"><h3>Everything held about ${esc(m.firstName)} <span class="sub">right to access</span></h3>
          <table><tr><th>Field</th><th>Value</th></tr>${Object.entries(mine.you).map(([k, v]) => `<tr><td class="small">${esc(k)}</td><td class="small">${esc(v)}</td></tr>`).join('')}
          <tr><td class="small">check-ins</td><td class="small">${mine.checkIns.map((x) => `${esc(x.date)}: ${x.score}/30 (${esc(x.result)})`).join('<br>') || '—'}</td></tr>
          <tr><td class="small">voice</td><td class="small">${esc(mine.voiceMeasurements)}</td></tr></table></div>
        <div class="card"><h3>Who saw my record</h3>${mine.whoSawYourRecord.length ? `<table><tr><th>When</th><th>Who</th></tr>${mine.whoSawYourRecord.map((x) => `<tr><td class="small">${esc(x.when)}</td><td class="small">${esc(x.who)}</td></tr>`).join('')}</table>` : '<div class="small muted">Nobody has opened this record yet. Open her case in the clinician console and come back: the view appears here.</div>'}</div>
        <div class="card"><h3>What a shared phone sees</h3><div class="small">SMS to her number never mention mood or mental health:</div><div class="mono" style="margin-top:8px;font-size:11.5px;background:#FBF8F3;padding:10px;border-radius:8px">Health Centre: ${esc(snap.ashas[m.ashaId].name.split(' ')[0])} didi will meet you soon for mother &amp; baby care. Free help 24x7: 14416</div>
          <div class="small" style="margin-top:8px">If someone else answers a call, they hear only a vaccination reminder. Pressing <span class="kbd">9</span> at any time ends the call the same way.</div></div>
      </div></div>`;
    root.querySelector('#who').onchange = (e) => { id = e.target.value; draw(); };
    root.querySelectorAll('[data-p]').forEach((b) => b.onclick = async () => { await api.call('setConsent', id, b.dataset.p, !b.classList.contains('on'), 'mother_status_view'); toast('Consent updated and written to the audit chain'); draw(); });
    root.querySelector('#stop')?.addEventListener('click', async () => { await api.call('withdraw', id, 'mother_status_view'); toast('Calls stopped. Erasure scheduled in 7 days.'); draw(); });
    root.querySelector('#restore')?.addEventListener('click', async () => { await api.call('restore', id, 'mother_status_view'); toast('Restarted'); draw(); });
  }
  await draw();
}
