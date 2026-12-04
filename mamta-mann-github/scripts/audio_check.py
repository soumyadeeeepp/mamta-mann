"""Plays Rina's whole (Odia) call by clicking the keypad against a mocked speech engine and reports what was spoken.
usage: python3 scripts/audio_check.py <url> [en|chrome|edge]
  en     = bare Windows / in-app browsers: English voices only  -> English twin is spoken
  chrome = Chrome desktop: English + Google Hindi               -> Odia read by the Hindi voice
  edge   = Edge: Microsoft natural voices incl. Odia, plus a broken "undefined" entry -> native Odia"""
import sys, json
from playwright.sync_api import sync_playwright
url = sys.argv[1]
PROFILE = sys.argv[2] if len(sys.argv) > 2 else "en"
VOICES = {
  "en": [("Microsoft David - English (United States)", "en-US"), ("Microsoft Mark - English (United States)", "en-US"),
         ("Microsoft Zira - English (United States)", "en-US")],  # a bare Windows install
  "chrome": [("Microsoft David - English (United States)", "en-US"), ("Microsoft Zira - English (United States)", "en-US"),
             ("Google US English", "en-US"), ("Google UK English Male", "en-GB"), ("Google \u0939\u093f\u0928\u094d\u0926\u0940", "hi-IN")],
  "edge": [("Microsoft undefined Online (Natural) - undefined", "or-IN"), ("Microsoft Prabhat Online (Natural) - English (India)", "en-IN"),
           ("Microsoft Neerja Online (Natural) - English (India)", "en-IN"), ("Microsoft Madhur Online (Natural) - Hindi (India)", "hi-IN"),
           ("Microsoft Swara Online (Natural) - Hindi (India)", "hi-IN"), ("Microsoft Bashkar Online (Natural) - Bangla (India)", "bn-IN"),
           ("Microsoft Tanishaa Online (Natural) - Bengali (India)", "bn-IN"), ("Microsoft Valluvar Online (Natural) - Tamil (India)", "ta-IN"),
           ("Microsoft Pallavi Online (Natural) - Tamil (India)", "ta-IN"), ("Microsoft Sukant Online (Natural) - Odia (India)", "or-IN"),
           ("Microsoft Subhasini Online (Natural) - Odia (India)", "or-IN")],
}[PROFILE]
MOCK = "const __V = " + json.dumps([{"name": n, "lang": l, "default": False, "localService": False, "voiceURI": n} for n, l in VOICES]) + ";" + """
window.__spoken = [];
class FakeUtt { constructor(t){ this.text = t; } }
window.SpeechSynthesisUtterance = FakeUtt;
const voices = __V;
const ss = { speaking:false, pending:false, paused:false,
  getVoices(){ return voices; }, addEventListener(){}, removeEventListener(){},
  speak(u){ window.__spoken.push({ text: u.text, lang: u.lang, voice: u.voice && u.voice.name }); setTimeout(()=>u.onstart && u.onstart(), 5); setTimeout(()=>u.onend && u.onend(), 25); },
  cancel(){}, resume(){}, pause(){} };
Object.defineProperty(window, 'speechSynthesis', { value: ss, configurable: true });
"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script(MOCK)
    pg.goto(url + ("&" if "?" in url else "?") + "speed=4#/call/rina", wait_until="load")
    pg.wait_for_timeout(1200)
    note = pg.inner_text("#audioNote"); print("NOTE:", note[:160])
    pg.click("#place"); pg.wait_for_timeout(400); pg.click("#acc")
    def turn():
        pg.wait_for_selector("#pturn.go, #result .result", timeout=60000)
    def key(k):
        turn(); pg.click(f"[data-k='{k}']"); pg.wait_for_timeout(150)
    key("4")            # Odia
    key("1")            # it's me
    turn(); pg.click("[data-k='2']"); pg.wait_for_timeout(100); pg.click("[data-k='7']"); pg.wait_for_timeout(150)
    key("1"); key("1")  # can talk, privacy
    key("1")            # voice consent
    for k in ["3","3","3","2","2","3","3","3","3","1"]: key(k)
    key("#")
    pg.wait_for_selector("#result .result", timeout=60000)
    spoken = pg.evaluate("window.__spoken")
    print("utterances:", len(spoken))
    print("first five (language menu):", [s["text"] for s in spoken[:5]])
    print("voices used:", sorted({s["voice"] or "-" for s in spoken}))
    print("greeting audio:", [s["text"][:90] for s in spoken[5:7]])
    print("voice list:", pg.inner_text("#voiceList"))
    silent = pg.evaluate("document.querySelector('#paud').textContent")
    print("last audio badge:", silent)
    print("result:", pg.inner_text("#result h4"))
    pg.screenshot(path="/tmp/audio_check.png", full_page=False)
    print("errors:", errs or "none")
    b.close()
