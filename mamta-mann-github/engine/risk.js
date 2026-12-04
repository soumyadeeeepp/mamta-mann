// Scoring and triage. Safety-critical routing is done by FIXED, explainable rules.
// The ML model (engine/model.js) only estimates next-screen risk to order follow-up work.
import { QUESTIONS, scanText } from './i18n.js';
import { MODEL } from './model.js';

export const TIERS = ['GREEN', 'AMBER', 'RED', 'CRISIS'];
export const TIER_META = {
  GREEN: { label: 'Coping', color: '#2E9E6B', next: 'Routine check-in in 14 days' },
  AMBER: { label: 'Watch', color: '#E0A11B', next: 'ASHA visit within 7 days, re-screen in 14 days' },
  RED: { label: 'Needs care', color: '#D9534F', next: 'Counsellor call within 24 h, ASHA visit within 48 h' },
  CRISIS: { label: 'Safety now', color: '#8E1B3A', next: 'Warm transfer to Tele-MANAS 14416, ASHA + MO within 15 min' },
};

export function scoreAnswers(answers) {
  const vals = answers.map((a) => (a == null ? null : Number(a)));
  const answered = vals.filter((v) => v != null).length;
  const total = vals.reduce((s, v) => s + (v ?? 0), 0);
  const anx = [2, 3, 4].reduce((s, i) => s + (vals[i] ?? 0), 0);
  return { total, anx, item10: vals[9] ?? null, answered, complete: answered === QUESTIONS.length };
}

function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }

export function modelProbability(f) {
  const x = {
    epds: f.epds / 30, anx: f.anx / 9, item10: (f.item10 ?? 0) / 3,
    delta: Math.max(-15, Math.min(15, f.delta ?? 0)) / 15,
    voice_z: f.voiceZ == null ? 0 : Math.max(-3, Math.min(3, f.voiceZ)) / 3,
    voice_avail: f.voiceZ == null ? 0 : 1,
    missed: Math.min(5, f.missed ?? 0) / 5,
    history: f.ctx?.history ? 1 : 0, support_low: f.ctx?.support_low ? 1 : 0, ipv: f.ctx?.ipv ? 1 : 0,
    infant_unwell: f.ctx?.infant_unwell ? 1 : 0, adolescent: f.ctx?.adolescent ? 1 : 0,
    days_pp: Math.min(120, f.daysPostpartum ?? 30) / 90,
  };
  let z = MODEL.intercept;
  const contrib = {};
  for (const k of MODEL.features) { const c = MODEL.coef[k] * x[k]; contrib[k] = c; z += c; }
  return { p: sigmoid(z), contrib };
}

/**
 * assess({answers, prevTotal, voice, ctx, text, missed, daysPostpartum})
 * voice = result of compareVoice() or null. text = free-speech transcript of the open question.
 */
export function assess({ answers, prevTotal = null, voice = null, ctx = {}, text = '', missed = 0, daysPostpartum = 30 }) {
  const sc = scoreAnswers(answers);
  const hits = scanText(text);
  const delta = prevTotal == null ? 0 : sc.total - prevTotal;
  const voiceZ = voice && !voice.abstain ? voice.composite : null;
  const { p, contrib } = modelProbability({ epds: sc.total, anx: sc.anx, item10: sc.item10, delta, voiceZ, missed, ctx, daysPostpartum });
  const reasons = [];
  const flags = [];
  let tier = 'GREEN';
  const up = (t) => { if (TIERS.indexOf(t) > TIERS.indexOf(tier)) tier = t; };

  if ((sc.item10 ?? 0) >= 2) { up('CRISIS'); reasons.push(`Self-harm thoughts reported (${sc.item10 === 3 ? 'quite often' : 'sometimes'})`); flags.push('self_harm'); }
  if (hits.self_harm) { up('CRISIS'); reasons.push('Said words about ending her life in the open answer'); flags.push('self_harm_speech'); }
  if (hits.harm_baby) { up('CRISIS'); reasons.push('Spoke about harming the baby'); flags.push('harm_baby'); }
  if (hits.psychosis) { up('CRISIS'); reasons.push('Possible postpartum psychosis signs in speech (emergency psychiatric review)'); flags.push('psychosis'); }
  if (sc.item10 === 1) { up('RED'); reasons.push('Self-harm thoughts "hardly ever": same-day human follow-up'); flags.push('self_harm_low'); }
  if (hits.violence) { up('RED'); reasons.push('Possible violence at home: safety follow-up, offer 181'); flags.push('violence'); }
  if (sc.total >= 13) { up('RED'); reasons.push(`Screen score ${sc.total}/30 (probable depression range ≥13)`); }
  else if (sc.total >= 10) { up('AMBER'); reasons.push(`Screen score ${sc.total}/30 (possible depression range 10–12)`); }
  if (prevTotal != null && delta >= 4 && sc.total >= 10) { up('RED'); reasons.push(`Rising fast: +${delta} since last call`); }
  if (sc.anx >= 6) { up('AMBER'); reasons.push(`Anxiety items high (${sc.anx}/9)`); }
  if (voice && !voice.abstain && voice.flag && sc.total >= 7) { up('AMBER'); reasons.push(`Voice flatter/slower than her usual (z=${voice.composite}); experimental, for human review only`); flags.push('voice_attention'); }
  if (p >= MODEL.threshold_watch && tier === 'GREEN') { up('AMBER'); reasons.push(`Model: ${(p * 100).toFixed(0)}% chance next screen ≥13 (watch)`); }
  if (!sc.complete && tier === 'GREEN') { reasons.push(`Incomplete screen (${sc.answered}/10 answered): resume scheduled`); flags.push('incomplete'); }
  if (!reasons.length) reasons.push(`Screen score ${sc.total}/30, no warning signs`);

  const topContrib = Object.entries(contrib).filter(([, v]) => v > 0.15).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
  return { tier, reasons, flags, epds: sc.total, anx: sc.anx, item10: sc.item10, answered: sc.answered, complete: sc.complete, delta, p: Math.round(p * 1000) / 1000, topContrib, voice, textHits: hits };
}

/** Which items drove the score (for the ASHA's talking points). */
export function itemHighlights(answers) {
  return answers.map((v, i) => ({ i, v, domain: QUESTIONS[i].domain })).filter((x) => (x.v ?? 0) >= 2).sort((a, b) => b.v - a.v);
}
