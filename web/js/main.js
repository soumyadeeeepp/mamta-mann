import { createApi } from './api.js';
import { el, $, $$, icon, fmtDateTime, toast } from './ui.js';
import * as story from './views/story.js';
import * as call from './views/call.js';
import * as asha from './views/asha.js';
import * as clinic from './views/clinic.js';
import * as district from './views/district.js';
import * as lab from './views/lab.js';
import * as privacy from './views/privacy.js';
import * as audit from './views/audit.js';
import * as about from './views/about.js';

const ROUTES = {
  '': { view: story, title: 'The problem', icon: 'story', sec: 'Experience' },
  call: { view: call, title: 'Take the call', icon: 'call', sec: 'Experience' },
  asha: { view: asha, title: 'ASHA app', icon: 'asha', sec: 'Care team' },
  clinic: { view: clinic, title: 'Clinician console', icon: 'clinic', sec: 'Care team' },
  district: { view: district, title: 'District dashboard', icon: 'district', sec: 'Care team' },
  lab: { view: lab, title: 'Failure lab', icon: 'lab', sec: 'Trust' },
  privacy: { view: privacy, title: 'Her data & consent', icon: 'privacy', sec: 'Trust' },
  audit: { view: audit, title: 'Audit chain', icon: 'audit', sec: 'Trust' },
  about: { view: about, title: 'How it works', icon: 'about', sec: 'Trust' },
};

async function boot() {
  const api = await createApi();
  const app = $('#app');
  let secs = '';
  let last = null;
  for (const [k, r] of Object.entries(ROUTES)) {
    if (r.sec !== last) { secs += `<div class="sec">${r.sec}</div>`; last = r.sec; }
    secs += `<a href="#/${k}" data-r="${k}">${icon(r.icon)}<span>${r.title}</span></a>`;
  }
  app.innerHTML = `
  <div class="shell">
    <nav class="rail">
      <div class="brand"><div class="mark"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.3-9.4C1.4 8 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.7 1.2-1.6 2.8-2.7 4.8-2.7 3.6 0 5.8 3.5 4.5 7.1C19.5 16.4 12 21 12 21z" fill="#fff"/></svg></div>
        <div><b>Mamta Mann</b><small>ममता मन · a mother's mind</small></div></div>
      <div class="nav">${secs}</div>
      <div class="foot">Mamta Mann prototype<br><span style="opacity:.7">Synthetic data only. Not a medical device.</span></div>
    </nav>
    <div>
      <header class="top"><h1 id="ttl"></h1><span class="sp"></span>
        <span class="mode" id="mode" title="Demo mode runs everything in this browser tab. Connected mode uses the Node server.">${api.mode === 'connected' ? '● Connected to server' : '● Demo mode (runs in your browser)'}</span>
        <div class="clock" title="Simulated time: fast-forward to watch deadlines and escalations happen"><span id="clk">—</span>
          <button data-adv="60">+1 h</button><button data-adv="1440">+1 day</button></div>
        <button class="btn ghost" id="reset" title="Restore the demo data">Reset demo</button>
      </header>
      <main class="main" id="view"></main>
    </div>
  </div>`;

  let cleanup = null;
  const ctx = { api, nav: (p) => { location.hash = '#/' + p; }, toast };
  async function tickClock() { try { const o = await api.call('overview'); $('#clk').textContent = fmtDateTime(o.clock) + ' IST'; } catch { /* ignore */ } }
  async function route() {
    const [key, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
    const r = ROUTES[key] ? key : '';
    $$('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === r));
    $('#ttl').textContent = ROUTES[r].title;
    if (cleanup) { try { cleanup(); } catch { /* ignore */ } }
    const v = $('#view');
    v.innerHTML = '';
    v.scrollTop = 0; window.scrollTo(0, 0);
    cleanup = await ROUTES[r].view.render(v, { ...ctx, params: rest });
    tickClock();
  }
  $$('[data-adv]').forEach((b) => b.onclick = async () => { await api.call('advance', Number(b.dataset.adv)); toast(`Time moved forward ${b.textContent.replace('+', '')}. Deadlines and escalations re-checked.`); route(); });
  $('#reset').onclick = async () => { await api.call('reset'); toast('Demo data restored'); route(); };
  api.on((ev) => { if (ev.type === 'clock' || ev.type === 'reset') tickClock(); });
  window.addEventListener('hashchange', route);
  route();
}

boot().catch((e) => { document.body.innerHTML = `<pre style="padding:20px">Failed to start: ${e.message}</pre>`; console.error(e); });
