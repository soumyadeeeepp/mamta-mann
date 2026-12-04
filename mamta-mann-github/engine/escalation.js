// Turns an assessment into human work with deadlines, and escalates when a deadline is missed.
// Rule: the AI never closes a case and never does anything irreversible; people do, and it is logged.
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;

export const ROLES = {
  asha: 'ASHA',
  anm: 'ANM (sub-centre nurse)',
  counsellor: 'Tele-MANAS counsellor',
  mo: 'Medical Officer, PHC',
  block_mo: 'Block Medical Officer',
};
export const ESCALATION_CHAIN = ['asha', 'anm', 'mo', 'block_mo'];

export function planActions(a, { now, outcome }) {
  const tasks = [];
  const add = (kind, role, title, dueIn, ackIn, extra = {}) => tasks.push({ kind, role, title, dueAt: now + dueIn, ackBy: now + ackIn, status: 'pending', ...extra });
  let nextCallIn = 14 * DAY;
  const neutralSms = [];
  if (a.tier === 'CRISIS') {
    if (outcome === 'warm_transfer') add('telemanas_followup', 'counsellor', 'Confirm Tele-MANAS session happened; agree safety plan', 2 * HOUR, 15 * MIN);
    else add('counsellor_callback', 'counsellor', 'URGENT call-back (warm transfer failed)', 10 * MIN, 5 * MIN);
    add('asha_safety_visit', 'asha', 'Go to her now. Stay with her; do not leave her alone', 2 * HOUR, 15 * MIN);
    add('mo_review', 'mo', 'Same-day clinical review; decide psychiatry referral', 6 * HOUR, 15 * MIN);
    if (a.flags.includes('psychosis')) add('emergency_psych', 'mo', 'Possible postpartum psychosis: emergency psychiatric assessment (108 if needed)', 1 * HOUR, 10 * MIN);
    if (a.flags.includes('harm_baby')) add('infant_safety', 'anm', 'Infant safety check with family support (with her consent)', 2 * HOUR, 15 * MIN);
    nextCallIn = 2 * DAY;
  } else if (a.tier === 'RED') {
    add('counsellor_callback', 'counsellor', 'Counselling call (Tele-MANAS / PHC)', 24 * HOUR, 4 * HOUR);
    add('asha_visit', 'asha', 'Home visit: talk, check support at home, start Behavioural Activation', 48 * HOUR, 12 * HOUR);
    add('mo_review', 'mo', 'Review case; decide medication / psychiatry referral', 72 * HOUR, 24 * HOUR);
    nextCallIn = 7 * DAY;
  } else if (a.tier === 'AMBER') {
    add('asha_visit', 'asha', 'Supportive home visit + Behavioural Activation session 1', 7 * DAY, 48 * HOUR);
    nextCallIn = 14 * DAY;
  }
  if (a.flags.includes('violence')) add('safety_followup', 'anm', 'Private safety conversation; offer 181 / One Stop Centre', 24 * HOUR, 6 * HOUR);
  if (a.flags.includes('incomplete') || outcome === 'dropped' || outcome === 'abandoned') nextCallIn = 1 * DAY;
  if (a.tier !== 'GREEN') neutralSms.push('care_followup');
  return { tasks, nextCallIn, neutralSms };
}

/** Watchdog: any task not acknowledged by its ackBy moves one step up the chain. */
export function overdueEscalations(cases, now) {
  const out = [];
  for (const c of cases) {
    if (c.status === 'resolved') continue;
    for (const task of c.tasks) {
      if (task.status !== 'pending' || now <= task.ackBy) continue;
      const chain = task.role === 'counsellor' ? ['counsellor', 'mo', 'block_mo'] : ESCALATION_CHAIN;
      const cur = chain.indexOf(task.escalatedTo || task.role);
      const nextRole = chain[Math.min(cur + 1, chain.length - 1)];
      if (nextRole === (task.escalatedTo || task.role)) continue;
      out.push({ caseId: c.id, taskId: task.id, from: task.escalatedTo || task.role, to: nextRole });
    }
  }
  return out;
}

export const APPROVAL_REQUIRED = {
  close_case_red: 'mo',
  close_case_crisis: 'mo',
  psychiatry_referral: 'mo',
  family_contact: 'mo',
};

export { MIN, HOUR, DAY };
