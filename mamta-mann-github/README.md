# Mamta Mann · ममता मन

**A check-in call for every new mother: any phone, her language, a human always in the loop.**

| Live demo | Demo video (2:24) |
|---|---|
| [soumyadeeeepp.github.io/mamta-mann](https://soumyadeeeepp.github.io/mamta-mann/) | [docs/demo_video.mp4](docs/demo_video.mp4) |

![Story](docs/screenshots/01_story.png)

## The problem

About **1 in 5** new mothers in India have depression after giving birth (about 22% [S1]). **79%** of people with depression get no treatment [S2], and there are only **0.75 psychiatrists for every 1 lakh** people [S3]. Home visits and calls are about the baby's weight and vaccines. Screening depends on a busy ASHA remembering a short questionnaire [S4], and specialist help can be 150 km away [S5]. Only 56% of women own a phone [S7], so many share one with their husband. Mental-health apps need a smartphone, English and privacy. Many mothers have none of these.

**Last user:** Rina, 22, Talchua village (Kendrapara, Odisha), day 19 after her first baby. She has a basic phone shared with her husband, no internet, and speaks Odia. *(Persona; all data in this repo is synthetic.)*

## What Mamta Mann does

1. **The call comes to her.** Outbound IVR calls on days 14, 42, 70, 98 and 180 after birth; three of them fall on the baby's U-WIN vaccine days (6, 10, 14 weeks). The delivery date comes from JANANI/RCH.
2. **Is it really her?** "If you are Rina, press 1", then a private 2-digit code. Anyone else hears only a vaccination reminder.
3. **10 gentle questions** in English, Hindi, Bengali, Odia or Tamil (her choice), by keypad or voice. They are EPDS-aligned and take about 4 minutes.
4. **Rules first, AI second.** Fixed safety rules set the tier (Coping / Watch / Needs care / Safety now) and say why. A calibrated model only orders follow-up. Voice measures (pitch, loudness, pausing, rate, compared with *her own* earlier calls) can only add a human review.
5. **A person, with a deadline.** The ASHA visits, a Tele-MANAS 14416 counsellor calls, and the PHC doctor reviews. A watchdog escalates every missed deadline: ASHA → ANM → MO → Block MO.
6. **She hears what happens next.** She gets a neutral SMS, and a free missed call reads her status aloud.

On the phone, **0** reaches a person, **9** ends the call safely, **8** changes the language and **7** stops all calls. **Assisted mode:** the ASHA runs the same 10 questions on her app at home, offline.

## Try it in 30 seconds

| Way | How |
|---|---|
| **No install** | Open `dist/index.html` in Chrome or Edge. The whole app, engine included, runs in the tab. |
| **GitHub Pages** | Settings → Pages → *Deploy from branch* `main` / root. The root `index.html` forwards to `dist/`. |
| **Full server** (multi-device, live updates, IVR webhook) | `node server/server.js` → http://localhost:8080 (Node 18+, **zero dependencies**, no `npm install`) |

Then:
- **Take the call**: answer as Rina (her private code is **27**), or press **Autopilot**.
- **ASHA app**: go offline, acknowledge a visit, then sync.
- **Clinician console**: open a case. The view is logged; closing it needs a Medical Officer.
- **Failure lab**: run all 9 drills, plus a peak-day load test.

> **Sound in your language.** Prompts are spoken with the browser's own voices, so what you hear depends on the browser:
>
> | Browser | English | Hindi | Bengali, Tamil, Odia |
> |---|---|---|---|
> | **Microsoft Edge** (online) | natural voice | natural voice (Swara/Madhur) | natural Microsoft voices where Edge offers them; otherwise read by the Hindi voice |
> | Google Chrome (desktop) | yes | Google Hindi | the same words re-written in Devanagari and read by the Hindi voice (approximate, labelled on screen) |
> | In-app browsers / bare Windows | yes | English version | English version, with the native text on the phone screen |
>
> The call always uses a **woman's voice** when the browser has one (for example Swara, Tanishaa, Pallavi and Subhasini in Edge, Google Hindi in Chrome, Zira on bare Windows), so it sounds like a caring health worker.
>
> **Use Microsoft Edge for the demo.** On a real phone line every language is spoken by open Indic TTS (AI4Bharat IndicF5) on the server.

### Real phone line (IVR webhook)

`POST /ivr/voice` returns ExoML/TwiML (`<Gather>`, `<Say>`, `<Dial>14416</Dial>`). You can try it without a phone:

```bash
curl -s -X POST localhost:8080/ivr/voice -d 'CallSid=t1&mother=M1001'      # language menu
curl -s -X POST localhost:8080/ivr/voice -d 'CallSid=t1&Digits=4'           # Odia
curl -s -X POST localhost:8080/ivr/voice -d 'CallSid=t1&Digits=1'           # "it is me"
curl -s -X POST localhost:8080/ivr/voice -d 'CallSid=t1&Digits=27'          # private code
```

## Checks

```bash
npm test                                   # 28 tests: rules, call flow, privacy exits, resume, audit tamper, FHIR, all 9 drills
python3 scripts/screenshot_check.py http://localhost:8080   # every screen in Chromium, fails on any console error
python3 scripts/audio_check.py file://$PWD/dist/index.html  # simulates an English-only laptop; every prompt must be spoken
npm run train                              # retrain the synthetic risk model → engine/model.js + docs/model_eval.png
npm run build                              # rebuild dist/index.html (needs esbuild: `npx esbuild`)
```

## Architecture

![Architecture](docs/screenshots/arch.png)

```
engine/      shared JavaScript engine (runs in the browser AND in Node)
  callflow.js  call state machine (5 languages, privacy exits, resume, crisis branch)
  i18n.js      voice script in EN/HI/BN/OR/TA + crisis-word lexicon
  risk.js      fixed safety rules + model scoring, with reasons
  model.js     logistic-regression coefficients (generated, synthetic)
  voice.js     on-device voice measures (pitch, loudness, pausing, rate) vs personal baseline
  escalation.js  owners, deadlines, SLA watchdog, approval rules
  consent.js   purpose-wise consent ledger, withdrawal, erasure
  audit.js     SHA-256 hash-chained audit log (sha256.js: same hash in browser and Node)
  planner.js   ASHA day planner (urgency × deadline × risk, walking time)
  fhir.js      FHIR R4 export (LOINC 71354-5) · exoml.js: IVR XML
  backend.js   the service (cases, SMS, offline sync, data rights, dashboards)
  drills.js    9 failure drills · sim.js: synthetic cohort · cost.js: cost model
server/      zero-dependency Node server: static files, JSON-RPC, SSE, IVR webhook
web/         the app (story, call studio, ASHA app, clinician, district, failure lab, privacy, audit)
dist/        single-file build (no server needed)
scripts/     model training, build, screenshot/audio checks, demo video
docs/        model card, sources, screenshots, demo video
```

## Design principles

| Principle | Where it applies | Why it fails without it |
|---|---|---|
| **Privacy & consent** | Identity check + private code before any question; cover message; 9 = safe exit, 7 = withdraw; consent per purpose; every record view is logged and shown to her | On a shared phone, a relative learning she screened positive can put her at risk |
| **Inclusive access** | Voice call in 5 languages, keypad or speech, no reading needed; 0 reaches a person; ASHA assisted mode | The most at-risk mothers are exactly the ones apps leave out |
| **Low bandwidth & offline** | 2G voice; resume at the same question after a drop; ASHA offline queue with idempotent sync; alerts fit in one SMS | A dropped call loses a disclosure; an offline ASHA misses a crisis |
| **Interoperability** | JANANI/RCH (delivery date, ABHA), U-WIN (call timing), Tele-MANAS warm transfer, FHIR R4 export | She re-registers and carries papers; nobody downstream sees the result |
| **Auditability & human oversight** | Reasons for every tier; human owners + SLAs; MO approval to close RED/CRISIS, refer, or contact family; hash-chained audit; her status view | A silent AI decision about suicide risk is unsafe and untrustworthy |
| **Scale & operations** | 1,935 complete calls/s on one laptop core; ₹6.06 per check-in; ₹7.6 lakh/year per district; pilot → district → state | A pilot that cannot afford its second district never scales |

## Failure drills (run live in the app, and in `npm test`)

1. **Self-harm answer while the Tele-MANAS line is busy.** She is never hung up on: helplines are read out (14416 / 181 / 112), a counsellor calls back within 10 min, and the ASHA and doctor are alerted. If nobody acknowledges in 15 min, the case escalates automatically.
2. **Her husband answers the shared phone.** Identity + private code. He hears a cover message only. Nothing is stored. After 2 such calls the ASHA agrees a safe time with her in private.
3. **Call drops, no answer, or no phone.** Each answer is saved as it is given, and the call resumes at the same question next day. After 3 misses she gets a neutral SMS with a free missed-call number, and the ASHA does an assisted check-in.

Also drilled: ASHA offline, nobody acknowledges a RED case, unsure speech recognition, under-reporting with a flat voice, consent withdrawal.

## Model card (short)

Full details: [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).

- **Task:** probability that the next screen (2 weeks later) is ≥ 13. It is used **only to order follow-up**.
- **Data:** synthetic (24,000 generated mothers). The assumptions are written in `scripts/train_risk_model.py`.
- **Results on a synthetic hold-out:** AUC 0.877 (score alone: 0.842), Brier 0.099. AUC by language is 0.873–0.884.
- **Voice attention rule:** recovers 12% of high-risk mothers the questionnaire misses, for 1.8 extra reviews per 100 low-risk mothers (synthetic). Proving this on consented pilot data is the first research question.
- **Never:** the model never decides safety, never lowers a tier, and never contacts anyone by itself.

## Important

- **Not a medical device.** Mamta Mann is a screening and routing aid. Every alert is handled by a trained person.
- The 10 questions are conversational adaptations of the EPDS domains (Cox, Holden & Sagovsky, *Br J Psychiatry* 1987;150:782-786). Production must use the licensed, validated EPDS translations. The Hindi, Bengali, Odia and Tamil wording here is a draft pending native-speaker and clinical review.
- **All data is synthetic.** No real person's data and no API keys are anywhere in this repo.

## Sources

See [`docs/SOURCES.md`](docs/SOURCES.md).

## License

MIT
