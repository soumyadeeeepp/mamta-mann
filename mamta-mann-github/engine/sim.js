// Synthetic pilot cohort (two first districts). Every name, number and score here is invented.
import { mulberry32, simulatedFeatures } from './voice.js';
import { newConsent } from './consent.js';
import { assess } from './risk.js';

const DAY = 86400000;

export const DISTRICTS = {
  KDP: { name: 'Kendrapara', state: 'Odisha', blocks: ['Rajnagar', 'Pattamundai', 'Aul'] },
  CGL: { name: 'Chengalpattu', state: 'Tamil Nadu', blocks: ['Thiruporur', 'Madurantakam'] },
};

export const FACILITIES = {
  phc_rajnagar: { id: 'phc_rajnagar', name: 'PHC Rajnagar', district: 'KDP', mo: 'Dr. Ananya Mishra' },
  phc_pattamundai: { id: 'phc_pattamundai', name: 'PHC Pattamundai', district: 'KDP', mo: 'Dr. Subrat Panda' },
  phc_aul: { id: 'phc_aul', name: 'PHC Aul', district: 'KDP', mo: 'Dr. Farhana Begum' },
  phc_thiruporur: { id: 'phc_thiruporur', name: 'PHC Thiruporur', district: 'CGL', mo: 'Dr. K. Senthil' },
  phc_madurantakam: { id: 'phc_madurantakam', name: 'PHC Madurantakam', district: 'CGL', mo: 'Dr. Lakshmi Narayanan' },
};

export const ASHAS = {
  asha_sunita: { id: 'asha_sunita', name: 'Sunita Behera', facility: 'phc_rajnagar', village: 'Talchua', lang: 'or', phone: '9xxxxx2101', online: true },
  asha_kabita: { id: 'asha_kabita', name: 'Kabita Sahoo', facility: 'phc_pattamundai', village: 'Batighar', lang: 'or', phone: '9xxxxx2102', online: true },
  asha_rehana: { id: 'asha_rehana', name: 'Rehana Bibi', facility: 'phc_aul', village: 'Kanakpur', lang: 'bn', phone: '9xxxxx2103', online: true },
  asha_selvi: { id: 'asha_selvi', name: 'Selvi Murugan', facility: 'phc_thiruporur', village: 'Nemmeli', lang: 'ta', phone: '9xxxxx2104', online: true },
  asha_kavitha: { id: 'asha_kavitha', name: 'Kavitha Raj', facility: 'phc_madurantakam', village: 'Karumbakkam', lang: 'ta', phone: '9xxxxx2105', online: true },
};

const NAMES = {
  or: [['Rina', 'Sethi'], ['Puja', 'Behera'], ['Sasmita', 'Rout'], ['Lipika', 'Mallick'], ['Jyoti', 'Swain'], ['Pragyan', 'Jena'], ['Smruti', 'Nayak'], ['Bijaya', 'Pradhan'], ['Mamina', 'Das'], ['Sunanda', 'Barik']],
  hi: [['Pooja', 'Yadav'], ['Kiran', 'Devi'], ['Neha', 'Kumari'], ['Anjali', 'Paswan'], ['Rekha', 'Singh'], ['Sapna', 'Mahto']],
  bn: [['Rumki', 'Mondal'], ['Mousumi', 'Das'], ['Tania', 'Sk'], ['Payel', 'Ghorai'], ['Sumana', 'Bag']],
  ta: [['Kavya', 'Selvam'], ['Divya', 'Raman'], ['Priya', 'Arumugam'], ['Anitha', 'Velu'], ['Revathi', 'Murugan'], ['Saranya', 'Ilango'], ['Gayathri', 'Pandian']],
  en: [['Sharon', 'Thomas'], ['Fatima', 'Rahman'], ['Ritu', 'Fernandes']],
};

const VILLAGES = {
  asha_sunita: ['Talchua', 'Gupti', 'Jamboo'], asha_kabita: ['Batighar', 'Ostia', 'Tikhiri'], asha_rehana: ['Kanakpur', 'Ramnagar', 'Bari'],
  asha_selvi: ['Nemmeli', 'Kovalam', 'Thandalam'], asha_kavitha: ['Karumbakkam', 'Achirupakkam', 'Melmaruvathur'],
};

/** Demo personas with scripted answers (keypad index 0..3 per question) and a mood for the simulated voice. */
export const PERSONAS = {
  rina: { label: 'Rina, 22, day 19 (struggling quietly)', answers: [2, 2, 2, 1, 1, 2, 2, 2, 2, 0], mood: 0.8, text: 'Everyone asks about the baby. I just feel tired and empty all the time.' },
  coping: { label: 'Coping well', answers: [0, 0, 1, 1, 0, 1, 0, 0, 0, 0], mood: 0.1, text: '' },
  watch: { label: 'Some symptoms (watch)', answers: [1, 1, 2, 2, 1, 1, 1, 1, 1, 0], mood: 0.4, text: 'My mother-in-law helps, but I worry a lot.' },
  masked: { label: 'Under-reports, voice sounds flat', answers: [1, 1, 1, 1, 0, 1, 1, 1, 0, 0], mood: 0.95, text: '' },
  crisis: { label: 'Self-harm thoughts (crisis path)', answers: [2, 3, 2, 2, 2, 3, 3, 3, 3, 2], mood: 0.9, text: '' },
};

export function createCohort(seed = 42, now = Date.now()) {
  const r = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const mothers = {};
  const plan = [
    ['asha_sunita', ['or', 'or', 'or', 'or', 'hi', 'bn', 'or', 'or', 'hi', 'or']],
    ['asha_kabita', ['or', 'or', 'hi', 'or', 'or', 'bn', 'or', 'hi']],
    ['asha_rehana', ['bn', 'bn', 'or', 'bn', 'hi', 'bn', 'or']],
    ['asha_selvi', ['ta', 'ta', 'en', 'ta', 'ta', 'hi', 'ta', 'en']],
    ['asha_kavitha', ['ta', 'ta', 'ta', 'en', 'ta', 'ta', 'hi']],
  ];
  const used = {};
  let n = 0;
  for (const [ashaId, langs] of plan) {
    const asha = ASHAS[ashaId];
    langs.forEach((lang, i) => {
      const pool = NAMES[lang];
      used[lang] = (used[lang] || 0) + 1;
      const [first, last] = pool[(used[lang] - 1) % pool.length];
      const id = `M${String(1001 + n++)}`;
      const isRina = ashaId === 'asha_sunita' && i === 0;
      const daysPP = isRina ? 19 : Math.floor(8 + r() * 80);
      const ctx = {
        history: r() < 0.12, support_low: isRina || r() < 0.25, ipv: !isRina && r() < 0.08,
        infant_unwell: r() < 0.08, adolescent: r() < 0.08, first_baby: isRina || r() < 0.4,
      };
      const village = isRina ? 'Talchua' : pick(VILLAGES[ashaId]);
      const m = {
        id, firstName: first, lastName: last, age: isRina ? 22 : Math.floor(19 + r() * 15), lang,
        phone: `9${Math.floor(100000000 + r() * 899999999)}`.replace(/^(\d{2})\d{6}/, '$1xxxxxx'),
        phoneType: r() < 0.55 ? 'basic' : 'smart', sharedPhone: r() < 0.35,
        pin: String(10 + Math.floor(r() * 89)), ashaId, facility: asha.facility, district: FACILITIES[asha.facility].district,
        village, pos: { x: Math.round((r() * 6 - 3) * 10) / 10, y: Math.round((r() * 6 - 3) * 10) / 10 },
        deliveryAt: now - daysPP * DAY,
        baby: { sex: isRina ? 'F' : r() < 0.5 ? 'F' : 'M', weightKg: Math.round((2.3 + r() * 1.3) * 10) / 10 },
        ctx, consent: newConsent(now - daysPP * DAY + 2 * DAY, { voice_features: r() < 0.75 || isRina }),
        history: [], voiceHistory: [], callAttempts: [], status: 'active', partial: null,
        preferredSlot: pick(['10:00–12:00', '14:00–16:00', '17:00–19:00']), sources: { delivery: 'JANANI/RCH (mock)', vaccines: 'U-WIN (mock)' },
        nextCallAt: now + Math.floor(r() * 5) * DAY,
      };
      if (isRina) { m.pin = '27'; m.sharedPhone = true; m.phoneType = 'basic'; }
      // Past screens every ~14 days since delivery (max 4), so trends and personal voice baselines exist.
      let level = Math.max(1, Math.min(20, Math.round((ctx.support_low ? 8 : 5) + (ctx.history ? 3 : 0) + (ctx.ipv ? 3 : 0) + (r() - 0.5) * 6)));
      if (isRina) level = 6;
      const slots = [];
      for (let d = 12 + Math.floor(r() * 4); d <= daysPP - 2; d += 14) slots.push(d);
      for (const d of slots.slice(-4)) {
        level = isRina ? level + 2 : Math.max(0, Math.min(22, level + Math.round((r() - 0.5) * 5)));
        const answers = spread(level, r);
        if (answers[9] > 0) answers[9] = 0;
        const voice = m.consent.purposes.voice_features.granted ? simulatedFeatures(Math.min(1, level / 22), Math.floor(r() * 1e6)) : null;
        const at = m.deliveryAt + d * DAY + Math.floor(r() * 8) * 3600000;
        const a = assess({ answers, prevTotal: m.history.at(-1)?.epds ?? null, voice: null, ctx: m.ctx });
        m.history.push({ at, answers, epds: a.epds, tier: a.tier, lang, channel: 'ivr', complete: true });
        if (voice) m.voiceHistory.push(stripTrack(voice));
      }
      if (isRina && m.voiceHistory.length < 2) m.voiceHistory.push(stripTrack(simulatedFeatures(0.3, 91)), stripTrack(simulatedFeatures(0.35, 92)));
      m.lastTier = m.history.at(-1)?.tier || 'GREEN';
      mothers[id] = m;
    });
  }
  return { mothers, ashas: structuredClone(ASHAS), facilities: structuredClone(FACILITIES), districts: DISTRICTS };
}

function spread(total, r) {
  const a = Array(10).fill(0);
  let left = total, guard = 0;
  while (left > 0 && guard++ < 500) { const i = Math.floor(r() * 9); if (a[i] < 3) { a[i]++; left--; } }
  return a;
}

export function stripTrack(v) { const { pitch_track, ...rest } = v; return rest; }
