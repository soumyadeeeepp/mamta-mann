// Append-only, hash-chained audit log. Every decision, escalation, data access and consent change is
// written here. Tampering with any past entry breaks every hash after it, which verify() detects.
import { sha256 } from './sha256.js';

export const GENESIS = '0'.repeat(64);

// Deterministic JSON (sorted keys at every depth) so the same entry always hashes the same way.
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}

function canonical(entry) {
  const { hash, ...rest } = entry;
  return stable(rest);
}

export function appendAudit(chain, { ts, actor, action, subject = null, details = {} }) {
  const prev = chain.length ? chain[chain.length - 1].hash : GENESIS;
  const entry = { seq: chain.length + 1, ts, actor, action, subject, details, prev };
  entry.hash = sha256(canonical(entry));
  chain.push(entry);
  return entry;
}

export function verifyAudit(chain) {
  let prev = GENESIS;
  for (let i = 0; i < chain.length; i++) {
    const e = chain[i];
    if (e.prev !== prev || e.seq !== i + 1) return { ok: false, brokenAt: e.seq, reason: 'link' };
    if (sha256(canonical(e)) !== e.hash) return { ok: false, brokenAt: e.seq, reason: 'hash' };
    prev = e.hash;
  }
  return { ok: true, length: chain.length, head: prev };
}

/** Pseudonymous subject id: the audit log never stores names or phone numbers. */
export function pseudonym(id, salt = 'mm-demo-salt') {
  return 'm_' + sha256(salt + ':' + id).slice(0, 12);
}
