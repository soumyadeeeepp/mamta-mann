// Running-cost and capacity model. Every number is an explicit, editable assumption (docs/SCALE_AND_COST.md).
export const ASSUMPTIONS = {
  telephonyPerMinINR: 0.6, // bulk outbound voice rate assumed for a government programme (assumption, to be tendered)
  avgCallMin: 4.5, // greeting + 10 questions + close
  retryOverhead: 1.35, // extra dial attempts / partial calls
  smsINR: 0.18, smsPerScreen: 2, // Exotel list price from INR 0.18 per SMS at volume
  speechAiPerCallINR: 0.7, // self-hosted open ASR/TTS (IndicConformer / IndicF5) on a shared GPU, amortised
  computeStoragePerCallINR: 0.35,
  opsSupportPerCallINR: 1.0,
  screensPerMother: 5, // ~2, 6, 10, 14 weeks and 6 months postpartum (antenatal add-on optional)
  birthsPerYearDistrict: 25000, // e.g. a district of ~1.5 million people
  peakHourShare: 0.15,
};

export function costModel(a = ASSUMPTIONS) {
  const telephony = a.telephonyPerMinINR * a.avgCallMin * a.retryOverhead;
  const sms = a.smsINR * a.smsPerScreen;
  const perScreen = telephony + sms + a.speechAiPerCallINR + a.computeStoragePerCallINR + a.opsSupportPerCallINR;
  const perMother = perScreen * a.screensPerMother;
  const districtYear = perMother * a.birthsPerYearDistrict;
  const callsPerDayDistrict = (a.birthsPerYearDistrict * a.screensPerMother) / 365;
  const national = { births: 25000000 };
  national.callsPerDay = (national.births * a.screensPerMother) / 365;
  national.peakCallsPerHour = national.callsPerDay * a.peakHourShare;
  national.concurrentAtPeak = (national.peakCallsPerHour * a.avgCallMin) / 60;
  national.yearCostCr = (perMother * national.births) / 1e7;
  return {
    breakdown: { telephony: r2(telephony), sms: r2(sms), speechAi: a.speechAiPerCallINR, computeStorage: a.computeStoragePerCallINR, opsSupport: a.opsSupportPerCallINR },
    perScreen: r2(perScreen), perMother: r2(perMother), districtYearLakh: r2(districtYear / 1e5), callsPerDayDistrict: Math.round(callsPerDayDistrict),
    national: { callsPerDay: Math.round(national.callsPerDay), peakCallsPerHour: Math.round(national.peakCallsPerHour), concurrentAtPeak: Math.round(national.concurrentAtPeak), yearCostCr: r2(national.yearCostCr) },
  };
}
const r2 = (x) => Math.round(x * 100) / 100;
