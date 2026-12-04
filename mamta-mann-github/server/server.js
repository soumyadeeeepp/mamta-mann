// Zero-dependency Node server: serves the web app, a JSON-RPC API over the shared engine,
// a Server-Sent-Events stream for live dashboards, and an ExoML/TwiML IVR webhook for real phones.
//   node server/server.js            → http://localhost:8080
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Backend, VERSION } from '../engine/backend.js';
import { runDrill, DRILLS } from '../engine/drills.js';
import { toExoML } from '../engine/exoml.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8080);
const DATA = process.env.MM_DATA || path.join(ROOT, 'data', 'state.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8' };

let timer = null;
function persist(state) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    fs.mkdirSync(path.dirname(DATA), { recursive: true });
    const tmp = DATA + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state));
    fs.renameSync(tmp, DATA); // atomic replace: a crash never leaves half a file
  }, 150);
}

function load() {
  try { return JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch { return null; }
}

let backend = new Backend({ state: load(), persist });
const clients = new Set();
function wire(b) { b.on((ev) => { const line = `data: ${JSON.stringify(ev)}\n\n`; for (const res of clients) res.write(line); }); }
wire(backend);

// Methods callable over /api/rpc. Everything else on the backend stays private.
const RPC = new Set(['overview', 'listCases', 'ashaPlan', 'talkingPoints', 'viewRecord', 'startCall', 'callInput', 'advance', 'ackTask', 'completeTask', 'addNote', 'requestApproval', 'decide', 'resolveCase', 'syncAshaQueue', 'assistedScreen', 'setConsent', 'withdraw', 'restore', 'exportMyData', 'motherStatus', 'auditLog', 'verifyAudit', 'tamperDemo', 'fhirBundle', 'setTelemanas', 'smsLog', 'snapshot', 'loadTest', 'assistedScreen']);

Backend.prototype.snapshot = function () { return { clock: this.now(), mothers: this.state.mothers, ashas: this.state.ashas, facilities: this.state.facilities, districts: this.state.districts, cases: this.state.cases, approvals: this.state.approvals, telemanasAvailable: this.state.telemanasAvailable }; };

const ivrCalls = new Map(); // telephony CallSid -> our call id

async function body(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  if ((req.headers['content-type'] || '').includes('application/json')) return raw ? JSON.parse(raw) : {};
  return Object.fromEntries(new URLSearchParams(raw));
}

function send(res, code, data, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(typeof data === 'string' ? data : JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === '/api/health') return send(res, 200, { ok: true, version: VERSION, mode: 'server', clock: backend.now() });
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname === '/api/rpc' && req.method === 'POST') {
      const { method, args = [] } = await body(req);
      if (method === 'runDrill') return send(res, 200, { result: runDrill(backend, ...args) });
      if (method === 'drills') return send(res, 200, { result: DRILLS });
      if (method === 'reset') { backend = new Backend({ persist }); wire(backend); persist(backend.state); return send(res, 200, { result: true }); }
      if (!RPC.has(method)) return send(res, 400, { error: 'unknown method' });
      return send(res, 200, { result: backend[method](...args) });
    }
    if (url.pathname.startsWith('/api/fhir/')) return send(res, 200, backend.fhirBundle(decodeURIComponent(url.pathname.split('/').pop())), 'application/fhir+json');
    // Telephony webhook (Exotel Passthru / Twilio <Gather> compatible). ?mother=M1001 selects who is called.
    if (url.pathname === '/ivr/voice') {
      const p = { ...Object.fromEntries(url.searchParams), ...(req.method === 'POST' ? await body(req) : {}) };
      const sid = p.CallSid || p.CallSID || 'test-call';
      let out;
      if (!ivrCalls.has(sid)) {
        const m = p.mother || Object.values(backend.state.mothers).find((x) => x.phone === p.To)?.id || 'M1001';
        out = backend.startCall(m, { askLanguage: true, channel: 'ivr_real' });
        ivrCalls.set(sid, out.callId);
      } else if (p.timeout) out = backend.callInput(ivrCalls.get(sid), { type: 'timeout' });
      else if (p.SpeechResult) out = backend.callInput(ivrCalls.get(sid), { type: 'speech', text: p.SpeechResult, confidence: Number(p.Confidence || 0.8) });
      else if (p.Digits) out = backend.callInput(ivrCalls.get(sid), { type: (p.Digits.length > 1 ? 'digits' : 'digit'), value: p.Digits.replace(/"/g, '') });
      else out = backend.callInput(ivrCalls.get(sid), { type: 'timeout' });
      if (out.done) ivrCalls.delete(sid);
      return send(res, 200, toExoML(out, { action: '/ivr/voice' }), 'application/xml');
    }
    // Static files: web app at /, shared engine at /engine, docs at /docs.
    let file;
    if (url.pathname.startsWith('/engine/')) file = path.join(ROOT, url.pathname);
    else if (url.pathname.startsWith('/docs/')) file = path.join(ROOT, url.pathname);
    else file = path.join(ROOT, 'web', url.pathname === '/' ? 'index.html' : url.pathname);
    const resolved = path.resolve(file);
    if (!resolved.startsWith(ROOT)) return send(res, 403, { error: 'forbidden' });
    if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) return send(res, 404, { error: 'not found' });
    res.writeHead(200, { 'content-type': MIME[path.extname(resolved)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(resolved).pipe(res);
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`Mamta Mann ${VERSION} running at http://localhost:${PORT}`);
  console.log(`  mothers: ${Object.keys(backend.state.mothers).length} · state file: ${path.relative(ROOT, DATA)}`);
  console.log(`  IVR webhook: POST http://localhost:${PORT}/ivr/voice  (ExoML/TwiML)`);
});
