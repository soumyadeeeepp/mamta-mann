import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sha256 } from '../engine/sha256.js';
import { appendAudit, verifyAudit } from '../engine/audit.js';
import { assess } from '../engine/risk.js';
import { CallSession } from '../engine/callflow.js';
import { STRINGS, LANGS, QUESTIONS, scanText, matchSpokenOption } from '../engine/i18n.js';
import { analyzeVoice, synthUtterance, compareVoice, PRIORS } from '../engine/voice.js';
import { toExoML } from '../engine/exoml.js';
import { Backend, smsPacket } from '../engine/backend.js';
import { runDrill, DRILLS } from '../engine/drills.js';

const ZERO = Array(10).fill(0);

test('sha256 matches Node crypto (ASCII + Indic text)', () => {
  for (const s of ['', 'abc', 'ମମତା ମନ', 'x'.repeat(1000)]) assert.equal(sha256(s), createHash('sha256').update(s).digest('hex'));
});

test('audit chain detects tampering', () => {
  const chain = [];
  for (let i = 0; i < 5; i++) appendAudit(chain, { ts: i, actor: 'a', action: 'x', details: { i } });
  assert.equal(verifyAudit(chain).ok, true);
  chain[2].details.i = 99;
  const v = verifyAudit(chain);
  assert.equal(v.ok, false);
  assert.equal(v.brokenAt, 3);
});

test('every language has every string and 4 options per question', () => {
  const keys = Object.keys(STRINGS.en);
  for (const l of Object.keys(LANGS)) {
    for (const k of keys) assert.ok(STRINGS[l][k] !== undefined, `${l}.${k} missing`);
    for (const k of keys.filter((x) => x.startsWith('opt_'))) assert.equal(STRINGS[l][k].length, 4, `${l}.${k}`);
  }
  assert.equal(QUESTIONS.length, 10);
});

test('triage rules: self-harm is always CRISIS, regardless of total score', () => {
  const a = assess({ answers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 2] });
  assert.equal(a.tier, 'CRISIS');
  assert.equal(assess({ answers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1] }).tier, 'RED');
});

test('triage rules: score bands and rising trend', () => {
  assert.equal(assess({ answers: ZERO }).tier, 'GREEN');
  assert.equal(assess({ answers: [2, 2, 1, 1, 1, 1, 1, 1, 1, 0] }).tier, 'AMBER'); // 11
  assert.equal(assess({ answers: [2, 2, 2, 1, 1, 2, 1, 1, 1, 0] }).tier, 'RED'); // 13
  assert.equal(assess({ answers: [1, 1, 1, 1, 1, 1, 1, 1, 2, 0], prevTotal: 5 }).tier, 'RED'); // 10, +5
});

test('crisis words in free speech escalate, in all five languages', () => {
  for (const s of ['I want to die', 'मैं मर जाऊँ', 'আমি মরে যেতে চাই', 'ମୁଁ ମରିଯିବି', 'எனக்கு தற்கொலை எண்ணம்']) assert.ok(scanText(s).self_harm, s);
  assert.equal(assess({ answers: ZERO, text: 'sometimes I think about suicide' }).tier, 'CRISIS');
  assert.equal(Object.keys(scanText('the baby diet is fine')).length, 0);
});

test('voice can raise a tier but never lower one', () => {
  const voice = { abstain: false, composite: 2.5, flag: true, z: {} };
  assert.equal(assess({ answers: [1, 1, 1, 1, 0, 1, 1, 1, 0, 0], voice }).tier, 'AMBER');
  const red = [2, 2, 2, 1, 1, 2, 1, 1, 1, 0];
  assert.equal(assess({ answers: red, voice: { abstain: false, composite: -3, flag: false, z: {} } }).tier, 'RED');
  assert.equal(compareVoice({ quality: 'poor' }, { stats: PRIORS }).abstain, true);
});

test('voice DSP: flat, slow speech scores flatter than lively speech', () => {
  const lively = analyzeVoice(synthUtterance({ seconds: 4, f0Var: 4, syllRate: 4.2, pause: 0.15, seed: 3 }), 8000);
  const flat = analyzeVoice(synthUtterance({ seconds: 4, f0Var: 0.6, syllRate: 2.4, pause: 0.45, seed: 3 }), 8000);
  assert.equal(lively.quality, 'ok');
  assert.ok(lively.f0_median_hz > 150 && lively.f0_median_hz < 280, `f0 ${lively.f0_median_hz}`);
  assert.ok(flat.f0_sd_st < lively.f0_sd_st, 'pitch variability');
  const zl = compareVoice(lively, { stats: PRIORS }).composite;
  const zf = compareVoice(flat, { stats: PRIORS }).composite;
  assert.ok(zf > zl, `flat ${zf} vs lively ${zl}`);
});

test('spoken answers: digits, number words and option text', () => {
  assert.equal(matchSpokenOption('en', 3, 'three').index, 2);
  assert.equal(matchSpokenOption('en', 3, 'most of the time').index, 3);
  assert.equal(matchSpokenOption('hi', 3, 'कभी-कभी').index, 2);
});

function session(over = {}) {
  return new CallSession({ mother: { id: 'm', firstName: 'Rina', pin: '27', lang: 'or', ashaName: 'Sunita', voiceConsent: false, ...over }, assess: (a, txt) => assess({ answers: a, text: txt }), options: { askLanguage: false } });
}

test('call flow: wrong person hears only a neutral cover message', () => {
  const s = session();
  s.start();
  const out = s.step({ type: 'digit', value: '2' });
  assert.equal(out.outcome, 'wrong_person');
  assert.ok(!/depress|mental|counsel/i.test(JSON.stringify(out.say)));
});

test('call flow: wrong PIN twice ends privately; 9 is a safe exit', () => {
  const s = session();
  s.start(); s.step({ type: 'digit', value: '1' });
  s.step({ type: 'digits', value: '11' });
  assert.equal(s.step({ type: 'digits', value: '12' }).outcome, 'unverified');
  const s2 = session(); s2.start(); s2.step({ type: 'digit', value: '1' }); s2.step({ type: 'digits', value: '27' });
  assert.equal(s2.step({ type: 'digit', value: '9' }).outcome, 'safe_exit');
});

test('call flow: full keypad screen, language switch mid-call, crisis transfer', () => {
  const s = session();
  s.start(); s.step({ type: 'digit', value: '1' }); s.step({ type: 'digits', value: '27' }); s.step({ type: 'digit', value: '1' });
  let out = s.step({ type: 'digit', value: '1' });
  assert.equal(out.node, 'question');
  out = s.step({ type: 'digit', value: '8' });
  assert.equal(out.node, 'lang_menu');
  out = s.step({ type: 'digit', value: '5' });
  assert.equal(out.lang, 'ta');
  assert.equal(out.node, 'question');
  for (let i = 0; i < 9; i++) out = s.step({ type: 'digit', value: '2' });
  out = s.step({ type: 'digit', value: '4' }); // q10 quite often
  assert.equal(out.outcome, 'warm_transfer');
});

test('call flow: drop and resume continues at the next unanswered question', () => {
  const s = session();
  s.start(); s.step({ type: 'digit', value: '1' }); s.step({ type: 'digits', value: '27' }); s.step({ type: 'digit', value: '1' }); s.step({ type: 'digit', value: '1' });
  for (let i = 0; i < 4; i++) s.step({ type: 'digit', value: '1' });
  assert.equal(s.step({ type: 'hangup' }).outcome, 'dropped');
  const r = new CallSession({ mother: { id: 'm', firstName: 'Rina', pin: '27', lang: 'or', voiceConsent: false }, assess: (a) => assess({ answers: a }), resume: { answers: s.answers }, options: { askLanguage: false } });
  r.start(); r.step({ type: 'digit', value: '1' }); r.step({ type: 'digits', value: '27' }); r.step({ type: 'digit', value: '1' });
  const out = r.step({ type: 'digit', value: '1' });
  assert.equal(out.progress.q, 4);
});

test('ExoML adapter emits Gather for questions and Dial 14416 for warm transfer', () => {
  const s = session(); s.start();
  const xml = toExoML(s.step({ type: 'digit', value: '1' }));
  assert.match(xml, /<Gather input="dtmf" numDigits="2"/);
  assert.match(toExoML({ say: [{ lang: 'or', text: 'x' }], done: true, outcome: 'warm_transfer' }), /<Dial>14416<\/Dial>/);
});

test('backend: Rina\'s call is RED with an explanation, tasks with deadlines, neutral SMS', () => {
  const b = new Backend();
  const rina = Object.values(b.state.mothers).find((m) => m.firstName === 'Rina');
  const out = b.runScripted(rina.id, 'rina');
  assert.equal(out.result.assessment.tier, 'RED');
  const c = Object.values(b.state.cases).find((x) => x.motherId === rina.id && x.status !== 'resolved');
  assert.ok(c.tasks.some((t) => t.role === 'counsellor') && c.tasks.some((t) => t.role === 'asha'));
  const sms = b.state.sms.filter((x) => x.motherId === rina.id).at(-1);
  assert.ok(!/depress|mental|suicid|RED/i.test(sms.text));
  const packet = smsPacket(c, rina);
  assert.ok(packet.length <= 160 && packet.startsWith('MM1|R|'));
  assert.equal(b.verifyAudit().ok, true);
});

test('backend: closing a RED case needs a Medical Officer approval', () => {
  const b = new Backend();
  const rina = Object.values(b.state.mothers).find((m) => m.firstName === 'Rina');
  b.runScripted(rina.id, 'rina');
  const c = Object.values(b.state.cases).find((x) => x.motherId === rina.id);
  const ap = b.resolveCase(c.id, 'asha:asha_sunita');
  assert.equal(ap.status, 'pending');
  assert.equal(b.decide(ap.id, 'asha:asha_sunita', true).refused, true);
  b.decide(ap.id, 'mo:phc_rajnagar', true);
  assert.equal(b.state.cases[c.id].status, 'resolved');
});

test('backend: family contact is refused without her consent', () => {
  const b = new Backend();
  const rina = Object.values(b.state.mothers).find((m) => m.firstName === 'Rina');
  b.runScripted(rina.id, 'rina');
  const c = Object.values(b.state.cases).find((x) => x.motherId === rina.id);
  assert.equal(b.requestApproval(c.id, 'family_contact', 'asha:x').refused, true);
});

test('backend: no calls without consent; data access is logged; FHIR export', () => {
  const b = new Backend();
  const m = Object.values(b.state.mothers)[5];
  b.viewRecord(m.id, 'mo:phc');
  assert.equal(b.exportMyData(m.id).whoSawYourRecord.length, 1);
  b.withdraw(m.id);
  assert.equal(b.startCall(m.id).blocked, true);
  const rina = Object.values(b.state.mothers).find((x) => x.firstName === 'Rina');
  b.runScripted(rina.id, 'rina');
  const c = Object.values(b.state.cases).find((x) => x.motherId === rina.id);
  const fh = b.fhirBundle(c.id);
  assert.equal(fh.resourceType, 'Bundle');
  assert.ok(fh.entry.some((e) => e.resource.resourceType === 'Observation' && e.resource.code.coding[0].code === '71354-5'));
  assert.ok(!JSON.stringify(fh).includes('Rina'));
});

for (const name of Object.keys(DRILLS)) {
  test(`failure drill runs: ${name}`, () => {
    const b = new Backend();
    const out = runDrill(b, name);
    assert.ok(out.steps.length >= 3, name);
    assert.equal(b.verifyAudit().ok, true);
  });
}

test('watchdog escalates an unacknowledged CRISIS within 15 minutes', () => {
  const b = new Backend();
  const out = runDrill(b, 'crisis_busy');
  const c = b.state.cases[out.caseId];
  assert.ok(c.tasks.every((t) => t.escalations?.length >= 1));
});
