// Interoperability: a case exported as an HL7 FHIR R4 Bundle so it can travel to ABDM-compliant
// systems (JANANI / RCH, PHC EMR, Tele-MANAS) instead of the mother carrying papers.
import { QUESTIONS } from './i18n.js';
import { pseudonym } from './audit.js';

export function toFhirBundle(c, m, now) {
  const pid = pseudonym(m.id);
  const last = m.history.at(-1);
  const iso = (ts) => new Date(ts).toISOString();
  const entries = [
    { resource: { resourceType: 'Patient', id: pid, identifier: [{ system: 'urn:mamta-mann:pseudonym', value: pid }, { system: 'https://healthid.abdm.gov.in (ABHA, linked with consent)', value: '[redacted]' }], gender: 'female', extension: [{ url: 'urn:mamta-mann:postpartum-days', valueInteger: Math.round((now - m.deliveryAt) / 86400000) }] } },
  ];
  if (last) {
    entries.push({ resource: {
      resourceType: 'QuestionnaireResponse', id: `qr-${c.id}`, status: last.complete === false ? 'in-progress' : 'completed', subject: { reference: `Patient/${pid}` }, authored: iso(last.at),
      questionnaire: 'urn:mamta-mann:questionnaire:epds-aligned-voice-v1',
      item: QUESTIONS.map((q, i) => ({ linkId: q.id, code: [{ system: 'http://loinc.org', code: q.loinc }], text: q.domain, answer: last.answers[i] == null ? [] : [{ valueInteger: last.answers[i] }] })),
    } });
    entries.push({ resource: {
      resourceType: 'Observation', id: `obs-${c.id}`, status: 'final', category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'survey' }] }],
      code: { coding: [{ system: 'http://loinc.org', code: '71354-5', display: 'Edinburgh Postnatal Depression Scale [EPDS]' }], text: 'EPDS-aligned voice screen total (adapted wording)' },
      subject: { reference: `Patient/${pid}` }, effectiveDateTime: iso(last.at), valueInteger: last.epds,
      interpretation: [{ text: c.tier }], note: (c.reasons || []).map((r) => ({ text: r })),
    } });
  }
  entries.push({ resource: { resourceType: 'Flag', id: `flag-${c.id}`, status: c.status === 'resolved' ? 'inactive' : 'active', code: { text: `Perinatal mental health: ${c.tier}` }, subject: { reference: `Patient/${pid}` } } });
  for (const tk of c.tasks) {
    entries.push({ resource: { resourceType: 'Task', id: tk.id, status: tk.status === 'done' ? 'completed' : tk.status === 'acknowledged' ? 'accepted' : 'requested', intent: 'order', priority: c.tier === 'CRISIS' ? 'stat' : c.tier === 'RED' ? 'urgent' : 'routine', description: tk.title, for: { reference: `Patient/${pid}` }, owner: { display: tk.escalatedTo || tk.role }, restriction: { period: { end: iso(tk.dueAt) } } } });
  }
  return { resourceType: 'Bundle', type: 'collection', timestamp: iso(now), entry: entries };
}
