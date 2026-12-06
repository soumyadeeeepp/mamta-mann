// The phone conversation as an explicit state machine. The same machine drives the browser phone
// simulator and real telephony webhooks (engine/exoml.js), so what the browser shows is what a basic phone gets.
import { LANGS, LANG_BY_KEY, LANG_MENU, LANG_MENU_EN, QUESTIONS, t, questionPrompt, options, matchSpokenOption, scanText } from './i18n.js';

const GLOBAL_HELP = { '0': 'operator', '9': 'safe_exit', '8': 'change_language', '7': 'withdraw', '*': 'repeat' };

export class CallSession {
  /**
   * @param {object} p
   * @param {object} p.mother   {id, firstName, pin, lang, ashaName, voiceConsent:boolean|null}
   * @param {Function} p.assess (answers, text) => assessment (tier etc.) — injected by the backend
   * @param {object} [p.resume] {answers}
   * @param {object} [p.options] {askLanguage, telemanasAvailable, direction:'outbound'|'inbound'}
   */
  constructor({ mother, assess, resume = null, options: opts = {} }) {
    this.m = mother;
    this.assessFn = assess;
    this.opts = { askLanguage: true, telemanasAvailable: true, direction: 'outbound', ...opts };
    this.lang = mother.lang || 'en';
    this.answers = resume?.answers ? [...resume.answers] : Array(QUESTIONS.length).fill(null);
    this.resumed = !!resume?.answers?.some((a) => a != null);
    this.node = 'init';
    this.q = Math.max(0, this.answers.findIndex((a) => a == null));
    this.verified = false;
    this.pinTries = 0;
    this.timeouts = 0;
    this.invalids = 0;
    this.voiceConsent = mother.voiceConsent ?? null;
    this.voiceSamples = [];
    this.openText = '';
    this.pendingSpoken = null;
    this.returnTo = null;
    this.done = false;
    this.outcome = null;
    this.assessment = null;
    this.events = [];
    this.transcript = [];
    this.ackN = 0;
  }

  vars() { return { name: this.m.firstName, asha: this.m.ashaName || 'ASHA' }; }
  // Every line carries an English twin so a device without a voice for her language still speaks.
  line(key, extra) {
    const v = { ...this.vars(), ...extra };
    const out = { lang: this.lang, text: t(this.lang, key, v) };
    if (this.lang !== 'en') out.en = t('en', key, key === 'confirm' && this.pendingSpoken ? { ...v, opt: options('en', this.q)[this.pendingSpoken.index] } : v);
    return out;
  }
  ev(type, data = {}) { this.events.push({ type, node: this.node, ...data }); }

  out(say, expect) {
    for (const s of say) this.transcript.push({ who: 'mm', ...s });
    return {
      node: this.node, say, expect: this.done ? null : expect, done: this.done, outcome: this.outcome, lang: this.lang,
      progress: { answered: this.answers.filter((a) => a != null).length, q: this.q, of: QUESTIONS.length },
      answers: [...this.answers], assessment: this.assessment,
    };
  }

  start() {
    if (this.opts.askLanguage) return this.enter('lang_menu');
    return this.enter('identity');
  }

  prompt(node = this.node) {
    switch (node) {
      case 'lang_menu': return { say: Object.entries(LANG_MENU).map(([l, text]) => ({ lang: l, text, ...(l !== 'en' ? { en: LANG_MENU_EN[l] } : {}) })), expect: { keys: '12345', timeoutSec: 8, labels: Object.fromEntries(Object.values(LANGS).map((x) => [x.key, x.native])) } };
      case 'identity': return { say: [this.line('greet'), this.line('identity')], expect: { keys: '12', timeoutSec: 8, labels: { 1: `I am ${this.m.firstName}`, 2: 'Someone else' } } };
      case 'pin': return { say: [this.line('pin')], expect: { keys: '0123456789', digits: 2, timeoutSec: 10, labels: { '': 'Type the 2-digit Mamta code' } } };
      case 'cantalk': return { say: [this.line('cantalk')], expect: { keys: '12', timeoutSec: 8, labels: { 1: 'Yes, I can talk', 2: 'Call me later' } } };
      case 'privacy': return { say: [this.line('privacy')], expect: { keys: '1', timeoutSec: 10, labels: { 1: 'Begin', 9: 'End the call safely', 0: 'Talk to a person' } } };
      case 'voice_consent': return { say: [this.line('voice_consent')], expect: { keys: '12', timeoutSec: 8, labels: { 1: 'Yes', 2: 'No' } } };
      case 'question': {
        const lines = [];
        if (this.q === this.firstQ && !this.introDone) { lines.push(this.resumed ? this.line('resume') : this.line('intro')); this.introDone = true; }
        const en = questionPrompt('en', this.q);
        questionPrompt(this.lang, this.q).forEach((text, i) => lines.push(this.lang === 'en' ? { lang: 'en', text } : { lang: this.lang, text, en: en[i] }));
        return { say: lines, expect: { keys: '1234', speech: true, timeoutSec: 10, options: options(this.lang, this.q), labels: Object.fromEntries(options(this.lang, this.q).map((o, i) => [i + 1, o])) } };
      }
      case 'confirm': return { say: [this.line('confirm', { opt: this.pendingSpoken.label })], expect: { keys: '1234', speech: true, timeoutSec: 8, labels: { 1: 'Yes, that is right' } } };
      case 'open': return { say: [this.line('open_q')], expect: { keys: '#', speech: true, freeText: true, timeoutSec: 15, labels: { '#': 'Skip', '': 'or speak / type below' } } };
      case 'crisis_busy': return { say: [this.line('crisis_busy'), this.line('helplines')], expect: { keys: '1', timeoutSec: 12, labels: { 1: 'Hear the numbers again' } } };
      default: return { say: [], expect: null };
    }
  }

  enter(node, pre = []) {
    this.node = node;
    if (node === 'question') this.firstQ ??= this.q;
    const p = this.prompt(node);
    return this.out([...pre, ...p.say], p.expect);
  }

  finish(outcome, say) {
    this.done = true;
    this.outcome = outcome;
    this.node = 'end';
    this.ev('call_end', { outcome });
    return this.out(say, null);
  }

  /** input: {type:'digit', value} | {type:'digits', value} | {type:'speech', text, confidence, voice} | {type:'timeout'} | {type:'hangup'} */
  step(input) {
    if (this.done) return this.out([], null);
    if (input.type === 'hangup') { this.ev('hangup', { atQuestion: this.q }); return this.finish(this.answers.some((a) => a != null) ? 'dropped' : 'no_answer', []); }
    if (input.type === 'timeout') return this.onTimeout();
    this.timeouts = 0;
    // Voice measurements can arrive with any input (on a real line they come from the audio around her answer).
    if (input.voice && this.voiceConsent && this.verified) this.voiceSamples.push(input.voice);
    if (input.type === 'speech') {
      this.transcript.push({ who: 'mother', text: input.text });
      // Safety net: listen for crisis words in ANY spoken answer, not only the open question.
      const hits = scanText(input.text);
      if (this.verified && (hits.self_harm || hits.harm_baby || hits.psychosis)) {
        this.openText += ' ' + input.text;
        this.ev('safety_words', { hits });
        return this.goCrisis();
      }
    } else {
      this.transcript.push({ who: 'mother', key: input.value });
    }
    const key = input.type === 'digit' || input.type === 'digits' ? String(input.value) : null;

    // Global keys. 9 (safe exit) works even before identity is confirmed.
    if (key === '9' && this.node !== 'pin') { this.ev('safe_exit'); return this.finish('safe_exit', [this.line('safe_exit')]); }
    if (this.verified && key && GLOBAL_HELP[key] && !['pin'].includes(this.node)) {
      const g = GLOBAL_HELP[key];
      if (g === 'operator') { this.ev('human_handoff', { reason: 'mother pressed 0' }); return this.finish('operator', [this.line('operator')]); }
      if (g === 'change_language') { this.returnTo = this.node; return this.enter('lang_menu'); }
      if (g === 'withdraw' && this.node !== 'question' && this.node !== 'confirm') { this.ev('consent_withdrawn'); return this.finish('withdrawn', [this.line('withdraw')]); }
      if (g === 'repeat') return this.enter(this.node);
    }

    switch (this.node) {
      case 'lang_menu': {
        const l = LANG_BY_KEY[key];
        if (!l) return this.invalid();
        this.lang = l;
        this.ev('language', { lang: l });
        const back = this.returnTo; this.returnTo = null;
        return this.enter(back || 'identity');
      }
      case 'identity':
        if (key === '1') { this.ev('identity_claimed'); return this.enter(this.m.pin ? 'pin' : 'cantalk'); }
        if (key === '2') { this.ev('not_her'); return this.finish('wrong_person', [this.line('cover')]); }
        return this.invalid();
      case 'pin': {
        const v = String(input.value ?? '');
        if (v.length < 2) return this.out([], { keys: '0123456789', digits: 2, timeoutSec: 10 });
        if (v === String(this.m.pin)) { this.verified = true; this.ev('verified'); return this.enter('cantalk'); }
        this.pinTries++;
        this.ev('pin_mismatch', { tries: this.pinTries });
        if (this.pinTries >= 2) return this.finish('unverified', [this.line('cover')]);
        return this.enter('pin', [this.line('pin_wrong')]);
      }
      case 'cantalk':
        if (key === '1') return this.enter('privacy');
        if (key === '2') { this.ev('reschedule_requested'); return this.finish('later', [this.line('later')]); }
        return this.invalid();
      case 'privacy':
        if (key === '1') return this.voiceConsent == null ? this.enter('voice_consent') : this.enter('question');
        return this.invalid();
      case 'voice_consent':
        if (key === '1' || key === '2') { this.voiceConsent = key === '1'; this.ev('voice_consent', { granted: this.voiceConsent }); return this.enter('question'); }
        return this.invalid();
      case 'question': {
        let idx = -1;
        if (key && '1234'.includes(key)) idx = Number(key) - 1;
        else if (input.type === 'speech') {
          const m = matchSpokenOption(this.lang, this.q, input.text);
          if (m.confidence >= 0.62) idx = m.index;
          else if (m.confidence >= 0.35 && m.index >= 0) {
            this.pendingSpoken = { index: m.index, label: options(this.lang, this.q)[m.index] };
            this.ev('asr_low_confidence', { confidence: Math.round(m.confidence * 100) / 100 });
            return this.enter('confirm');
          }
        }
        if (idx < 0) return this.invalid();
        return this.answer(idx);
      }
      case 'confirm':
        if (key === '1' && this.pendingSpoken) { const i = this.pendingSpoken.index; this.pendingSpoken = null; return this.answer(i); }
        this.pendingSpoken = null; this.node = 'question';
        return this.step(input);
      case 'open': {
        if (input.type === 'speech') this.openText += ' ' + input.text;
        return this.close();
      }
      case 'crisis_busy':
        if (key === '1') return this.enter('crisis_busy');
        return this.finish('crisis_callback', [this.line('helplines')]);
      default:
        return this.out([], null);
    }
  }

  answer(idx) {
    this.answers[this.q] = idx;
    this.invalids = 0;
    this.ev('answer', { q: QUESTIONS[this.q].id, score: idx });
    const ai = this.ackN++ % 3;
    const ack = { lang: this.lang, text: t(this.lang, 'ack')[ai], ...(this.lang !== 'en' ? { en: t('en', 'ack')[ai] } : {}) };
    if (this.q === 9 && idx >= 2) return this.goCrisis([ack]);
    const next = this.answers.findIndex((a) => a == null);
    if (next >= 0) { this.q = next; return this.enter('question', [ack]); }
    return this.enter('open', [ack]);
  }

  goCrisis(pre = []) {
    this.assessment = this.assessFn(this.answers, this.openText);
    this.assessment.tier = 'CRISIS';
    this.ev('crisis_protocol', { telemanas: this.opts.telemanasAvailable });
    const say = [...pre, this.line('crisis')];
    if (this.opts.telemanasAvailable) {
      this.ev('warm_transfer', { to: 'Tele-MANAS 14416' });
      return this.finish('warm_transfer', [...say, this.line('connecting')]);
    }
    this.ev('warm_transfer_failed', { to: 'Tele-MANAS 14416' });
    this.node = 'crisis_busy';
    const p = this.prompt('crisis_busy');
    return this.out([...say, ...p.say], p.expect);
  }

  close() {
    this.assessment = this.assessFn(this.answers, this.openText);
    const tier = this.assessment.tier;
    if (tier === 'CRISIS') return this.goCrisis();
    const key = tier === 'RED' ? 'close_red' : tier === 'AMBER' ? 'close_amber' : 'close_green';
    const say = [this.line(key)];
    if (this.assessment.flags.includes('violence')) say.push(this.line('dv'));
    return this.finish('completed', say);
  }

  invalid() {
    this.invalids++;
    this.ev('invalid_input', { count: this.invalids });
    if (this.invalids >= 3) return this.finish(this.answers.some((a) => a != null) ? 'abandoned' : 'no_engagement', [this.line('giveup')]);
    return this.enter(this.node, [this.line('invalid')]);
  }

  onTimeout() {
    this.timeouts++;
    this.ev('no_input', { count: this.timeouts });
    if (this.node === 'lang_menu' && this.timeouts >= 2) { this.timeouts = 0; return this.enter('identity'); }
    if (this.node === 'open') return this.close();
    if (this.node === 'crisis_busy') return this.finish('crisis_callback', [this.line('helplines')]);
    if (this.timeouts >= 3) return this.finish(this.answers.some((a) => a != null) ? 'abandoned' : 'no_engagement', [this.line('giveup')]);
    return this.enter(this.node, [this.line('noinput')]);
  }
}

export const LANG_LIST = Object.keys(LANGS);
