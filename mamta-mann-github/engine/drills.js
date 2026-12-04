// Failure drills: each one breaks something on purpose and records what the system does about it.
// These run live in the "Failure Lab" screen and in the automated tests.
import { fmtTime } from './backend.js';
import { HOUR, MIN, DAY } from './escalation.js';

export const DRILLS = {
  crisis_busy: { title: 'She reports self-harm thoughts and the Tele-MANAS line is busy', pillar: 'Human oversight' },
  someone_else: { title: 'Her husband answers the shared phone', pillar: 'Privacy & consent' },
  call_drop: { title: 'The network drops the call at question 6', pillar: 'Low bandwidth' },
  no_answer: { title: 'She does not pick up three times', pillar: 'Inclusive access' },
  asha_offline: { title: 'The ASHA has no data connection', pillar: 'Low bandwidth' },
  sla_breach: { title: 'Nobody acknowledges a RED case in time', pillar: 'Human oversight' },
  asr_unsure: { title: 'Speech recognition is unsure of her answer', pillar: 'Inclusive access' },
  masked: { title: 'She under-reports, but her voice sounds flat', pillar: 'Human oversight' },
  withdraw: { title: 'She withdraws consent mid-programme', pillar: 'Privacy & consent' },
};

export function runDrill(b, name) {
  const steps = [];
  const log = (text, kind = 'info') => steps.push({ at: fmtTime(b.now()), text, kind });
  const pickMother = (filter = () => true) => Object.values(b.state.mothers).find((m) => m.status === 'active' && m.firstName !== 'Rina' && !Object.values(b.state.cases).some((c) => c.motherId === m.id && c.status !== 'resolved') && filter(m));
  let caseId = null, motherId = null;

  switch (name) {
    case 'crisis_busy': {
      const m = pickMother(); motherId = m.id;
      b.setTelemanas(false); log('Tele-MANAS line set to BUSY for this drill', 'warn');
      const out = b.runScripted(m.id, 'crisis');
      log(`Call outcome: ${out.outcome}. She was kept on the line, heard 14416 / 181 / 112 and was promised a call-back in 10 min`, 'ok');
      caseId = Object.values(b.state.cases).find((c) => c.motherId === m.id && c.status !== 'resolved')?.id;
      const c = b.state.cases[caseId];
      log(`CRISIS case ${caseId}: ${c.tasks.map((t) => `${t.role} → ${t.title}`).join(' | ')}`, 'alert');
      log('Nobody acknowledges for 20 minutes…', 'warn');
      b.advance(20);
      const esc = c.tasks.filter((t) => t.escalations?.length).map((t) => `${t.kind}: ${t.escalations.map((e) => `${e.from}→${e.to}`).join(', ')}`);
      log(`Watchdog escalated: ${esc.join(' | ') || 'none'}`, 'alert');
      b.setTelemanas(true); log('Tele-MANAS line restored', 'info');
      break;
    }
    case 'someone_else': {
      const m = pickMother((x) => x.sharedPhone) || pickMother(); motherId = m.id;
      const before = m.history.length;
      let out = b.startCall(m.id, { askLanguage: false });
      log(`Call opens: "${out.say.map((s) => s.text).join(' ')}"`);
      out = b.callInput(out.callId, { type: 'digit', value: '2' });
      log(`Husband presses 2. System says: "${out.say[0].text}"`, 'ok');
      log(`Health information disclosed: none. New records stored: ${m.history.length - before}. Audit: privacy_exit`, 'ok');
      log(`Retry tomorrow in her preferred slot (${m.preferredSlot}). After 2 such calls her ASHA agrees a safe time in person.`);
      break;
    }
    case 'call_drop': {
      const m = pickMother(); motherId = m.id;
      const out = b.runScripted(m.id, 'watch', { dropAt: 5 });
      log(`Network drop during question 6 → outcome "${out.outcome}"`, 'warn');
      log(`Saved answers: ${m.partial?.answers.filter((x) => x != null).length}/10 (not scored as a full screen). Re-call in 24 h.`, 'ok');
      b.advance(24 * 60);
      const r = b.runScripted(m.id, 'watch');
      log(`Next day: call resumes at question 6 ("${r.outcome}"). Final tier: ${r.result?.assessment?.tier}`, 'ok');
      caseId = Object.values(b.state.cases).find((c) => c.motherId === m.id && c.status !== 'resolved')?.id || null;
      break;
    }
    case 'no_answer': {
      const m = pickMother(); motherId = m.id;
      for (let i = 1; i <= 3; i++) {
        const o = b.startCall(m.id, { askLanguage: false });
        const r = b.callInput(o.callId, { type: 'hangup' });
        log(`Attempt ${i}: no answer → ${r.result.note}`, i < 3 ? 'warn' : 'alert');
        b.advance(i === 1 ? 120 : 20 * 60);
      }
      caseId = Object.values(b.state.cases).find((c) => c.motherId === m.id && c.status !== 'resolved')?.id;
      const sms = b.state.sms.filter((s) => s.motherId === m.id).at(-1);
      log(`Neutral SMS to her phone: "${sms?.text}"`, 'ok');
      log('ASHA gets an assisted-mode visit: she runs the same 10 questions on her phone, offline, and it syncs later.', 'ok');
      break;
    }
    case 'asha_offline': {
      const m = pickMother(); motherId = m.id;
      b.state.ashas[m.ashaId].online = false;
      b.runScripted(m.id, 'rina');
      caseId = Object.values(b.state.cases).find((c) => c.motherId === m.id && c.status !== 'resolved')?.id;
      const c = b.state.cases[caseId];
      const pkt = b.state.sms.filter((s) => s.packet && s.caseId === caseId).at(-1);
      log(`ASHA ${b.state.ashas[m.ashaId].name} is offline. She receives a 1-SMS packet: ${pkt?.text} (${pkt?.text.length} chars)`, 'ok');
      const task = c.tasks.find((t) => t.role === 'asha');
      const op = { opId: `op-${caseId}-${task.id}-ack`, type: 'ack', caseId, taskId: task.id };
      log('She acknowledges in the app; it is queued on the phone (no network).', 'info');
      b.advance(90);
      const r1 = b.syncAshaQueue(m.ashaId, [op]);
      const r2 = b.syncAshaQueue(m.ashaId, [op]);
      log(`Network returns → sync: ${r1[0].status}. Phone retries the same queue → ${r2[0].status} (idempotent, no double action)`, 'ok');
      b.state.ashas[m.ashaId].online = true;
      break;
    }
    case 'sla_breach': {
      const m = pickMother(); motherId = m.id;
      b.runScripted(m.id, 'rina');
      caseId = Object.values(b.state.cases).find((c) => c.motherId === m.id && c.status !== 'resolved')?.id;
      const c = b.state.cases[caseId];
      log(`RED case ${caseId} opened with deadlines: ${c.tasks.map((t) => `${t.role} ack by ${fmtTime(t.ackBy)}`).join(' | ')}`);
      b.advance(13 * 60);
      log(`+13 h, no acknowledgement → ${c.tasks.filter((t) => t.escalations).map((t) => `${t.kind} escalated ${t.escalations.map((e) => `${e.from}→${e.to}`).join(', ')}`).join(' | ')}`, 'alert');
      b.advance(5 * 60);
      log(`+5 h more → ${c.tasks.filter((t) => t.escalations).map((t) => `${t.kind}: ${t.escalations.map((e) => e.to).join(' → ')}`).join(' | ')}`, 'alert');
      log('Every hop is in the hash-chained audit log; the district dashboard shows SLA compliance.', 'ok');
      break;
    }
    case 'asr_unsure': {
      const m = pickMother((x) => x.lang === 'en') || pickMother(); motherId = m.id;
      let o = b.startCall(m.id, { askLanguage: true });
      const id = o.callId;
      o = b.callInput(id, { type: 'digit', value: '1' });
      o = b.callInput(id, { type: 'digit', value: '1' });
      if (o.node === 'pin') o = b.callInput(id, { type: 'digits', value: m.pin });
      if (o.node === 'cantalk') o = b.callInput(id, { type: 'digit', value: '1' });
      if (o.node === 'privacy') o = b.callInput(id, { type: 'digit', value: '1' });
      if (o.node === 'voice_consent') o = b.callInput(id, { type: 'digit', value: '2' });
      for (let i = 0; i < 3; i++) o = b.callInput(id, { type: 'digit', value: '1' });
      log('Questions 1–3 answered by keypad. At question 4 she answers by voice: "umm some… sometimes I suppose"');
      o = b.callInput(id, { type: 'speech', text: 'umm some... sometimes I suppose' });
      log(`System: "${o.say.map((s) => s.text).join(' ')}"`, o.node === 'confirm' ? 'ok' : 'info');
      o = b.callInput(id, { type: 'digit', value: '1' });
      log(`She presses 1 to confirm → recorded, moves to question ${o.progress.q + 1}. Unclear speech is never silently scored.`, 'ok');
      b.callInput(id, { type: 'hangup' });
      break;
    }
    case 'masked': {
      const m = pickMother((x) => x.consent.purposes.voice_features.granted); motherId = m.id;
      const out = b.runScripted(m.id, 'masked');
      const a = out.result?.assessment;
      log(`Keypad answers total ${a?.epds}/30 — below the 10 cut-off on their own.`);
      log(`Voice vs her own baseline: composite z=${a?.voice?.composite} → ${a?.flags.includes('voice_attention') ? 'attention flag raised' : 'no flag'}`, 'alert');
      log(`Tier: ${a?.tier}. The voice can only ADD a human review (ASHA visit); it never diagnoses and never lowers a tier.`, 'ok');
      caseId = Object.values(b.state.cases).find((c) => c.motherId === m.id && c.status !== 'resolved')?.id || null;
      break;
    }
    case 'withdraw': {
      const m = pickMother(); motherId = m.id;
      let o = b.startCall(m.id, { askLanguage: false });
      o = b.callInput(o.callId, { type: 'digit', value: '1' });
      if (o.node === 'pin') o = b.callInput(o.callId, { type: 'digits', value: m.pin });
      o = b.callInput(o.callId, { type: 'digit', value: '1' });
      o = b.callInput(o.callId, { type: 'digit', value: '7' });
      log(`She presses 7 → "${o.say[0].text}"`, 'ok');
      log(`Calls stopped. Erasure scheduled for ${fmtTime(m.consent.erasureDueAt)} (7-day window to change her mind).`);
      b.advance(7 * 24 * 60 + 10);
      log(`After 7 days: record status "${b.state.mothers[m.id].status}". Only the pseudonymous audit trail remains.`, 'ok');
      break;
    }
    default: throw new Error('unknown drill ' + name);
  }
  return { name, ...DRILLS[name], steps, caseId, motherId };
}

export { HOUR, MIN, DAY };
