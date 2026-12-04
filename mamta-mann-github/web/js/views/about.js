// How it works: architecture, design principles mapped to the journey, stack, sources.
import { esc } from '../ui.js';

export const SOURCES = [
  ['Postpartum depression prevalence in India is 22% (meta-review)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10927066'],
  ['Treatment gap for depression in India: 79.1% (National Mental Health Survey)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6609075/'],
  ['India has 0.75 psychiatrists per 1 lakh people (PIB backgrounder)', 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2188003'],
  ['ASHAs screen with a short NIMHANS questionnaire during home visits', 'https://theprint.in/india/one-in-five-new-mothers-face-postpartum-depression-says-sudha-murty-flags-need-for-national-policy/3011906/'],
  ['A mother declined a 150 km referral for specialist care (UNICEF India)', 'https://www.unicef.org/india/blog/beyond-one-mothers-story'],
  ['ASHA-delivered Behavioural Activation for PPD is feasible and acceptable', 'https://www.frontiersin.org/articles/10.3389/fpsyt.2024.1284674'],
  ['Voice biomarkers of perinatal depression (pilot study)', 'https://arxiv.org/abs/2505.06412'],
  ['Suicide is a leading cause of death among women of childbearing age in India', 'https://healthpolicy-watch.news/india-maternal-mortality-suicide/'],
  ['Tele-MANAS 14416: free, 24x7, multi-language (PIB)', 'https://pib.gov.in/PressReleasePage.aspx?PRID=2022057'],
  ['Over 10.29 lakh ASHAs (PIB)', 'https://pib.gov.in/PressReleasePage.aspx?PRID=2096075'],
  ['2.5 crore births registered in 2024 (Civil Registration System)', 'https://www.outlookindia.com/national/india-registered-over-25-crore-births-in-2024-what-the-civil-registration-system-report-reveals'],
  ['56.2% of women aged 15+ own a mobile phone (NSO CMS Telecom 2025)', 'https://ruralindiaonline.org/as/library/resource/comprehensive-modular-survey-telecom-2025/'],
  ['EPDS may be reproduced with citation (Cox, Holden & Sagovsky 1987)', 'https://depts.washington.edu/psychres/wordpress/wp-content/uploads/2017/09/edinburgh_scale.pdf'],
  ['LOINC 71354-5: Edinburgh Postnatal Depression Scale panel', 'https://www.findacode.com/loinc/71354-5--edinburgh-postnatal-depression-scale-epds.html'],
  ['AI4Bharat IndicConformer: open ASR for 22 Indian languages (MIT)', 'https://github.com/AI4Bharat/IndicConformerASR'],
  ['AI4Bharat IndicF5: open TTS incl. Bengali, Hindi, Odia, Tamil (MIT)', 'https://aikosh.indiaai.gov.in/home/models/details/aibharat_indicf5.html'],
  ['DPDP Rules 2025 notified; phased over 18 months (PIB)', 'https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf'],
  ['JANANI: upgraded RCH portal linked to U-WIN, ABHA registration', 'https://www.healthcareitnews.com/news/asia/india-upgrades-maternal-child-health-platform'],
  ['Women Helpline 181 integrated with ERSS 112', 'https://www.myscheme.gov.in/schemes/whl-181'],
];

export const PILLARS = [
  ['Privacy & consent', 'Before any question: is it her, plus a private 2-digit code. Neutral cover message to anyone else; 9 hides the call; 7 withdraws; consent per purpose; every record view logged and visible to her.', 'On a shared phone, a husband or in-law learning she screened positive can put her at risk, and she will never answer honestly.'],
  ['Inclusive access', 'A plain voice call in her chosen language (5 today), keypad or speech, no reading needed. 0 reaches a person. ASHA assisted mode on the doorstep.', 'The mothers most at risk (rural, low literacy, no smartphone) are exactly the ones every app excludes.'],
  ['Low bandwidth & offline', 'Works over 2G voice. A dropped call resumes at the same question. ASHA app queues actions offline and syncs idempotently. Alerts fit in one SMS.', 'A dropped call loses a disclosure; an offline ASHA misses a crisis.'],
  ['Interoperability', 'Delivery date & ABHA from JANANI/RCH; calls timed to U-WIN vaccine days; warm transfer to Tele-MANAS 14416; FHIR R4 + LOINC export.', 'Without it: re-registration, papers, and nobody downstream sees the result.'],
  ['Auditability & human oversight', 'Fixed explainable rules; every task has a human owner and deadline; MO approval to close RED/CRISIS, refer or contact family; hash-chained audit; her own status view.', 'A silent AI decision about suicide risk is unsafe and would never be trusted.'],
  ['Scale & operations', '~1,900 complete calls per second on one laptop CPU core (measured); ₹6 per check-in; ₹7.6 lakh/year per district; 2-block pilot → district → state.', 'A pilot that cannot afford its second district never helps anyone.'],
];

export async function render(root) {
  root.innerHTML = `<div class="grid" style="gap:16px">
  <div class="card"><h3>Architecture</h3>${ARCH}</div>
  <div class="card"><h3>Design principles, mapped to the journey</h3><table><tr><th style="width:190px">Principle</th><th>Where it applies</th><th style="width:300px">Why it fails without it</th></tr>
    ${PILLARS.map(([p, w, f]) => `<tr><td><b class="small">${esc(p)}</b></td><td class="small">${esc(w)}</td><td class="small muted">${esc(f)}</td></tr>`).join('')}</table></div>
  <div class="grid g2">
    <div class="card"><h3>Models &amp; stack, and why</h3><ul class="small" style="padding-left:18px;margin:0">
      <li><b>Call engine</b>: explicit state machine (JavaScript), shared by the browser demo, the Node server and the IVR webhook. Deterministic and testable.</li>
      <li><b>Speech</b>: AI4Bharat IndicConformer (ASR) and IndicF5 (TTS), open-source (MIT), self-hosted in India: no per-call API fees, no audio leaving the country. The demo uses the browser's speech engine.</li>
      <li><b>Voice measures</b>: pitch variation, loudness variation, pausing and speech rate computed with plain DSP; only numbers are kept.</li>
      <li><b>Risk</b>: fixed clinical rules for safety + a logistic-regression model (scikit-learn → JSON) that only orders follow-up. Small, explainable, calibrated.</li>
      <li><b>Server</b>: zero-dependency Node.js 18+, JSON-RPC, Server-Sent Events, ExoML/TwiML webhook. Production: PostgreSQL + a telephony provider.</li>
      <li><b>Data</b>: 100% synthetic cohort (40 mothers, 5 ASHAs, 2 districts). No real person's data anywhere. No API keys.</li></ul></div>
    <div class="card"><h3>Safety note</h3>
      <div class="notice" style="margin-top:12px">Mamta Mann is a screening and routing aid, not a diagnostic device. Every alert is handled by a trained person. Non-English wording is a draft pending native-speaker and clinical review; production must use validated EPDS translations.</div></div>
  </div>
  <div class="card"><h3>Sources</h3><ol class="small" style="margin:0;padding-left:20px">${SOURCES.map(([t, u]) => `<li style="margin:3px 0">${esc(t)} — <a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\//, '').slice(0, 70))}</a></li>`).join('')}</ol></div></div>`;
}

const ARCH = `<svg class="arch" viewBox="0 0 1100 430" font-family="Inter, system-ui, sans-serif">
  <defs><marker id="ar" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="#6A7680"/></marker></defs>
  <rect x="10" y="120" width="170" height="130" rx="16" fill="#FDF1DE" stroke="#F2A33A"/>
  <text x="95" y="150" text-anchor="middle" font-weight="700" font-size="14">Mother</text>
  <text x="95" y="172" text-anchor="middle" font-size="12" fill="#6A7680">any basic phone</text>
  <text x="95" y="190" text-anchor="middle" font-size="12" fill="#6A7680">2G voice · keypad · speech</text>
  <text x="95" y="208" text-anchor="middle" font-size="12" fill="#6A7680">EN · HI · BN · OR · TA</text>
  <text x="95" y="232" text-anchor="middle" font-size="11" fill="#9A5B00">missed call → status</text>
  <rect x="215" y="135" width="140" height="100" rx="14" fill="#fff" stroke="#E7E0D5"/>
  <text x="285" y="168" text-anchor="middle" font-weight="700" font-size="13">Telephony</text>
  <text x="285" y="188" text-anchor="middle" font-size="11" fill="#6A7680">ExoML / TwiML IVR</text>
  <text x="285" y="204" text-anchor="middle" font-size="11" fill="#6A7680">DTMF + speech</text>
  <path d="M180 185 H212" stroke="#6A7680" stroke-width="2" marker-end="url(#ar)"/><path d="M215 200 H183" stroke="#6A7680" stroke-width="2" marker-end="url(#ar)"/>
  <rect x="390" y="20" width="360" height="330" rx="18" fill="#E3F1F2" stroke="#0F5E6E"/>
  <text x="570" y="48" text-anchor="middle" font-weight="800" font-size="15" fill="#0F5E6E">Mamta Mann engine (shared JS)</text>
  ${[['Call state machine · 5 languages · resume', 66], ['Speech: IndicConformer ASR · IndicF5 TTS (self-hosted)', 108], ['Voice measures: on-device DSP, numbers only', 150], ['Safety rules first → calibrated model orders work', 192], ['Escalation agent: owners, deadlines, SLA watchdog', 234], ['Consent ledger (DPDP) · pseudonyms · erasure', 276], ['SHA-256 hash-chained audit log', 318]].map(([t, y]) => `<rect x="410" y="${y}" width="320" height="32" rx="9" fill="#fff" stroke="#BFDCDF"/><text x="570" y="${y + 21}" text-anchor="middle" font-size="12.5">${t}</text>`).join('')}
  <path d="M355 185 H387" stroke="#6A7680" stroke-width="2" marker-end="url(#ar)"/>
  ${[['ASHA app', 'offline queue · 1-SMS alerts · assisted mode', 30], ['Tele-MANAS 14416', 'warm transfer · call-back in 10 min', 110], ['PHC Medical Officer', 'queue · approvals · notes', 190], ['District dashboard', 'coverage · SLA · fairness · cost', 270]].map(([t, s, y]) => `<rect x="800" y="${y}" width="290" height="62" rx="14" fill="#fff" stroke="#E7E0D5"/><text x="820" y="${y + 26}" font-weight="700" font-size="13">${t}</text><text x="820" y="${y + 45}" font-size="11.5" fill="#6A7680">${s}</text><path d="M750 ${y + 31} H797" stroke="#6A7680" stroke-width="2" marker-end="url(#ar)"/>`).join('')}
  <rect x="390" y="372" width="700" height="48" rx="12" fill="#fff" stroke="#E7E0D5" stroke-dasharray="5 4"/>
  <text x="740" y="401" text-anchor="middle" font-size="12.5"><tspan font-weight="700">Interoperability: </tspan>JANANI / RCH (delivery date, ABHA) · U-WIN (vaccine days → call timing) · FHIR R4 + LOINC · DLT SMS</text>
  <path d="M570 350 V369" stroke="#6A7680" stroke-width="2" marker-end="url(#ar)"/>
</svg>`;
