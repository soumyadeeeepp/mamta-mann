// Browser audio layer for the demo phone: text-to-speech per language, DTMF tones, ringtone,
// push-to-talk speech recognition and on-device voice measurements from the microphone.
import { LANGS } from '../../engine/i18n.js';
import { analyzeVoice } from '../../engine/voice.js';

let ctx = null;
function ac() { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (C) ctx = new C(); } return ctx; }

export function tone(freqs, ms = 140, gain = 0.06) {
  const a = ac(); if (!a) return;
  if (a.state === 'suspended') { try { a.resume(); } catch { /* needs a click first */ } }
  const g = a.createGain(); g.gain.value = gain; g.connect(a.destination);
  const oscs = freqs.map((f) => { const o = a.createOscillator(); o.frequency.value = f; o.connect(g); o.start(); return o; });
  setTimeout(() => { oscs.forEach((o) => o.stop()); g.disconnect(); }, ms);
}
const DTMF = { 1: [697, 1209], 2: [697, 1336], 3: [697, 1477], 4: [770, 1209], 5: [770, 1336], 6: [770, 1477], 7: [852, 1209], 8: [852, 1336], 9: [852, 1477], '*': [941, 1209], 0: [941, 1336], '#': [941, 1477] };
export const dtmf = (k) => tone(DTMF[k] || [800], 120);
export const beep = () => tone([880], 220, 0.05);

let ringTimer = null;
export function ring(on) {
  clearInterval(ringTimer);
  if (!on) return;
  const burst = () => { tone([440, 480], 900, 0.04); };
  burst(); ringTimer = setInterval(burst, 2600);
}

let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices() || []; } catch { voices = []; } }
if (typeof speechSynthesis !== 'undefined') { loadVoices(); try { speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch { speechSynthesis.onvoiceschanged = loadVoices; } }

// A woman's voice is chosen first, so the call sounds like a caring health worker (mothers asked for this).
const FEMALE = /female|zira|hazel|susan|heera|kalpana|neerja|swara|tanishaa|pallavi|subhasini|aditi|aarti|sapna|lekha|veena|samantha|karen|moira|tessa|aria|jenny|ava\b|emma|sonia|libby|google us english|google (हिन्दी|বাংলা|தமிழ்|ଓଡ଼ିଆ)/i;
const MALE = /\bmale\b|david|mark|george|ravi|hemant|madhur|bashkar|valluvar|sukant|prabhat|prabhu|guy|ryan|daniel|rishi|alex|fred/i;
export function voiceGender(v) { return !v ? '' : FEMALE.test(v.name) ? 'female' : MALE.test(v.name) ? 'male' : ''; }
export function voiceLabel(v) {
  if (!v) return '';
  const short = v.name.replace(/\s+Online \(Natural\)/i, '').replace(/\s+-\s+.*$/, '').trim();
  const g = voiceGender(v);
  return g ? `${short} (${g})` : short;
}
export function voiceFor(lang) {
  if (!voices.length) loadVoices();
  const tag = (LANGS[lang]?.bcp47 || 'en-IN').toLowerCase();
  const base = tag.split('-')[0];
  const norm = (v) => (v.lang || '').toLowerCase().replace('_', '-');
  // Skip broken entries (Edge sometimes lists "Microsoft undefined Online (Natural)").
  const usable = voices.filter((v) => v.name && !/undefined/i.test(v.name) && (norm(v) === base || norm(v).startsWith(base + '-')));
  const g = (v) => (voiceGender(v) === 'female' ? 0 : voiceGender(v) === 'male' ? 3 : 1);
  const q = (v) => (/natural|neural/i.test(v.name) ? 0 : /online|google/i.test(v.name) ? 0.4 : 0.8);
  const rank = (v) => g(v) * 4 + (norm(v) === tag ? 0 : 1) + q(v);
  return usable.sort((a, b) => rank(a) - rank(b))[0] || null;
}
export function ttsAvailable(lang) { return typeof speechSynthesis !== 'undefined' && !!voiceFor(lang); }
export function voiceReport() { return Object.fromEntries(Object.keys(LANGS).map((l) => [l, voiceFor(l)?.name || null])); }

let cancelled = false;
let lastCancel = 0;
export function stopSpeaking() {
  cancelled = true;
  try { if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); lastCancel = Date.now(); } } catch { /* ignore */ }
}

// One utterance with the two Chrome work-arounds that matter: never speak in the same tick as cancel(),
// and if the engine silently drops the utterance (no onstart), cancel and try once more.
function utter(text, voice, rate) {
  return new Promise((resolve) => {
    let started = false, finished = false, tries = 0;
    const done = () => { if (!finished) { finished = true; clearTimeout(hard); resolve(started); } };
    const hard = setTimeout(done, 4000 + text.length * 110);
    const go = () => {
      tries++;
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice; u.lang = voice.lang; u.rate = Math.min(1.6, 0.95 * rate); u.pitch = 1.05; u.volume = 1;
      u.onstart = () => { started = true; };
      u.onend = () => done();
      u.onerror = (e) => { if (e.error === 'interrupted' || e.error === 'canceled') done(); else if (tries < 2) setTimeout(go, 200); else done(); };
      try { speechSynthesis.resume(); speechSynthesis.speak(u); } catch { done(); return; }
      setTimeout(() => { if (!started && !finished && tries < 2) { try { speechSynthesis.cancel(); } catch { /* ignore */ } setTimeout(go, 220); } }, 1500);
    };
    const gap = Math.max(0, 180 - (Date.now() - lastCancel));
    setTimeout(go, gap);
  });
}

// Odia, Bengali and Tamil share the Brahmi layout of Devanagari, so when a browser has a Hindi voice but no
// voice for her language, the SAME words are re-written in Devanagari and read by the Hindi voice
// (an approximation, labelled as such on screen). Unicode blocks: Bengali 0980, Odia 0B00, Tamil 0B80 -> 0900.
const BLOCK = { bn: 0x0980, or: 0x0B00, ta: 0x0B80 };
const SPECIAL = { '\u09CE': '\u0924\u094D', '\u0B5F': '\u095F', '\u0B71': '\u0935', '\u0B57': '', '\u0B56': '', '\u0BD7': '', '\u09D7': '' };
export function toDevanagari(text, lang) {
  const base = BLOCK[lang];
  if (!base) return text;
  let out = '';
  for (const ch of text) {
    if (SPECIAL[ch] !== undefined) { out += SPECIAL[ch]; continue; }
    const cp = ch.codePointAt(0);
    out += cp >= base && cp < base + 0x80 ? String.fromCodePoint(0x0900 + (cp - base)) : ch;
  }
  return out;
}

/**
 * Speak lines in order. If this device has no voice for her language, the line's English twin is spoken
 * instead (subtitles stay in her language), so the call is never silent. onLine(line, mode) reports
 * mode = 'native' | 'hindi-voice' | 'english' | 'silent'.
 */
export async function speak(lines, { enabled = true, rate = 1, onLine = () => {} } = {}) {
  cancelled = false;
  for (const ln of lines) {
    if (cancelled) return false;
    let voice = enabled ? voiceFor(ln.lang) : null;
    let text = ln.text, mode = 'native';
    if (enabled && !voice && BLOCK[ln.lang] && voiceFor('hi')) { voice = voiceFor('hi'); text = toDevanagari(ln.text, ln.lang); mode = 'hindi-voice'; }
    if (enabled && !voice && ln.en && voiceFor('en')) { voice = voiceFor('en'); text = ln.en; mode = 'english'; }
    if (!voice) mode = 'silent';
    onLine(ln, mode, voice);
    if (!voice) { await wait(Math.min(4200, 650 + ln.text.length * 38) / rate); continue; }
    const ok = await utter(text, voice, rate);
    if (!ok && !cancelled) await wait(Math.min(3500, 500 + text.length * 30) / rate);
  }
  return true;
}
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function sttAvailable() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

/** Push-to-talk: transcript from the browser recogniser plus voice measurements from the same audio. */
export async function listen(lang, { seconds = 5, measure = true } = {}) {
  const result = { text: '', confidence: 0, voice: null, error: null };
  let stream = null, rec = null, samples = [], sr = 16000, proc = null, src = null;
  if (measure) {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      const a = ac(); sr = a.sampleRate;
      src = a.createMediaStreamSource(stream);
      proc = a.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => samples.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      src.connect(proc); proc.connect(a.destination);
    } catch (e) { result.error = 'Microphone not available here (' + e.name + ')'; }
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const sttDone = new Promise((res) => {
    if (!SR) return res();
    try {
      rec = new SR(); rec.lang = LANGS[lang]?.bcp47 || 'en-IN'; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = (e) => { result.text = e.results[0][0].transcript; result.confidence = e.results[0][0].confidence; };
      rec.onerror = (e) => { result.error = result.error || 'Speech recognition: ' + e.error; res(); };
      rec.onend = () => res();
      rec.start();
    } catch (e) { result.error = 'Speech recognition unavailable'; res(); }
  });
  await Promise.race([sttDone, wait(seconds * 1000)]);
  try { rec?.stop(); } catch { /* ignore */ }
  await wait(250);
  if (proc) { proc.disconnect(); src.disconnect(); stream.getTracks().forEach((t) => t.stop()); }
  if (samples.length) {
    const all = new Float32Array(samples.reduce((n, s) => n + s.length, 0));
    let o = 0; for (const s of samples) { all.set(s, o); o += s.length; }
    // Downsample to 8 kHz (telephone band) so browser and phone-line measurements are comparable.
    const step = Math.max(1, Math.round(sr / 8000));
    const ds = new Float32Array(Math.floor(all.length / step));
    for (let i = 0; i < ds.length; i++) ds[i] = all[i * step];
    result.voice = analyzeVoice(ds, sr / step);
  }
  return result;
}
