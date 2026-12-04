// Mamta Mann core service. Pure JS with injected storage, so the SAME code runs in the Node server
// (server/server.js) and inside the browser for the standalone demo.
import { CallSession } from './callflow.js';
import { assess, TIER_META, TIERS, itemHighlights } from './risk.js';
import { planActions, overdueEscalations, ROLES, APPROVAL_REQUIRED, MIN, HOUR, DAY } from './escalation.js';
import { appendAudit, verifyAudit, pseudonym } from './audit.js';
import { setConsent, withdrawAll, restoreAll, hasConsent, PURPOSES } from './consent.js';
import { compareVoice, baselineFrom, simulatedFeatures } from './voice.js';
import { createCohort, PERSONAS, stripTrack } from './sim.js';
import { planAshaDay } from './planner.js';
import { QUESTIONS, LANGS, t } from './i18n.js';
import { MODEL } from './model.js';
import { toFhirBundle } from './fhir.js';
import { costModel } from './cost.js';

export const VERSION = '1.0.0';

export class Backend {
  constructor({ state = null, seed = 42, start = Date.UTC(2026, 11, 4, 4, 30), persist = null } = {}) {
    this.persist = persist;
    this.listeners = new Set();
    this.sessions = new Map();
    this.state = state || Backend.freshState(seed, start);
  }

  static freshState(seed, start) {
    const cohort = createCohort(seed, start);
    const st = {
      version: VERSION, seed, clock: start, telemanasAvailable: true,
      ...cohort, calls: {}, cases: {}, approvals: {}, sms: [], audit: [], processedOps: {}, counters: { call: 0, case: 0, task: 0, sms: 0, appr: 0 },
    };
    appendAudit(st.audit, { ts: start, actor: 'system', action: 'system_start', details: { version: VERSION, model: MODEL.version, mothers: Object.keys(cohort.mothers).length } });
    // Seed a realistic backlog so dashboards are alive on first open.
    const b = new Backend({ state: st });
    b.seedBacklog();
    return st;
  }

  // ---------- plumbing ----------
  now() { return this.state.clock; }
  id(kind) { const c = ++this.state.counters[kind]; return `${kind.toUpperCase()}-${String(c).padStart(4, '0')}`; }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data = {}) { for (const fn of this.listeners) { try { fn({ type, at: this.now(), ...data }); } catch { /* listener errors never break the service */ } } }
  save() { if (this.persist) this.persist(this.state); }
  audit(actor, action, subjectId, details = {}) {
    return appendAudit(this.state.audit, { ts: this.now(), actor, action, subject: subjectId ? pseudonym(subjectId) : null, details });
  }
  mother(id) { const m = this.state.mothers[id]; if (!m) throw new Error('unknown mother ' + id); return m; }

  // ---------- clock & watchdogs ----------
  advance(minutes = 60) {
    const target = this.now() + minutes * MIN;
    // step in 5-minute slices so escalations fire in order
    while (this.state.clock < target) {
      this.state.clock = Math.min(target, this.state.clock + 5 * MIN);
      this.tick();
    }
    this.save();
    this.emit('clock', { clock: this.now() });
    return { clock: this.now() };
  }

  tick() {
    const now = this.now();
    const esc = overdueEscalations(Object.values(this.state.cases), now);
    for (const e of esc) {
      const c = this.state.cases[e.caseId];
      const task = c.tasks.find((x) => x.id === e.taskId);
      task.escalatedTo = e.to;
      task.escalations = [...(task.escalations || []), { at: now, from: e.from, to: e.to }];
      task.ackBy = now + (c.tier === 'CRISIS' ? 15 * MIN : 4 * HOUR);
      c.escalationLevel = Math.max(c.escalationLevel || 0, task.escalations.length);
      this.audit('watchdog', 'sla_escalation', c.motherId, { case: c.id, task: task.id, from: e.from, to: e.to, kind: task.kind });
      this.queueSms(e.to, c, `SLA missed: ${task.title}`);
      this.emit('escalation', { caseId: c.id, taskId: task.id, to: e.to });
    }
    for (const m of Object.values(this.state.mothers)) {
      if (m.consent.withdrawnAll && m.consent.erasureDueAt && now >= m.consent.erasureDueAt && m.status !== 'erased') this.erase(m.id);
    }
  }

  // ---------- calls ----------
  startCall(motherId, { askLanguage = true, telemanasAvailable = this.state.telemanasAvailable, channel = 'ivr_outbound' } = {}) {
    const m = this.mother(motherId);
    if (!hasConsent(m.consent, 'screening_calls')) {
      this.audit('system', 'call_blocked_no_consent', m.id, {});
      return { blocked: true, reason: 'No active consent for check-in calls' };
    }
    const callId = this.id('call');
    const asha = this.state.ashas[m.ashaId];
    const prevTotal = m.history.at(-1)?.epds ?? null;
    const session = new CallSession({
      mother: { id: m.id, firstName: m.firstName, pin: m.pin, lang: m.lang, ashaName: asha?.name.split(' ')[0], voiceConsent: m.consent.purposes.voice_features.granted ? null : false },
      resume: m.partial ? { answers: m.partial.answers } : null,
      options: { askLanguage, telemanasAvailable },
      assess: (answers, text) => assess({ answers, prevTotal, voice: this.voiceFor(m, session), ctx: m.ctx, text, missed: this.recentMissed(m), daysPostpartum: Math.round((this.now() - m.deliveryAt) / DAY) }),
    });
    this.sessions.set(callId, session);
    this.state.calls[callId] = { id: callId, motherId, startedAt: this.now(), channel, status: 'live', resumed: !!m.partial };
    this.audit('ivr', 'call_started', m.id, { call: callId, channel, resumed: !!m.partial });
    const out = session.start();
    this.emit('call', { callId, node: out.node });
    return { callId, ...out };
  }

  callInput(callId, input) {
    const s = this.sessions.get(callId);
    if (!s) throw new Error('call not live: ' + callId);
    const out = s.step(input);
    this.emit('call', { callId, node: out.node, done: out.done });
    if (out.done) return { callId, ...out, result: this.finalizeCall(callId) };
    return { callId, ...out };
  }

  voiceFor(m, session) {
    if (!session || !session.voiceConsent || !session.voiceSamples.length) return null;
    const agg = aggregateVoice(session.voiceSamples);
    return compareVoice(agg, baselineFrom(m.voiceHistory));
  }

  recentMissed(m) { return m.callAttempts.filter((a) => a.outcome === 'no_answer' && this.now() - a.at < 30 * DAY).length; }

  finalizeCall(callId) {
    const s = this.sessions.get(callId);
    const call = this.state.calls[callId];
    const m = this.mother(call.motherId);
    const now = this.now();
    const outcome = s.outcome;
    call.status = 'ended'; call.endedAt = now; call.outcome = outcome; call.lang = s.lang; call.events = s.events.map((e) => e.type);
    m.callAttempts.push({ at: now, outcome, callId });
    if (s.lang !== m.lang && s.events.some((e) => e.type === 'language')) { m.lang = s.lang; this.audit('ivr', 'language_preference_updated', m.id, { lang: s.lang }); }
    if (s.voiceConsent !== null && s.voiceConsent !== m.consent.purposes.voice_features.granted) {
      setConsent(m.consent, 'voice_features', s.voiceConsent, now, 'ivr_keypad');
      this.audit('ivr', 'consent_changed', m.id, { purpose: 'voice_features', granted: s.voiceConsent });
    }
    const answered = s.answers.filter((a) => a != null).length;
    const result = { outcome, callId, motherId: m.id };

    if (outcome === 'withdrawn') { this.withdraw(m.id, 'ivr_keypad'); return { ...result, note: 'Consent withdrawn; erasure scheduled in 7 days' }; }
    if (outcome === 'wrong_person' || outcome === 'unverified' || outcome === 'safe_exit') {
      // Privacy-first exits: nothing about her health was said; nothing new is stored.
      this.audit('ivr', 'privacy_exit', m.id, { call: callId, outcome });
      m.privacyExits = (m.privacyExits || 0) + 1;
      m.nextCallAt = now + DAY;
      if (m.privacyExits >= 2 || outcome === 'unverified') this.openCase(m, { tier: 'GREEN', flags: ['privacy'], reasons: ['Could not speak privately on 2 calls: agree a safe time or number in person'] }, [{ kind: 'privacy_visit', role: 'asha', title: 'Agree a safe time / number to call, in private', dueAt: now + 3 * DAY, ackBy: now + DAY, status: 'pending' }]);
      if (answered === 0) return { ...result, note: 'Cover message played. No health information disclosed.' };
    }
    if (outcome === 'later') { m.nextCallAt = now + DAY; this.audit('ivr', 'call_rescheduled', m.id, { slot: m.preferredSlot }); return { ...result, note: `Rescheduled to tomorrow ${m.preferredSlot}` }; }
    if (outcome === 'operator') {
      this.openCase(m, { tier: m.lastTier || 'GREEN', flags: ['handoff'], reasons: ['Mother asked to talk to a person'] }, [{ kind: 'human_callback', role: 'anm', title: 'Call her back: she asked for a person', dueAt: now + HOUR, ackBy: now + 20 * MIN, status: 'pending' }]);
      this.audit('ivr', 'human_handoff', m.id, { call: callId });
    }
    if (outcome === 'no_answer' || outcome === 'no_engagement') return { ...result, ...this.handleNoAnswer(m) };

    if (answered === 0 && !s.assessment) return result;
    const a = s.assessment || s.assessFn(s.answers, s.openText);
    const complete = answered === QUESTIONS.length;
    if (!complete) {
      m.partial = { answers: [...s.answers], at: now };
      m.nextCallAt = now + DAY;
      this.audit('ivr', 'partial_saved', m.id, { answered, resumeAt: m.nextCallAt });
    } else {
      m.partial = null;
    }
    // Voice: store numbers only, and only with consent.
    const voice = this.voiceFor(m, s);
    if (voice && !voice.abstain && hasConsent(m.consent, 'voice_features')) m.voiceHistory.push(stripTrack(aggregateVoice(s.voiceSamples)));
    if (complete || a.tier === 'CRISIS' || (a.item10 ?? 0) >= 1) {
      m.history.push({ at: now, answers: [...s.answers], epds: a.epds, tier: a.tier, lang: s.lang, channel: call.channel, callId, voice: voice ? { composite: voice.composite, abstain: voice.abstain, flag: voice.flag } : null, reasons: a.reasons, p: a.p, complete });
      m.lastTier = a.tier;
    }
    this.audit('risk_engine', 'assessment', m.id, { call: callId, tier: a.tier, score: a.epds, item10: a.item10, p: a.p, rules: a.reasons.length, voice: voice ? (voice.abstain ? 'abstained' : voice.composite) : 'none', model: MODEL.version });
    if (a.tier !== 'GREEN' || a.flags.length) {
      const plan = planActions(a, { now, outcome });
      if (plan.tasks.length) this.openCase(m, a, plan.tasks, callId);
      for (const tpl of plan.neutralSms) this.smsToMother(m, tpl);
      m.nextCallAt = now + plan.nextCallIn;
    } else if (complete) {
      m.nextCallAt = now + 14 * DAY;
    }
    result.assessment = a;
    this.save();
    this.emit('assessment', { motherId: m.id, tier: a.tier });
    return result;
  }

  handleNoAnswer(m) {
    const now = this.now();
    const recent = m.callAttempts.filter((x) => (x.outcome === 'no_answer' || x.outcome === 'no_engagement') && now - x.at < 3 * DAY).length;
    const ladder = [2 * HOUR, 20 * HOUR, 2 * DAY];
    this.audit('ivr', 'no_answer', m.id, { attempt: recent });
    if (recent >= 3) {
      this.openCase(m, { tier: m.lastTier === 'RED' ? 'RED' : 'AMBER', flags: ['unreachable'], reasons: [`Unreachable on ${recent} calls: ASHA-assisted screen at home`] }, [{ kind: 'assisted_screen', role: 'asha', title: 'Assisted check-in at home (ASHA app, works offline)', dueAt: now + 2 * DAY, ackBy: now + DAY, status: 'pending' }]);
      this.smsToMother(m, 'missed_call');
      m.nextCallAt = now + 7 * DAY;
      return { note: 'Retry ladder exhausted: ASHA assisted-mode visit created; SMS with free missed-call number sent', attempt: recent };
    }
    m.nextCallAt = now + ladder[recent - 1 || 0];
    return { note: `Retry scheduled in ${Math.round(ladder[recent - 1 || 0] / HOUR)} h (attempt ${recent} of 3)`, attempt: recent };
  }

  openCase(m, a, tasks, callId = null) {
    const now = this.now();
    let c = Object.values(this.state.cases).find((x) => x.motherId === m.id && x.status !== 'resolved');
    if (!c) {
      c = { id: this.id('case'), motherId: m.id, ashaId: m.ashaId, facility: m.facility, tier: a.tier, status: 'open', createdAt: now, tasks: [], notes: [], reasons: [], escalationLevel: 0, flags: [] };
      this.state.cases[c.id] = c;
      this.audit('escalation_agent', 'case_opened', m.id, { case: c.id, tier: a.tier });
    } else if (TIERS.indexOf(a.tier) > TIERS.indexOf(c.tier)) {
      this.audit('escalation_agent', 'case_tier_raised', m.id, { case: c.id, from: c.tier, to: a.tier });
      c.tier = a.tier;
    }
    c.updatedAt = now;
    c.reasons = a.reasons || c.reasons;
    c.flags = [...new Set([...(c.flags || []), ...(a.flags || [])])];
    c.lastCall = callId || c.lastCall;
    c.p = a.p ?? c.p;
    for (const tk of tasks) {
      const task = { id: this.id('task'), createdAt: now, ...tk, ackBy0: tk.ackBy };
      c.tasks.push(task);
      this.audit('escalation_agent', 'task_assigned', m.id, { case: c.id, task: task.id, kind: task.kind, role: task.role, dueAt: task.dueAt });
      this.queueSms(task.role, c, task.title);
    }
    this.emit('case', { caseId: c.id });
    return c;
  }

  // ---------- messaging (SMS is the fallback channel for basic phones & weak networks) ----------
  smsToMother(m, template) {
    const asha = this.state.ashas[m.ashaId];
    // Deliberately neutral wording: a shared phone must not reveal a mental-health concern.
    const text = template === 'missed_call'
      ? `Health Centre: We could not reach you for mother & baby care. Give a free missed call to 1800-XXX-6262 and we will call back. Help 24x7: 14416`
      : `Health Centre: ${asha?.name.split(' ')[0] || 'Your ASHA'} didi will meet you soon for mother & baby care. Free help 24x7: 14416`;
    return this.pushSms({ to: 'mother', motherId: m.id, text, template });
  }

  queueSms(role, c, title) {
    const m = this.state.mothers[c.motherId];
    if (role !== 'asha') return this.pushSms({ to: role, caseId: c.id, text: `[${ROLES[role] || role}] ${c.tier}: ${m.firstName} (${m.village}) — ${title}` });
    // One-SMS packet: fits 160 chars, parseable by the ASHA app when there is no data connection.
    const packet = smsPacket(c, m);
    return this.pushSms({ to: 'asha', ashaId: c.ashaId, caseId: c.id, text: packet, packet: true });
  }

  pushSms(msg) {
    const s = { id: this.id('sms'), at: this.now(), ...msg };
    this.state.sms.push(s);
    if (this.state.sms.length > 400) this.state.sms.splice(0, this.state.sms.length - 400);
    this.emit('sms', { smsId: s.id, to: s.to });
    return s;
  }

  // ---------- human actions ----------
  ackTask(caseId, taskId, actor) {
    const { c, task } = this.task(caseId, taskId);
    if (task.status === 'pending') { task.status = 'acknowledged'; task.ackAt = this.now(); task.ackBy_actor = actor; }
    if (c.status === 'open') c.status = 'in_progress';
    this.audit(actor, 'task_acknowledged', c.motherId, { case: c.id, task: task.id, lateBy: Math.max(0, Math.round((this.now() - (task.escalations?.[0]?.at ?? task.ackBy)) / MIN)) });
    this.save(); this.emit('case', { caseId });
    return task;
  }

  completeTask(caseId, taskId, actor, note = '') {
    const { c, task } = this.task(caseId, taskId);
    task.status = 'done'; task.doneAt = this.now(); task.note = note;
    if (note) c.notes.push({ at: this.now(), by: actor, text: note });
    this.audit(actor, 'task_completed', c.motherId, { case: c.id, task: task.id, kind: task.kind });
    this.save(); this.emit('case', { caseId });
    return task;
  }

  addNote(caseId, actor, text) {
    const c = this.state.cases[caseId];
    c.notes.push({ at: this.now(), by: actor, text });
    this.audit(actor, 'note_added', c.motherId, { case: c.id });
    this.save(); this.emit('case', { caseId });
  }

  /** Irreversible or sensitive actions need a named human approver (MO). */
  requestApproval(caseId, action, actor, detail = '') {
    const c = this.state.cases[caseId];
    const m = this.mother(c.motherId);
    if (action === 'family_contact' && !hasConsent(m.consent, 'family_contact')) return { refused: true, reason: 'She has not consented to family contact. Ask her first.' };
    const id = this.id('appr');
    this.state.approvals[id] = { id, caseId, action, requestedBy: actor, requestedAt: this.now(), status: 'pending', approverRole: APPROVAL_REQUIRED[action] || 'mo', detail };
    this.audit(actor, 'approval_requested', c.motherId, { case: caseId, approval: id, action });
    this.save(); this.emit('approval', { id });
    return this.state.approvals[id];
  }

  decide(approvalId, actor, approve, reason = '') {
    const ap = this.state.approvals[approvalId];
    if (!ap || ap.status !== 'pending') throw new Error('approval not pending');
    if (actor.split(':')[0] !== ap.approverRole) return { refused: true, reason: `Only the ${ROLES[ap.approverRole]} can approve this` };
    ap.status = approve ? 'approved' : 'rejected'; ap.decidedBy = actor; ap.decidedAt = this.now(); ap.reason = reason;
    const c = this.state.cases[ap.caseId];
    this.audit(actor, approve ? 'approval_granted' : 'approval_rejected', c.motherId, { case: c.id, approval: ap.id, action: ap.action, reason });
    if (approve && ap.action.startsWith('close_case')) { c.status = 'resolved'; c.resolvedAt = this.now(); this.audit(actor, 'case_resolved', c.motherId, { case: c.id }); }
    this.save(); this.emit('case', { caseId: c.id });
    return ap;
  }

  resolveCase(caseId, actor) {
    const c = this.state.cases[caseId];
    if (c.tier === 'RED' || c.tier === 'CRISIS') return this.requestApproval(caseId, c.tier === 'RED' ? 'close_case_red' : 'close_case_crisis', actor, 'Close case');
    c.status = 'resolved'; c.resolvedAt = this.now();
    this.audit(actor, 'case_resolved', c.motherId, { case: c.id });
    this.save(); this.emit('case', { caseId });
    return c;
  }

  task(caseId, taskId) {
    const c = this.state.cases[caseId];
    if (!c) throw new Error('unknown case');
    const task = c.tasks.find((x) => x.id === taskId);
    if (!task) throw new Error('unknown task');
    return { c, task };
  }

  /** Assisted mode: the ASHA asks the same 10 questions face to face (her app works offline). */
  assistedScreen(motherId, answers, actor, text = '') {
    const m = this.mother(motherId);
    if (!hasConsent(m.consent, 'screening_calls')) return { blocked: true, reason: 'No active consent' };
    const now = this.now();
    const a = assess({ answers, prevTotal: m.history.at(-1)?.epds ?? null, voice: null, ctx: m.ctx, text, missed: this.recentMissed(m), daysPostpartum: Math.round((now - m.deliveryAt) / DAY) });
    m.history.push({ at: now, answers: [...answers], epds: a.epds, tier: a.tier, lang: m.lang, channel: 'asha_assisted', reasons: a.reasons, p: a.p, complete: a.complete });
    m.lastTier = a.tier; m.partial = null;
    this.audit(actor, 'assisted_screen', m.id, { tier: a.tier, score: a.epds, model: MODEL.version });
    if (a.tier !== 'GREEN' || a.flags.length) {
      const plan = planActions(a, { now, outcome: 'completed' });
      if (plan.tasks.length) this.openCase(m, a, plan.tasks.filter((tk) => !(tk.role === 'asha' && tk.kind === 'asha_visit')));
      m.nextCallAt = now + plan.nextCallIn;
    } else m.nextCallAt = now + 14 * DAY;
    for (const c of Object.values(this.state.cases)) if (c.motherId === m.id && c.status !== 'resolved') for (const tk of c.tasks) if (tk.kind === 'assisted_screen' && tk.status !== 'done') { tk.status = 'done'; tk.doneAt = now; }
    this.save(); this.emit('assessment', { motherId: m.id, tier: a.tier });
    return { assessment: a };
  }

  // ---------- offline ASHA app sync (idempotent) ----------
  syncAshaQueue(ashaId, ops = []) {
    const results = [];
    for (const op of ops) {
      if (this.state.processedOps[op.opId]) { results.push({ opId: op.opId, status: 'duplicate_ignored' }); continue; }
      try {
        if (op.type === 'ack') this.ackTask(op.caseId, op.taskId, `asha:${ashaId}`);
        else if (op.type === 'done') this.completeTask(op.caseId, op.taskId, `asha:${ashaId}`, op.note || '');
        else if (op.type === 'note') this.addNote(op.caseId, `asha:${ashaId}`, op.note);
        this.state.processedOps[op.opId] = this.now();
        results.push({ opId: op.opId, status: 'applied' });
      } catch (e) { results.push({ opId: op.opId, status: 'error', error: e.message }); }
    }
    this.audit(`asha:${ashaId}`, 'offline_sync', null, { ops: ops.length, applied: results.filter((r) => r.status === 'applied').length });
    this.save();
    return results;
  }

  // ---------- consent & data rights ----------
  setConsent(motherId, purpose, granted, channel = 'asha_app') {
    const m = this.mother(motherId);
    setConsent(m.consent, purpose, granted, this.now(), channel);
    if (purpose === 'voice_features' && !granted) m.voiceHistory = [];
    this.audit(channel, 'consent_changed', m.id, { purpose, granted });
    this.save(); this.emit('consent', { motherId });
    return m.consent;
  }

  withdraw(motherId, channel = 'ivr_keypad') {
    const m = this.mother(motherId);
    withdrawAll(m.consent, this.now(), channel);
    m.status = 'withdrawn'; m.nextCallAt = null; m.voiceHistory = [];
    this.audit(channel, 'consent_withdrawn_all', m.id, { erasureDueAt: m.consent.erasureDueAt });
    this.save(); this.emit('consent', { motherId });
    return m.consent;
  }

  restore(motherId, channel = 'asha_app') {
    const m = this.mother(motherId);
    restoreAll(m.consent, this.now(), channel);
    m.status = 'active'; m.nextCallAt = this.now() + DAY;
    this.audit(channel, 'consent_restored', m.id, {});
    this.save();
    return m.consent;
  }

  erase(motherId) {
    const m = this.mother(motherId);
    const keep = { id: m.id, status: 'erased', ashaId: m.ashaId, facility: m.facility, district: m.district, lang: m.lang, consent: m.consent, erasedAt: this.now(), firstName: 'Erased', lastName: '', village: '—', history: [], voiceHistory: [], callAttempts: [], ctx: {}, baby: {}, pos: m.pos };
    this.state.mothers[motherId] = keep;
    for (const c of Object.values(this.state.cases)) if (c.motherId === motherId) { c.notes = []; c.reasons = ['[erased]']; c.status = 'resolved'; }
    this.audit('system', 'data_erased', motherId, { retained: 'pseudonymous audit trail only' });
    this.save();
  }

  /** DPDP right to access: everything held about her, in plain language. */
  exportMyData(motherId) {
    const m = this.mother(motherId);
    const pid = pseudonym(m.id);
    return {
      you: { name: `${m.firstName} ${m.lastName}`, village: m.village, language: LANGS[m.lang]?.name, phone: m.phone },
      consent: Object.fromEntries(Object.entries(m.consent.purposes).map(([k, v]) => [PURPOSES[k].label, v.granted ? 'Yes' : 'No'])),
      checkIns: m.history.map((h) => ({ date: new Date(h.at).toISOString().slice(0, 10), score: h.epds, result: TIER_META[h.tier].label })),
      voiceMeasurements: `${m.voiceHistory.length} sets of numbers (no recordings)`,
      whoSawYourRecord: this.state.audit.filter((e) => e.subject === pid && e.action === 'record_viewed').map((e) => ({ when: new Date(e.ts).toISOString().slice(0, 16).replace('T', ' '), who: e.actor })),
    };
  }

  /** Status view for the mother (read out on IVR / short SMS link): what happens next, in her language. */
  motherStatus(motherId) {
    const m = this.mother(motherId);
    const c = Object.values(this.state.cases).find((x) => x.motherId === m.id && x.status !== 'resolved');
    const asha = this.state.ashas[m.ashaId];
    const next = c?.tasks.filter((x) => x.status !== 'done').sort((a, b) => a.dueAt - b.dueAt)[0];
    return {
      name: m.firstName, lang: m.lang,
      lines: [
        next ? `${next.role === 'asha' ? asha.name + ' (ASHA)' : ROLES[next.role]} will ${next.role === 'asha' ? 'visit you' : 'call you'} by ${fmtTime(next.dueAt)}.` : 'No pending follow-up. Next check-in call: ' + (m.nextCallAt ? fmtTime(m.nextCallAt) : 'paused') + '.',
        'Free help any time: Tele-MANAS 14416. Women helpline 181.',
      ],
    };
  }

  viewRecord(motherId, actor) {
    const m = this.mother(motherId);
    this.audit(actor, 'record_viewed', m.id, {});
    return m;
  }

  // ---------- read models ----------
  listCases({ role = null, ashaId = null, facility = null, includeResolved = false } = {}) {
    const now = this.now();
    return Object.values(this.state.cases)
      .filter((c) => includeResolved || c.status !== 'resolved')
      .filter((c) => !ashaId || c.ashaId === ashaId)
      .filter((c) => !facility || c.facility === facility)
      .filter((c) => !role || c.tasks.some((tk) => tk.status !== 'done' && (tk.escalatedTo || tk.role) === role))
      .map((c) => ({ ...c, mother: this.state.mothers[c.motherId], overdue: c.tasks.some((tk) => tk.status === 'pending' && now > tk.ackBy) }))
      .sort((a, b) => TIERS.indexOf(b.tier) - TIERS.indexOf(a.tier) || (a.tasks[0]?.dueAt ?? 0) - (b.tasks[0]?.dueAt ?? 0));
  }

  ashaPlan(ashaId) {
    const tasks = [];
    for (const c of this.listCases({ ashaId })) for (const tk of c.tasks) if ((tk.escalatedTo || tk.role) === 'asha' || tk.role === 'asha') if (tk.status !== 'done') tasks.push({ ...tk, caseId: c.id, motherId: c.motherId, tier: c.tier, p: c.p });
    return planAshaDay({ tasks, mothers: this.state.mothers, now: this.now() });
  }

  talkingPoints(motherId) {
    const m = this.mother(motherId);
    const last = m.history.at(-1);
    if (!last) return [];
    return itemHighlights(last.answers).map((h) => ({ domain: h.domain, level: ['', 'a little', 'often', 'most of the time'][h.v], question: t(m.lang, QUESTIONS[h.i].id) }));
  }

  overview() {
    const now = this.now();
    const ms = Object.values(this.state.mothers).filter((m) => m.status !== 'erased');
    const last30 = (h) => now - h.at < 30 * DAY;
    const screened = ms.filter((m) => m.history.some(last30));
    const tiers = Object.fromEntries(TIERS.map((tr) => [tr, ms.filter((m) => m.lastTier === tr).length]));
    const cases = Object.values(this.state.cases);
    const tasks = cases.flatMap((c) => c.tasks.map((tk) => ({ ...tk, tier: c.tier })));
    const due = tasks.filter((tk) => tk.ackAt || now > (tk.ackBy0 ?? tk.ackBy));
    const onTime = due.filter((tk) => tk.ackAt && tk.ackAt <= (tk.ackBy0 ?? tk.ackBy)).length;
    const calls = Object.values(this.state.calls);
    const byLang = {};
    for (const m of ms) { byLang[m.lang] ||= { mothers: 0, flagged: 0 }; byLang[m.lang].mothers++; if (m.lastTier !== 'GREEN') byLang[m.lang].flagged++; }
    const byDistrict = {};
    for (const m of ms) { const d = m.district; byDistrict[d] ||= { mothers: 0, screened: 0, flagged: 0 }; byDistrict[d].mothers++; if (m.history.some(last30)) byDistrict[d].screened++; if (m.lastTier !== 'GREEN') byDistrict[d].flagged++; }
    const trend = [];
    for (let w = 7; w >= 0; w--) {
      const from = now - (w + 1) * 7 * DAY, to = now - w * 7 * DAY;
      const hs = ms.flatMap((m) => m.history.filter((h) => h.at >= from && h.at < to));
      trend.push({ week: 8 - w, screens: hs.length, flagged: hs.filter((h) => h.tier !== 'GREEN').length });
    }
    return {
      clock: now, mothers: ms.length, screened30: screened.length, tiers,
      openCases: cases.filter((c) => c.status !== 'resolved').length,
      overdueTasks: tasks.filter((tk) => tk.status === 'pending' && now > tk.ackBy).length,
      slaOnTime: due.length ? Math.round((onTime / due.length) * 100) : 100,
      escalations: tasks.reduce((s, tk) => s + (tk.escalations?.length || 0), 0),
      calls: calls.length, callOutcomes: count(calls.map((c) => c.outcome || 'live')),
      basicPhoneShare: Math.round((ms.filter((m) => m.phoneType === 'basic').length / ms.length) * 100),
      voiceConsentShare: Math.round((ms.filter((m) => hasConsent(m.consent, 'voice_features')).length / ms.length) * 100),
      byLang, byDistrict, trend, audit: verifyAudit(this.state.audit), model: { version: MODEL.version, ...MODEL.metrics },
      cost: costModel(),
    };
  }

  auditLog(limit = 200) { return this.state.audit.slice(-limit).reverse(); }
  verifyAudit() { return verifyAudit(this.state.audit); }
  tamperDemo() { const e = this.state.audit[Math.max(1, this.state.audit.length - 5)]; e.details = { ...e.details, tampered: true }; return { seq: e.seq, ...verifyAudit(this.state.audit) }; }
  repairDemo() { /* restore by recomputing from a clean copy is impossible by design; demo resets instead */ return { note: 'Hash chains cannot be silently repaired. Reset the demo to restore.' }; }
  fhirBundle(caseId) { const c = this.state.cases[caseId]; return toFhirBundle(c, this.state.mothers[c.motherId], this.now()); }
  setTelemanas(available) { this.state.telemanasAvailable = !!available; this.audit('ops', 'telemanas_status', null, { available }); this.save(); return available; }
  smsLog(limit = 60) { return this.state.sms.slice(-limit).reverse(); }

  /** Peak-day load test on a throw-away copy: n complete calls through the real state machine + rules + audit. */
  loadTest(n = 2000) {
    const b = new Backend({ seed: 7, start: this.now() });
    const ms = Object.values(b.state.mothers);
    const personas = ['coping', 'coping', 'coping', 'watch', 'rina', 'masked', 'crisis'];
    const tiers = {};
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
    for (let i = 0; i < n; i++) {
      const m = ms[i % ms.length];
      m.partial = null; m.consent.withdrawnAll = false;
      const out = b.runScripted(m.id, personas[i % personas.length]);
      const tr = out.result?.assessment?.tier || out.outcome;
      tiers[tr] = (tiers[tr] || 0) + 1;
      b.state.clock += 20000;
    }
    const ms_ = (typeof performance !== 'undefined' ? performance : Date).now() - t0;
    return { calls: n, ms: Math.round(ms_), perSecond: Math.round((n / ms_) * 1000), perMinute: Math.round((n / ms_) * 60000), tiers, auditEntries: b.state.audit.length, auditOk: verifyAudit(b.state.audit).ok, cases: Object.keys(b.state.cases).length };
  }

  // ---------- autopilot (demo personas) ----------
  autopilotInputs(persona, { lang = null, pin = null } = {}) {
    const P = PERSONAS[persona];
    const seq = [];
    if (lang) seq.push({ type: 'digit', value: LANGS[lang].key });
    seq.push({ type: 'digit', value: '1' });
    if (pin) seq.push({ type: 'digits', value: pin });
    seq.push({ type: 'digit', value: '1' }, { type: 'digit', value: '1' });
    return { P, seq };
  }

  /** Run a full scripted call (used by drills, tests and the demo video). */
  runScripted(motherId, persona, opts = {}) {
    const m = this.mother(motherId);
    const P = PERSONAS[persona];
    let out = this.startCall(motherId, { askLanguage: !!opts.lang, telemanasAvailable: opts.telemanasAvailable ?? this.state.telemanasAvailable });
    if (out.blocked) return out;
    const id = out.callId;
    const feed = (input) => { if (!out.done) out = this.callInput(id, input); return out; };
    if (opts.lang) feed({ type: 'digit', value: LANGS[opts.lang].key });
    feed({ type: 'digit', value: '1' });
    if (out.node === 'pin') feed({ type: 'digits', value: m.pin });
    if (out.node === 'cantalk') feed({ type: 'digit', value: '1' });
    if (out.node === 'privacy') feed({ type: 'digit', value: '1' });
    if (out.node === 'voice_consent') feed({ type: 'digit', value: opts.voiceConsent === false ? '2' : '1' });
    const s = this.sessions.get(id);
    let qi = 0;
    while (!out.done && out.node === 'question') {
      const ans = P.answers[s.q];
      if (opts.dropAt != null && qi === opts.dropAt) { feed({ type: 'hangup' }); break; }
      if (s.voiceConsent) s.voiceSamples.push(simulatedFeatures(P.mood, 100 + s.q + qi * 7));
      feed({ type: 'digit', value: String(ans + 1) });
      qi++;
    }
    if (!out.done && out.node === 'open') feed(P.text ? { type: 'speech', text: P.text } : { type: 'digit', value: '#' });
    if (!out.done && out.node === 'crisis_busy') feed({ type: 'timeout' });
    return out;
  }

  seedBacklog() {
    const ms = Object.values(this.state.mothers);
    const save = this.persist; this.persist = null;
    const t0 = this.state.clock;
    // Calls over the last ~30 hours so every queue has real, explainable, upcoming work.
    const plan = [[2, 'watch'], [12, 'rina'], [4, 'masked'], [17, 'watch'], [21, 'rina'], [6, 'watch'], [26, 'masked'], [33, 'rina'], [9, 'rina']];
    this.state.clock = t0 - 30 * HOUR;
    for (const [i, persona] of plan) {
      const m = ms[i % ms.length];
      if (m.firstName === 'Rina') continue;
      this.runScripted(m.id, persona);
      this.state.clock += 3 * HOUR + 20 * MIN;
    }
    const cs = Object.values(this.state.cases);
    const last = cs.find((c) => c.motherId === ms[33 % ms.length].id) || cs.at(-1);
    // Most work is acknowledged on time; the last case is left untouched so the watchdog has something to escalate.
    for (const c of cs) {
      if (c === last) continue;
      for (const tk of c.tasks) { this.state.clock = Math.min(tk.createdAt + 40 * MIN, t0); if (tk.status === 'pending') this.ackTask(c.id, tk.id, tk.role === 'asha' ? `asha:${c.ashaId}` : `${tk.role}:duty`); }
    }
    for (const c of cs.filter((x) => x.ashaId !== 'asha_sunita').slice(0, 2)) {
      const tk = c.tasks.find((x) => x.role === 'asha' && x.status !== 'done');
      if (tk) { this.state.clock = t0 - HOUR; this.completeTask(c.id, tk.id, `asha:${c.ashaId}`, 'Visited. Talked with her and her mother-in-law; started BA session 1.'); }
    }
    this.state.clock = t0;
    this.tick();
    this.persist = save;
  }
}

function aggregateVoice(samples) {
  const keys = ['f0_sd_st', 'energy_sd_db', 'pause_ratio', 'rate_syl_s', 'snr_db', 'f0_median_hz'];
  const ok = samples.filter((s) => s && s.quality === 'ok');
  if (!ok.length) return { quality: 'poor', reason: 'no usable audio' };
  const out = { quality: 'ok', simulated: ok.some((s) => s.simulated), n: ok.length };
  for (const k of keys) { const xs = ok.map((s) => s[k]).filter((x) => typeof x === 'number').sort((a, b) => a - b); out[k] = xs[Math.floor(xs.length / 2)]; }
  return out;
}

export function smsPacket(c, m) {
  // MM1|tier|case|first name|village|due(min)|hash  — ≤160 chars, no diagnosis words.
  const due = Math.max(0, Math.round((Math.min(...c.tasks.filter((x) => x.status !== 'done').map((x) => x.dueAt)) - c.updatedAt) / 60000));
  const body = `MM1|${c.tier[0]}|${c.id}|${m.firstName}|${m.village}|${due}`;
  return `${body}|${simpleHash(body)}`;
}

function simpleHash(s) { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36).slice(0, 4); }
function count(xs) { return xs.reduce((o, x) => ((o[x] = (o[x] || 0) + 1), o), {}); }
export function fmtTime(ts) { const d = new Date(ts + 5.5 * 3600000); return d.toISOString().slice(0, 16).replace('T', ' ') + ' IST'; }
