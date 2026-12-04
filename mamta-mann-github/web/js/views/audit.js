// Hash-chained audit log: every decision, view, consent change and escalation, verifiable by anyone.
import { esc, fmtDateTime, toast } from '../ui.js';

export async function render(root, { api }) {
  async function draw(tampered = null) {
    const v = await api.call('verifyAudit');
    const log = await api.call('auditLog', 150);
    root.innerHTML = `<div class="grid" style="gap:16px">
      <div class="card"><div class="row" style="justify-content:space-between">
        <div class="verify ${v.ok ? 'ok' : 'bad'}">${v.ok ? `✓ Chain intact · ${v.length} entries · head ${esc(v.head.slice(0, 16))}…` : `✗ Chain broken at entry #${v.brokenAt} (${esc(v.reason)}) — tampering detected`}</div>
        <div class="row"><button class="btn" id="verify">Re-verify</button><button class="btn danger" id="tamper">Tamper with an old entry</button></div></div>
        <p class="small muted" style="margin:10px 0 0">Each entry stores the SHA-256 hash of the one before it, so changing any past decision breaks every hash after it. Names and phone numbers never enter the log; mothers appear as pseudonyms (<span class="mono">m_…</span>).${tampered ? ` <b style="color:#B83431">You edited entry #${tampered}. Use “Reset demo” (top right) to restore.</b>` : ''}</p></div>
      <div class="card" style="padding:0"><div class="chain">
        <div class="blk" style="font-size:11px;text-transform:uppercase;letter-spacing:.7px;color:var(--muted)"><span>#</span><span>Time (IST)</span><span>Actor</span><span>Action · details</span><span>Hash ← prev</span></div>
        ${log.map((e) => `<div class="blk ${!v.ok && e.seq >= v.brokenAt ? 'bad' : ''}"><span class="mono">${e.seq}</span><span class="small">${fmtDateTime(e.ts)}</span><span class="small"><b>${esc(e.actor)}</b></span>
          <span class="small"><b>${esc(e.action.replace(/_/g, ' '))}</b> ${e.subject ? `<span class="mono muted">${esc(e.subject)}</span>` : ''}<br><span class="tiny muted">${esc(JSON.stringify(e.details).slice(0, 150))}</span></span>
          <span class="mono tiny">${esc(e.hash.slice(0, 10))}…<br><span class="muted">← ${esc(e.prev.slice(0, 10))}…</span></span></div>`).join('')}</div></div></div>`;
    root.querySelector('#verify').onclick = () => draw(tampered);
    root.querySelector('#tamper').onclick = async () => { const r = await api.call('tamperDemo'); toast(`Edited entry #${r.seq}. Verification now says: ${r.ok ? 'ok' : 'BROKEN at #' + r.brokenAt}`, 4500); draw(r.seq); };
  }
  await draw();
}
