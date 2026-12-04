// Purpose-bound consent ledger (DPDP Act 2023 / DPDP Rules 2025 style): every purpose is granted,
// recorded and withdrawable on its own. Nothing is processed for a purpose without a live grant.
export const PURPOSES = {
  screening_calls: { label: 'Wellbeing check-in calls', required: true, retentionDays: 365 },
  voice_features: { label: 'Voice measurements (no recording kept)', required: false, retentionDays: 90 },
  share_asha: { label: 'Share results with my ASHA', required: true, retentionDays: 365 },
  share_doctor: { label: 'Share results with PHC doctor / counsellor', required: true, retentionDays: 365 },
  family_contact: { label: 'Contact a family member I name in an emergency', required: false, retentionDays: 365 },
};

export function newConsent(now, grants = {}, channel = 'asha_visit_voice') {
  const c = { purposes: {}, history: [], withdrawnAll: false, erasureDueAt: null };
  for (const p of Object.keys(PURPOSES)) {
    const on = grants[p] ?? PURPOSES[p].required;
    c.purposes[p] = { granted: !!on, at: now, channel };
    c.history.push({ at: now, purpose: p, granted: !!on, channel });
  }
  return c;
}

export function setConsent(consent, purpose, granted, now, channel) {
  if (!PURPOSES[purpose]) throw new Error('unknown purpose ' + purpose);
  consent.purposes[purpose] = { granted: !!granted, at: now, channel };
  consent.history.push({ at: now, purpose, granted: !!granted, channel });
  return consent;
}

export function hasConsent(consent, purpose) {
  return !!consent && !consent.withdrawnAll && !!consent.purposes[purpose]?.granted;
}

export function withdrawAll(consent, now, channel, coolingDays = 7) {
  consent.withdrawnAll = true;
  for (const p of Object.keys(consent.purposes)) consent.purposes[p] = { granted: false, at: now, channel };
  consent.history.push({ at: now, purpose: '*', granted: false, channel });
  consent.erasureDueAt = now + coolingDays * 86400000;
  return consent;
}

export function restoreAll(consent, now, channel) {
  consent.withdrawnAll = false;
  consent.erasureDueAt = null;
  for (const p of Object.keys(PURPOSES)) consent.purposes[p] = { granted: PURPOSES[p].required, at: now, channel };
  consent.history.push({ at: now, purpose: '*', granted: true, channel });
  return consent;
}
