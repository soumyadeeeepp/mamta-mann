// The call studio: be the mother on a basic phone, and watch every decision the system makes behind the call.
import { esc, chip, fmtDateTime, rel, pitchSpark, ROLE_LABEL, toast } from '../ui.js';
import { speak, stopSpeaking, dtmf, ring, beep, ttsAvailable, sttAvailable, listen, wait, voiceReport, voiceFor, voiceLabel } from '../speech.js';
import { QUESTIONS, LANGS } from '../../../engine/i18n.js';
import { assess, TIER_META } from '../../../engine/risk.js';
import { PERSONAS } from '../../../engine/sim.js';
import { simulatedFeatures, compareVoice, baselineFrom, PRIORS } from '../../../engine/voice.js';

const FLOW = [['lang_menu', 'Language'], ['identity', 'Is it her?'], ['pin', 'Private code'], ['cantalk', 'Good time?'], ['privacy', 'Privacy'], ['voice_consent', 'Voice consent'], ['question', 'Q1–Q10'], ['open', 'Anything else?'], ['end', 'Outcome']];
const KEYS = [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', '']];

export async function render(root, { api, params, nav }) {
  const snap = await api.call('snapshot');
  const mothers = Object.values(snap.mothers).filter((m) => m.status === 'active');
  const rina = mothers.find((m) => m.firstName === 'Rina') || mothers[0];
  const st = {
    motherId: rina.id, persona: params[0] && PERSONAS[params[0]] ? params[0] : 'rina', auto: params[1] === 'auto',
    askLang: true, tts: true, telemanas: snap.telemanasAvailable, mic: false, simVoice: true, mood: 0.8,
    speed: Number(new URLSearchParams(location.search).get('speed')) || 1.25, callId: null, out: null, live: false, buf: '', answers: Array(10).fill(null), lastVoice: null, feed: [], busy: false, ended: false,
  };
  const M = () => snap.mothers[st.motherId];
  const optM = (m) => `<option value="${m.id}" ${m.id === st.motherId ? 'selected' : ''}>${esc(m.firstName)} ${esc(m.lastName)} · ${esc(m.village)} · ${LANGS[m.lang].native}${m.firstName === 'Rina' ? ' ★' : ''}</option>`;

  root.innerHTML = `
  <div class="studio">
    <div class="card persona">
      <h3>Who we are calling</h3>
      <select id="mom">${mothers.map(optM).join('')}</select>
      <div id="momcard" class="small muted"></div>
      <label style="margin-top:8px">How to play</label>
      <div class="row"><button class="btn ${st.auto ? '' : 'primary'}" id="manual">I am the mother</button><button class="btn ${st.auto ? 'primary' : ''}" id="autob">Autopilot</button></div>
      <select id="persona">${Object.entries(PERSONAS).map(([k, p]) => `<option value="${k}" ${k === st.persona ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
      <div class="toggle">Ask language first<button class="switch on" data-t="askLang"></button></div>
      <div class="toggle">Speak prompts aloud<button class="switch on" data-t="tts"></button></div>
      <div class="toggle">Tele-MANAS line available<button class="switch ${st.telemanas ? 'on' : ''}" data-t="telemanas"></button></div>
      <div class="toggle">Use my microphone (voice + speech)<button class="switch" data-t="mic"></button></div>
      <div class="toggle">Simulated voice when no mic<button class="switch on" data-t="simVoice"></button></div>
      <label>Prompt speed</label><select id="speed">${[1, 1.25, 1.5, 2, 4].map((v) => `<option value="${v}" ${v === st.speed ? 'selected' : ''}>${v}×</option>`).join('')}</select>
      <label>Simulated voice: lively ↔ flat <span id="moodv" class="muted"></span></label>
      <input type="range" id="mood" min="0" max="1" step="0.05" value="${st.mood}">
      <button class="btn warm" id="place" style="margin-top:10px;justify-content:center">Place the call</button>
      <button class="btn" id="drop" disabled style="justify-content:center">Drop the call (network loss)</button>
      <button class="btn" id="silent" disabled style="justify-content:center">Stay silent (no input)</button>
      <p class="tiny muted">This phone sends exactly what a real phone line sends: key presses (DTMF) and speech. The same engine answers real calls through the IVR webhook (<span class="kbd">/ivr/voice</span>).</p>
    </div>
    <div>
      <div class="fphone" id="phone">
        <div class="spk"></div>
        <div class="screen" id="scr"><div class="bar"><span>▂▄▆ 2G</span><span id="pclock">--:--</span><span>▮▮▮▯</span></div>
          <div class="caller" id="pcaller">Idle</div><div class="sub2" id="psub">Basic phone · shared · no internet</div>
          <div class="say" id="psay"></div><div class="aud" id="paud"></div><div class="turn" id="pturn"></div><div class="keys-hint"><span id="phint"></span><span id="pprog"></span></div></div>
        <div class="calls"><button class="accept" id="acc">✆</button><button class="end" id="hang">✕</button></div>
        <div class="pad">${KEYS.map(([k, s]) => `<button data-k="${k}">${k}<small>${s}</small></button>`).join('')}</div>
        <div class="brandline">MAMTA MANN · ANY PHONE</div>
      </div>
      <div class="card" style="margin-top:14px;padding:12px" id="speechbox">
        <div class="small" id="audioNote"></div>
        <div class="row" style="margin-top:8px"><button class="btn" id="soundcheck">Sound check</button><span class="tiny muted" id="voiceList"></span></div>
        <div class="row" style="margin-top:8px"><button class="btn" id="talk" disabled>Speak an answer</button><span class="tiny muted" id="sttNote"></span></div>
        <div class="row" style="margin-top:8px"><input type="text" id="typed" placeholder="Assisted mode: type what she says…" disabled><button class="btn" id="sendTyped" disabled>Send</button></div>
      </div>
    </div>
    <div class="grid" style="gap:14px">
      <div class="card"><h3>Behind the call <span class="sub">what the system is doing, live</span></h3>
        <div class="flow" id="flow">${FLOW.map(([k, l]) => `<span data-f="${k}">${l}</span>`).join('')}</div>
        <div style="margin-top:14px" class="answers" id="ans">${QUESTIONS.map((q, i) => `<div title="${esc(q.domain)}">Q${i + 1}<b>–</b></div>`).join('')}</div>
        <div class="row small muted" style="margin-top:4px;justify-content:space-between"><span>Each cell: one question (0 = fine … 3 = most of the time)</span><span>Q10 = safety question</span></div>
        <div style="margin-top:14px" class="row"><b style="font-size:22px" id="score">0</b><span class="muted">/ 30 so far</span><span id="tier"></span><span class="sp"></span><span class="small muted" id="prob"></span></div>
        <div class="gauge" style="margin-top:8px"><i id="needle" style="left:0%"></i></div>
        <div class="gauge-l"><span>0 coping</span><span>10 watch</span><span>13 needs care</span><span>30</span></div>
        <ul id="reasons" class="small" style="margin:10px 0 0;padding-left:18px"></ul>
      </div>
      <div class="card"><h3>Voice measurements <span class="sub" id="vsrc">numbers only · no recording kept</span></h3>
        <div id="vspark">${pitchSpark([])}</div>
        <div class="voicebox" id="vbox"></div>
        <div class="tiny muted" style="margin-top:6px">Experimental signal: compared with <b>her own</b> earlier calls. It can only add a human review. It never diagnoses and never lowers a tier.</div>
      </div>
      <div class="card"><h3>Conversation &amp; engine events</h3><div class="feed" id="feed"><div class="small muted">Place the call to begin.</div></div></div>
      <div id="result"></div>
    </div>
  </div>`;

  const $ = (s) => root.querySelector(s);
  const keyBtns = [...root.querySelectorAll('[data-k]')];
  let alive = true;

  function momCard() {
    const m = M();
    const last = m.history.at(-1);
    $('#momcard').innerHTML = `${m.age} y · ${m.baby.sex === 'F' ? 'daughter' : 'son'}, day ${Math.round((snap.clock - m.deliveryAt) / 86400000)} after birth · ${m.phoneType} phone${m.sharedPhone ? ' (shared)' : ''}<br>Last check-in: ${last ? `${last.epds}/30 ${chip(last.tier)}` : 'none'} · Private code <span class="kbd">${esc(m.pin)}</span> <span class="tiny">(shown for the demo)</span><br>ASHA: ${esc(snap.ashas[m.ashaId].name)} · Voice consent: ${m.consent.purposes.voice_features.granted ? 'yes' : 'no'}`;
    const native = Object.keys(LANGS).filter((l) => ttsAvailable(l));
    const viaHindi = ttsAvailable('hi') ? ['or', 'bn', 'ta'].filter((l) => !ttsAvailable(l)) : [];
    const english = Object.keys(LANGS).filter((l) => !native.includes(l) && !viaHindi.includes(l));
    const nm = (ls) => ls.map((l) => LANGS[l].name).join(', ');
    $('#audioNote').innerHTML = `<b>Sound in this browser:</b> ${native.length ? `spoken in its own language: <b>${nm(native)}</b>` : 'no voices'}${viaHindi.length ? `; read by a Hindi voice: <b>${nm(viaHindi)}</b>` : ''}${english.length ? `; <span style="color:#B83431">no voice, so you hear the English version: <b>${nm(english)}</b></span>` : ''}.`
      + (english.length ? '<br><b>To hear every language spoken, open the demo file in Google Chrome or Microsoft Edge</b> (this browser only has English voices). On the real phone line the server speaks every language with open Indic TTS (AI4Bharat IndicF5).' : '');
    const vr = voiceReport();
    $('#voiceList').innerHTML = 'Voices here: ' + Object.entries(vr).map(([l, v]) => `${LANGS[l].name}: ${v ? esc(voiceLabel(voiceFor(l))) : viaHindi.includes(l) ? 'Hindi voice (approx.)' : '✗ none'}`).join(' · ');
    $('#sttNote').textContent = sttAvailable() ? 'Uses the browser speech recogniser' : 'Speech recognition unavailable in this browser: use keypad or assisted typing';
  }
  momCard();
  const onVoices = () => momCard();
  try { speechSynthesis.addEventListener('voiceschanged', onVoices); } catch { /* no speech engine */ }
  setTimeout(() => alive && momCard(), 700);
  $('#moodv').textContent = moodLabel(st.mood);

  function moodLabel(v) { return v < 0.3 ? '(lively)' : v < 0.6 ? '(somewhat flat)' : '(flat, slow)'; }
  function log(html, cls = '') { st.feed.push(`<div class="${cls}">${html}</div>`); $('#feed').innerHTML = st.feed.slice(-60).join(''); $('#feed').scrollTop = 1e6; }
  function setFlow(node) {
    const idx = FLOW.findIndex(([k]) => k === (node === 'confirm' ? 'question' : node === 'crisis_busy' ? 'end' : node));
    root.querySelectorAll('[data-f]').forEach((s, i) => { s.classList.toggle('on', i === idx); s.classList.toggle('done', i < idx); });
  }
  function hint(keys) { keyBtns.forEach((b) => b.classList.toggle('hint', !!keys && keys.includes(b.dataset.k))); }

  function liveAssess() {
    const m = M();
    const voice = st.lastVoice && m.consent.purposes.voice_features.granted ? compareVoice(st.lastVoice, baselineFrom(m.voiceHistory)) : null;
    const a = assess({ answers: st.answers, prevTotal: st.prevTotal !== undefined ? st.prevTotal : (m.history.at(-1)?.epds ?? null), voice, ctx: m.ctx, daysPostpartum: Math.round((snap.clock - m.deliveryAt) / 86400000) });
    $('#score').textContent = a.epds;
    $('#needle').style.left = `${(a.epds / 30) * 100}%`;
    $('#tier').innerHTML = st.answers.some((x) => x != null) ? chip(a.tier) : '';
    $('#prob').textContent = st.answers.some((x) => x != null) ? `model: ${(a.p * 100).toFixed(0)}% risk next screen ≥13` : '';
    $('#reasons').innerHTML = st.answers.some((x) => x != null) ? a.reasons.map((r) => `<li>${esc(r)}</li>`).join('') : '';
    QUESTIONS.forEach((q, i) => {
      const d = $('#ans').children[i];
      const v = st.answers[i];
      d.className = (v == null ? '' : 's' + v) + (st.out?.node === 'question' && st.out?.progress?.q === i ? ' cur' : '');
      d.querySelector('b').textContent = v == null ? '–' : v;
    });
    if (voice && !voice.abstain) {
      const z = voice.z;
      $('#vbox').innerHTML = [['f0_sd_st', 'Pitch variation', 'st'], ['energy_sd_db', 'Loudness variation', 'dB'], ['pause_ratio', 'Pausing', ''], ['rate_syl_s', 'Speech rate', '/s']].map(([k, l, u]) => `<div>${l}<b>${Number(st.lastVoice[k]).toFixed(k === 'pause_ratio' ? 2 : 1)} ${u}</b>z ${z[k] > 0 ? '+' : ''}${z[k]} ${z[k] >= 1 ? '⚠' : ''}</div>`).join('');
      $('#vsrc').innerHTML = `${st.lastVoice.simulated ? 'SIMULATED voice' : 'from your microphone'} · composite z = <b>${voice.composite}</b> vs ${voice.baseline} baseline ${voice.flag ? '· <span class="pill warn">attention</span>' : ''}`;
    }
    return a;
  }

  async function show(out) {
    st.out = out;
    setFlow(out.node);
    $('#pprog').textContent = out.node === 'question' ? `Q${out.progress.q + 1}/10` : '';
    $('#phint').textContent = out.expect ? '' : 'Call ended';
    hint(null);
    const lab = out.expect?.labels || {};
    $('#pturn').classList.remove('go');
    $('#pturn').innerHTML = out.expect ? Object.entries(lab).map(([k, v]) => k ? `<div><b>${esc(k)}</b>${esc(v)}</div>` : `<div>${esc(v)}</div>`).join('') : '';
    for (const s of out.say) log(`<b>Mamta Mann</b> <span class="tiny muted">[${LANGS[s.lang]?.native}]</span> ${esc(s.text)}`, 'mm');
    st.speaking = true;
    await speak(out.say, { enabled: st.tts, rate: st.speed, onLine: (ln, mode, voice) => {
      $('#psay').textContent = ln.text;
      $('#paud').textContent = !st.tts ? 'sound off' : mode === 'hindi-voice' ? `audio: ${LANGS[ln.lang]?.name} read by Hindi voice ${voiceLabel(voice)} (approx.)` : mode === 'english' ? `audio: English, ${voiceLabel(voice)} · no ${LANGS[ln.lang]?.name} voice in this browser` : mode === 'silent' ? 'no voice in this browser: read the text' : `audio: ${LANGS[ln.lang]?.name} · ${voiceLabel(voice)}`;
    } });
    st.speaking = false;
    if (!alive) return;
    if (out.expect) {
      hint(out.expect.keys);
      $('#pturn').classList.add('go');
      $('#pturn').insertAdjacentHTML('afterbegin', `<div class="yt">YOUR TURN: ${out.expect.digits === 2 ? 'type 2 digits' : out.expect.freeText ? 'speak, type or press #' : 'press a key'}</div>`);
      const sp = !!out.expect.speech;
      $('#talk').disabled = !sp || !st.mic && !sttAvailable();
      $('#typed').disabled = !sp; $('#sendTyped').disabled = !sp;
      if (out.expect.freeText) beep();
    }
    liveAssess();
    if (out.done) await finished(out);
  }

  async function send(input) {
    if (!st.callId || st.busy || st.ended) return;
    st.busy = true;
    stopSpeaking();
    if (input.type !== 'hangup' && input.type !== 'timeout' && input.type !== 'speech') log(`<b>${esc(M().firstName)}</b> pressed <span class="kbd">${esc(input.value)}</span>`, 'mo');
    if (input.type === 'speech') log(`<b>${esc(M().firstName)}</b> said: “${esc(input.text)}”`, 'mo');
    if (input.type === 'hangup') log('— line dropped —', 'ev');
    if (input.type === 'timeout') log('— no input —', 'ev');
    // voice: real (mic) or simulated, attached to answers only when she consented
    if (!input.voice && st.simVoice && !st.mic && st.out?.node === 'question') { input.voice = simulatedFeatures(st.mood, Math.floor(Math.random() * 1e6)); }
    if (input.voice) { st.lastVoice = input.voice; $('#vspark').innerHTML = pitchSpark(input.voice.pitch_track || []); }
    try {
      const out = await api.call('callInput', st.callId, input);
      if (out.answers) st.answers = out.answers;
      st.busy = false;
      await show(out);
      if (st.auto && !out.done) autopilotStep();
    } catch (e) { st.busy = false; log('Error: ' + esc(e.message), 'ev'); }
  }

  async function press(k) {
    if (!st.callId || st.ended) return;
    const b = keyBtns.find((x) => x.dataset.k === k);
    b?.classList.add('hit'); setTimeout(() => b?.classList.remove('hit'), 160);
    dtmf(k);
    const e = st.out?.expect;
    if (!e) return;
    if (e.digits === 2) {
      st.buf += k;
      $('#psay').textContent = 'Code: ' + '•'.repeat(st.buf.length);
      if (st.buf.length >= 2) { const v = st.buf; st.buf = ''; await send({ type: 'digits', value: v }); }
      return;
    }
    await send({ type: 'digit', value: k });
  }

  async function finished(out) {
    st.ended = true;
    ring(false);
    $('#pcaller').textContent = 'Call ended';
    $('#psub').textContent = out.outcome;
    ['#drop', '#silent', '#talk', '#typed', '#sendTyped'].forEach((s) => { $(s).disabled = true; });
    $('#place').disabled = false; $('#place').textContent = 'Call again';
    const r = out.result || {};
    const a = r.assessment;
    const cases = await api.call('listCases', {});
    const c = cases.find((x) => x.motherId === st.motherId);
    const sms = (await api.call('smsLog', 30)).filter((x) => x.motherId === st.motherId || (c && x.caseId === c.id)).slice(0, 4);
    const tier = a?.tier || (out.outcome === 'warm_transfer' || out.outcome === 'crisis_callback' ? 'CRISIS' : 'GREEN');
    const now = (await api.call('overview')).clock;
    const outcomeText = { completed: 'Screen completed', warm_transfer: 'Warm transfer to Tele-MANAS 14416', crisis_callback: 'Counsellor call-back in 10 min (line busy)', dropped: 'Call dropped: answers saved, resume in 24 h', wrong_person: 'Someone else answered: neutral cover message only', unverified: 'Code did not match: ended privately', safe_exit: 'She pressed 9: ended politely, nothing disclosed', later: 'Rescheduled to her preferred time', operator: 'Handed to a person (ANM call-back within 1 h)', withdrawn: 'Consent withdrawn: calls stopped, erasure in 7 days', abandoned: 'No response: retry + ASHA follow-up', no_answer: 'No answer: retry ladder' }[out.outcome] || out.outcome;
    $('#result').innerHTML = `<div class="result ${tier}"><div class="small" style="opacity:.85">${esc(outcomeText)}</div>
      <h4>${a ? `${TIER_META[a.tier].label} · ${a.epds}/30` : 'No screen recorded'}</h4>
      ${a ? `<ul>${a.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="small">${esc(r.note || '')}</p>`}
      ${c ? `<div class="small" style="opacity:.92"><b>Work created, with deadlines:</b><br>${c.tasks.filter((t) => t.status !== 'done').slice(-5).map((t) => `• ${ROLE_LABEL[t.escalatedTo || t.role]}: ${esc(t.title)} — due ${rel(t.dueAt, now)}`).join('<br>')}</div>` : ''}
      ${sms.length ? `<div class="small" style="opacity:.92;margin-top:8px"><b>SMS sent:</b><br>${sms.map((x) => `• to ${esc(x.to)}: <span class="mono" style="font-size:11px">${esc(x.text)}</span>`).join('<br>')}</div>` : ''}
      <div class="row" style="margin-top:12px"><button class="btn" data-go="asha">Open ${esc(snap.ashas[M().ashaId].name.split(' ')[0])}'s ASHA app →</button><button class="btn" data-go="clinic">Clinician console →</button><button class="btn" data-go="privacy">Her status &amp; data →</button></div></div>`;
    $('#result').querySelectorAll('[data-go]').forEach((b) => b.onclick = () => nav(b.dataset.go + '/' + st.motherId));
    log(`<b>call_end</b> outcome=${esc(out.outcome)}${a ? ` tier=${a.tier} score=${a.epds}` : ''}`, 'ev');
  }

  async function snapshotFresh() { const s2 = await api.call('snapshot'); Object.assign(snap, s2); }

  async function place() {
    stopSpeaking();
    Object.assign(st, { callId: null, out: null, buf: '', answers: Array(10).fill(null), lastVoice: null, feed: [], busy: false, ended: false });
    $('#result').innerHTML = ''; $('#feed').innerHTML = ''; $('#vbox').innerHTML = ''; $('#vspark').innerHTML = pitchSpark([]);
    liveAssess();
    await api.call('setTelemanas', st.telemanas);
    await snapshotFresh();
    const m = M();
    st.prevTotal = m.history.at(-1)?.epds ?? null;
    $('#scr').classList.add('ring');
    $('#pcaller').textContent = 'Mamta Mann calling';
    $('#psub').textContent = `${snap.facilities[m.facility].name} · incoming…`;
    $('#psay').textContent = st.auto ? 'Autopilot will answer…' : 'Press the green button to answer';
    $('#place').disabled = true;
    ring(true);
    log(`<b>dial</b> → ${esc(m.firstName)} (${m.phone}) · ${m.phoneType} phone`, 'ev');
    setFlow('');
    if (st.auto) { await wait(1800); if (alive && !st.callId) answer(); }
  }

  async function answer() {
    if (st.callId) return;
    ring(false);
    $('#scr').classList.remove('ring');
    $('#pcaller').textContent = 'Mamta Mann';
    ['#drop', '#silent'].forEach((s) => { $(s).disabled = false; });
    const out = await api.call('startCall', st.motherId, { askLanguage: st.askLang, telemanasAvailable: st.telemanas });
    if (out.blocked) { log('Call blocked: ' + esc(out.reason), 'ev'); toast(out.reason); $('#place').disabled = false; return; }
    st.callId = out.callId;
    log(`<b>call_started</b> id=${out.callId}`, 'ev');
    await show(out);
    if (st.auto) autopilotStep();
  }

  async function autopilotStep() {
    if (!alive || !st.auto || !st.out || st.out.done) return;
    await wait(700 / st.speed);
    const m = M(), o = st.out, P = PERSONAS[st.persona];
    if (o.node === 'lang_menu') return press(LANGS[m.lang].key);
    if (o.node === 'identity' || o.node === 'cantalk' || o.node === 'privacy' || o.node === 'voice_consent') return press('1');
    if (o.node === 'pin') { await press(m.pin[0]); await wait(250); return press(m.pin[1]); }
    if (o.node === 'question') { if (st.simVoice && !st.mic) st.mood = P.mood; return press(String(P.answers[o.progress.q] + 1)); }
    if (o.node === 'open') return P.text ? send({ type: 'speech', text: P.text }) : press('#');
    if (o.node === 'crisis_busy') return send({ type: 'timeout' });
  }

  // wiring
  $('#mom').onchange = (e) => { st.motherId = e.target.value; momCard(); };
  $('#persona').onchange = (e) => { st.persona = e.target.value; st.mood = PERSONAS[st.persona].mood; $('#mood').value = st.mood; $('#moodv').textContent = moodLabel(st.mood); };
  $('#manual').onclick = () => { st.auto = false; $('#manual').classList.add('primary'); $('#autob').classList.remove('primary'); };
  $('#autob').onclick = () => { st.auto = true; $('#autob').classList.add('primary'); $('#manual').classList.remove('primary'); if (st.callId && !st.ended) autopilotStep(); };
  root.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { const k = b.dataset.t; st[k] = !st[k]; b.classList.toggle('on', st[k]); if (k === 'telemanas') api.call('setTelemanas', st.telemanas); });
  $('#speed').onchange = (e) => { st.speed = Number(e.target.value); };
  $('#mood').oninput = (e) => { st.mood = Number(e.target.value); $('#moodv').textContent = moodLabel(st.mood); };
  $('#soundcheck').onclick = async () => {
    const vr = voiceReport();
    const lines = [{ lang: 'en', text: 'Sound check. This is Mamta Mann.' }];
    for (const [l, v] of Object.entries(vr)) if (v && l !== 'en') lines.push({ lang: l, text: { hi: 'नमस्ते, मैं ममता मन हूँ।', bn: 'নমস্কার, আমি মমতা মন।', or: 'ନମସ୍କାର, ମୁଁ ମମତା ମନ।', ta: 'வணக்கம், நான் மமதா மன்.' }[l] });
    await speak(lines, { enabled: true, rate: 1, onLine: (ln) => { $('#psay').textContent = ln.text; } });
  };
  $('#place').onclick = place;
  $('#acc').onclick = () => { if (!st.callId && $('#scr').classList.contains('ring')) answer(); };
  $('#hang').onclick = () => { if (st.callId && !st.ended) send({ type: 'hangup' }); else { ring(false); $('#scr').classList.remove('ring'); $('#place').disabled = false; } };
  $('#drop').onclick = () => send({ type: 'hangup' });
  $('#silent').onclick = () => send({ type: 'timeout' });
  keyBtns.forEach((b) => b.onclick = () => press(b.dataset.k));
  $('#talk').onclick = async () => {
    $('#talk').textContent = 'Listening… (5 s)';
    const r = await listen(st.out.lang, { seconds: 5, measure: st.mic });
    $('#talk').textContent = 'Speak an answer';
    if (r.error) log(esc(r.error), 'ev');
    if (!r.text && !r.voice) return;
    await send({ type: 'speech', text: r.text || '', confidence: r.confidence, voice: r.voice && r.voice.quality ? r.voice : undefined });
  };
  $('#sendTyped').onclick = () => { const v = $('#typed').value.trim(); if (!v) return; $('#typed').value = ''; send({ type: 'speech', text: v }); };
  const onKey = (e) => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return; if (/^[0-9*#]$/.test(e.key)) press(e.key); };
  document.addEventListener('keydown', onKey);
  const clockT = setInterval(() => { const d = new Date(Date.now() + 19800000); $('#pclock').textContent = d.toISOString().slice(11, 16); }, 1000);
  if (st.auto) setTimeout(() => alive && place(), 600);
  return () => { alive = false; stopSpeaking(); ring(false); clearInterval(clockT); document.removeEventListener('keydown', onKey); try { speechSynthesis.removeEventListener('voiceschanged', onVoices); } catch { /* ignore */ } };
}
