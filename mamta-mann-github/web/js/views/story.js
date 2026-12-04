import { esc } from '../ui.js';
import { ring } from '../speech.js';

const LINES = [
  'The ASHA worker visits. She weighs the baby and checks the vaccine card.',
  'Relatives call. They only ask about the baby.',
  'Rina has not slept well for weeks. She cries when no one is around.',
  'She has a basic phone that she <b>shares with her husband</b>. No internet. She speaks <b>Odia</b>.',
  '<b>Mental-health apps need a smartphone, English and privacy. Rina has none of these.</b>',
];

export async function render(root, { nav }) {
  root.innerHTML = `
  <section class="story">
    <div>
      <div class="when">3:12 am · Talchua village, Kendrapara, Odisha</div>
      <h2>Rina's baby girl is 19 days old. <em>No one has asked Rina how <u>she</u> is feeling.</em></h2>
      <div class="lines">${LINES.map((l) => `<p>${l}</p>`).join('')}</div>
      <div class="stats">
        <div class="stat"><b>1 in 5</b><span>new mothers in India have depression after giving birth (about 22%)</span><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC10927066" target="_blank" rel="noopener">Panolan &amp; Thomas, 2024 · PMC10927066</a></div>
        <div class="stat"><b>79%</b><span>of people in India who have depression get no treatment</span><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6609075/" target="_blank" rel="noopener">National Mental Health Survey · PMC6609075</a></div>
        <div class="stat"><b>0.75</b><span>psychiatrists for every 1 lakh people. WHO advises at least 3.</span><a href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=2188003" target="_blank" rel="noopener">PIB backgrounder, 2025</a></div>
      </div>
      <div class="cta">
        <button class="btn warm" id="go">Take the call as Rina</button>
        <button class="btn ghost" id="auto">Watch a call play by itself</button>
        <button class="btn ghost" id="lab">See what happens when things go wrong</button>
      </div>
      <div class="how">
        <div><i>01</i><b>A phone call, not an app</b>Works on any basic phone. She picks her language: English, हिन्दी, বাংলা, ଓଡ଼ିଆ or தமிழ்.</div>
        <div><i>02</i><b>10 simple questions</b>About 4 minutes, based on the standard check for new mothers (EPDS). She answers by pressing keys or by speaking, and can stop at any time.</div>
        <div><i>03</i><b>Safety rules decide, not AI</b>Fixed rules decide how serious it is. The AI only helps choose whom to call first. A change in her voice can only ask a person to check on her.</div>
        <div><i>04</i><b>Real people help, on time</b>Her ASHA worker, the Tele-MANAS helpline (14416) and the PHC doctor each get a task and a deadline. If no one acts in time, a senior is alerted automatically.</div>
      </div>
    </div>
    <div class="story-phone">
      <div class="fphone">
        <div class="spk"></div>
        <div class="screen ring" id="scr">
          <div class="bar"><span>▂▄▆ Jio</span><span>03:12</span><span>▮▮▮▯</span></div>
          <div class="caller">Mamta Mann calling</div>
          <div class="sub2">PHC Rajnagar · mother-care call</div>
          <div class="say">ନମସ୍କାର। ମୁଁ ମମତା ମନ, ଆପଣଙ୍କ ସ୍ୱାସ୍ଥ୍ୟ କେନ୍ଦ୍ରର ମା-ଯତ୍ନ କଲ୍…</div>
          <div class="keys-hint"><span>Answer</span><span>Reject</span></div>
        </div>
        <div class="calls"><button class="accept" id="acc">✆</button><button class="end">✕</button></div>
        <div class="pad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => `<button>${esc(k)}</button>`).join('')}</div>
        <div class="brandline">BASIC PHONE · NO INTERNET</div>
      </div>
    </div>
  </section>`;
  const ps = [...root.querySelectorAll('.lines p')];
  const timers = ps.map((p, i) => setTimeout(() => p.classList.add('in'), 500 + i * 900));
  root.querySelector('#go').onclick = () => nav('call/rina');
  root.querySelector('#acc').onclick = () => nav('call/rina');
  root.querySelector('#auto').onclick = () => nav('call/rina/auto');
  root.querySelector('#lab').onclick = () => nav('lab');
  return () => { timers.forEach(clearTimeout); ring(false); };
}
