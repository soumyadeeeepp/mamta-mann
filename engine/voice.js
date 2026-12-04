// On-device voice measurements. Runs in the browser (Web Audio) or server-side on 8 kHz call audio.
// Only numbers leave the device; raw audio is never stored. The voice signal is EXPERIMENTAL:
// it can raise attention for human review, it never lowers a risk tier, and it abstains on poor audio.

const FRAME_MS = 30, HOP_MS = 10;

export function analyzeVoice(samples, sampleRate) {
  const frame = Math.round((FRAME_MS / 1000) * sampleRate);
  const hop = Math.round((HOP_MS / 1000) * sampleRate);
  const n = Math.max(0, Math.floor((samples.length - frame) / hop) + 1);
  const energyDb = new Float64Array(n);
  for (let f = 0; f < n; f++) {
    let s = 0;
    const off = f * hop;
    for (let i = 0; i < frame; i++) s += samples[off + i] * samples[off + i];
    energyDb[f] = 10 * Math.log10(s / frame + 1e-10);
  }
  const sorted = Array.from(energyDb).sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)] ?? -100;
  const thr = Math.max(floor + 8, -55);
  const speech = Array.from(energyDb, (e) => e > thr);
  const first = speech.indexOf(true), last = speech.lastIndexOf(true);
  const duration = samples.length / sampleRate;
  if (first < 0 || last - first < 20) return poor(duration, 'too little speech');

  // Pitch by normalised autocorrelation on speech frames (75–400 Hz).
  const minLag = Math.floor(sampleRate / 400), maxLag = Math.ceil(sampleRate / 75);
  const f0 = [];
  const track = [];
  for (let f = first; f <= last; f++) {
    if (!speech[f]) { track.push(null); continue; }
    const off = f * hop;
    let best = 0, bestLag = 0;
    let e0 = 0;
    for (let i = 0; i < frame; i++) e0 += samples[off + i] * samples[off + i];
    for (let lag = minLag; lag <= maxLag && lag < frame; lag++) {
      let num = 0, e1 = 0;
      for (let i = 0; i < frame - lag; i++) { num += samples[off + i] * samples[off + i + lag]; e1 += samples[off + i + lag] * samples[off + i + lag]; }
      const r = num / Math.sqrt(e0 * e1 + 1e-12);
      if (r > best) { best = r; bestLag = lag; }
    }
    if (best > 0.5 && bestLag) { const hz = sampleRate / bestLag; f0.push(hz); track.push(hz); } else track.push(null);
  }
  const speechFrames = speech.slice(first, last + 1);
  const pauseRatio = speechFrames.filter((x) => !x).length / speechFrames.length;
  const spE = [];
  for (let f = first; f <= last; f++) if (speech[f]) spE.push(energyDb[f]);
  // Syllable-nuclei proxy: local energy peaks at least 100 ms apart and 3 dB above neighbours.
  let peaks = 0, lastPeak = -100;
  for (let f = first + 2; f <= last - 2; f++) {
    if (speech[f] && energyDb[f] > energyDb[f - 1] && energyDb[f] >= energyDb[f + 1] && energyDb[f] - Math.min(energyDb[f - 2], energyDb[f + 2]) > 3 && f - lastPeak >= 10) { peaks++; lastPeak = f; }
  }
  const speechSec = speechFrames.filter(Boolean).length * (HOP_MS / 1000);
  const median = f0.length ? [...f0].sort((a, b) => a - b)[Math.floor(f0.length / 2)] : 0;
  const st = f0.map((hz) => 12 * Math.log2(hz / median));
  const snr = mean(spE) - floor;
  const feats = {
    duration_s: round(duration, 2),
    voiced_frames: f0.length,
    f0_median_hz: round(median, 1),
    f0_sd_st: round(sd(st), 3),
    energy_sd_db: round(sd(spE), 3),
    pause_ratio: round(pauseRatio, 3),
    rate_syl_s: round(speechSec ? peaks / speechSec : 0, 3),
    snr_db: round(snr, 1),
    pitch_track: track.map((v) => (v == null ? null : Math.round(v))),
  };
  feats.quality = f0.length < 20 || snr < 10 || duration < 2 ? 'poor' : 'ok';
  return feats;
}

function poor(duration, why) {
  return { duration_s: round(duration, 2), quality: 'poor', reason: why, pitch_track: [] };
}

// Population priors used until the mother has her own baseline (>= 2 good calls). Placeholder values,
// to be re-estimated on consented pilot data (see docs/MODEL_CARD.md).
export const PRIORS = {
  f0_sd_st: { mean: 2.6, sd: 0.8, dir: -1 }, // flatter pitch  => lower sd   => more concern
  energy_sd_db: { mean: 6.0, sd: 1.8, dir: -1 }, // flatter loudness => more concern
  pause_ratio: { mean: 0.28, sd: 0.08, dir: +1 }, // more pausing => more concern
  rate_syl_s: { mean: 3.6, sd: 0.8, dir: -1 }, // slower speech => more concern
};

/** Personal baseline from previous good-quality calls (falls back to priors). */
export function baselineFrom(history = []) {
  const good = history.filter((h) => h && h.quality === 'ok');
  if (good.length < 2) return { source: 'population', stats: PRIORS };
  const stats = {};
  for (const [k, p] of Object.entries(PRIORS)) {
    const xs = good.map((g) => g[k]).filter((x) => typeof x === 'number');
    const m = mean(xs);
    stats[k] = { mean: m, sd: Math.max(sd(xs), p.sd * 0.5), dir: p.dir };
  }
  return { source: 'personal', stats };
}

/** Composite "flatness" z-score vs baseline. Positive = flatter/slower than usual. */
export function compareVoice(feats, baseline) {
  if (!feats || feats.quality !== 'ok') return { abstain: true, reason: feats?.reason || 'poor audio quality', composite: null, flag: false, z: {} };
  const z = {};
  let sum = 0, k = 0;
  for (const [name, s] of Object.entries(baseline.stats)) {
    if (typeof feats[name] !== 'number') continue;
    z[name] = round((s.dir * (feats[name] - s.mean)) / s.sd, 2);
    sum += Math.max(-3, Math.min(3, z[name]));
    k++;
  }
  const composite = round(k ? sum / k : 0, 2);
  return { abstain: false, composite, z, flag: composite >= 1.0, baseline: baseline.source };
}

// ----- Synthetic voice for the demo (clearly labelled "simulated" in the UI) -----
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Synthesize a short voiced utterance (glottal-pulse-like harmonics + syllable envelope). */
export function synthUtterance({ seconds = 3, sr = 8000, f0 = 210, f0Var = 3, syllRate = 3.6, pause = 0.25, seed = 1 } = {}) {
  const rnd = mulberry32(seed);
  const out = new Float32Array(Math.floor(seconds * sr));
  let phase = 0;
  const sylLen = 1 / syllRate;
  let t = 0, on = true, segEnd = sylLen;
  let curF0 = f0;
  for (let i = 0; i < out.length; i++) {
    t = i / sr;
    if (t > segEnd) {
      on = rnd() > pause;
      segEnd = t + sylLen * (0.7 + rnd() * 0.6);
      curF0 = f0 * Math.pow(2, ((rnd() - 0.5) * 2 * f0Var) / 12);
    }
    const local = (segEnd - t) / sylLen;
    const env = on ? Math.sin(Math.PI * Math.min(1, Math.max(0, 1 - local))) * (0.6 + 0.4 * Math.sin(t * 7)) : 0;
    phase += (2 * Math.PI * curF0) / sr;
    let s = 0;
    for (let h = 1; h <= 6; h++) s += Math.sin(phase * h) / h;
    out[i] = 0.3 * env * s + (rnd() - 0.5) * 0.002;
  }
  return out;
}

/** Feature set for a demo persona without audio. mood: 0 (well) … 1 (very low). */
export function simulatedFeatures(mood, seed = 7) {
  const r = mulberry32(seed);
  const j = (x, s) => x + (r() - 0.5) * 2 * s;
  const f0 = j(215 - 15 * mood, 6);
  const track = [];
  let v = f0;
  for (let i = 0; i < 120; i++) {
    const voiced = r() > 0.25 + 0.2 * mood;
    v = f0 * Math.pow(2, (Math.sin(i / (6 + 6 * mood)) * (2.8 - 1.9 * mood) + (r() - 0.5)) / 12);
    track.push(voiced ? Math.round(v) : null);
  }
  return {
    simulated: true,
    duration_s: 3.4,
    voiced_frames: 80,
    f0_median_hz: round(f0, 1),
    f0_sd_st: round(j(2.8 - 1.7 * mood, 0.25), 3),
    energy_sd_db: round(j(6.4 - 3.2 * mood, 0.5), 3),
    pause_ratio: round(j(0.25 + 0.2 * mood, 0.03), 3),
    rate_syl_s: round(j(3.8 - 1.4 * mood, 0.2), 3),
    snr_db: round(j(24, 3), 1),
    quality: 'ok',
    pitch_track: track,
  };
}

function mean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function sd(xs) { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)); }
function round(x, d) { const p = 10 ** d; return Math.round(x * p) / p; }
