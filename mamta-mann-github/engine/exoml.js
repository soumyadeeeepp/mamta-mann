// Telephony adapter: renders a CallSession step as ExoML/TwiML-style XML so the same state machine can
// answer real calls from Exotel / Twilio-compatible IVR webhooks on any basic phone (DTMF + speech).
import { LANGS } from './i18n.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toExoML(out, { action = '/ivr/voice', ttsBase = null } = {}) {
  const says = out.say.map((s) => (ttsBase
    ? `  <Play>${esc(`${ttsBase}?lang=${s.lang}&text=${encodeURIComponent(s.text)}`)}</Play>`
    : `  <Say language="${LANGS[s.lang]?.bcp47 || 'en-IN'}">${esc(s.text)}</Say>`));
  if (out.done || !out.expect) {
    const tail = out.outcome === 'warm_transfer' ? '  <Dial>14416</Dial>' : out.outcome === 'operator' ? '  <Dial>PHC_DUTY_NURSE</Dial>' : '  <Hangup/>';
    return `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n${says.join('\n')}\n${tail}\n</Response>`;
  }
  const e = out.expect;
  const input = e.speech ? 'dtmf speech' : 'dtmf';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Gather input="${input}" numDigits="${e.digits || 1}" timeout="${e.timeoutSec || 8}" action="${esc(action)}" language="${LANGS[out.lang]?.bcp47 || 'en-IN'}">\n${says.map((x) => '  ' + x).join('\n')}\n  </Gather>\n  <Redirect>${esc(action)}?timeout=1</Redirect>\n</Response>`;
}
