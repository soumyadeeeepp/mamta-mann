// One API, two transports. "Connected" talks to server/server.js (shared state across devices, SSE).
// "Standalone" runs the very same engine inside this browser tab (GitHub Pages, offline, any static host).
import { Backend } from '../../engine/backend.js';
import { runDrill, DRILLS } from '../../engine/drills.js';

const KEY = 'mamta-mann-demo-state-v1';

class LocalApi {
  constructor() {
    this.mode = 'standalone';
    let state = null;
    try { const raw = localStorage.getItem(KEY); if (raw) state = JSON.parse(raw); } catch { state = null; }
    this.make(state);
  }
  make(state) {
    let t = null;
    const persist = (s) => { clearTimeout(t); t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable: demo keeps running in memory */ } }, 300); };
    this.b = new Backend({ state, persist });
    this.subs = this.subs || new Set();
    this.b.on((ev) => this.subs.forEach((fn) => fn(ev)));
  }
  async call(method, ...args) {
    if (method === 'runDrill') return runDrill(this.b, ...args);
    if (method === 'drills') return DRILLS;
    if (method === 'reset') { try { localStorage.removeItem(KEY); } catch { /* ignore */ } this.make(null); this.subs.forEach((fn) => fn({ type: 'reset' })); return true; }
    if (method === 'snapshot') return structuredClone({ clock: this.b.now(), mothers: this.b.state.mothers, ashas: this.b.state.ashas, facilities: this.b.state.facilities, districts: this.b.state.districts, cases: this.b.state.cases, approvals: this.b.state.approvals, telemanasAvailable: this.b.state.telemanasAvailable });
    const fn = this.b[method];
    if (typeof fn !== 'function') throw new Error('unknown method ' + method);
    return structuredClone(fn.apply(this.b, args));
  }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
}

class HttpApi {
  constructor() {
    this.mode = 'connected';
    this.subs = new Set();
    try {
      const es = new EventSource('/api/events');
      es.onmessage = (m) => { const ev = JSON.parse(m.data); this.subs.forEach((fn) => fn(ev)); };
    } catch { /* live updates optional */ }
  }
  async call(method, ...args) {
    const r = await fetch('/api/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ method, args }) });
    const j = await r.json();
    if (j.error) throw new Error(j.error);
    if (method === 'reset') this.subs.forEach((fn) => fn({ type: 'reset' }));
    return j.result;
  }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
}

export async function createApi() {
  if (location.protocol.startsWith('http')) {
    try {
      const ctl = new AbortController();
      setTimeout(() => ctl.abort(), 1200);
      const r = await fetch('/api/health', { cache: 'no-store', signal: ctl.signal });
      if (r.ok && (await r.json()).ok) return new HttpApi();
    } catch { /* no server: fall back to standalone */ }
  }
  return new LocalApi();
}
