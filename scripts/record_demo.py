"""Records the ≤3-minute demo video: one complete journey (Rina's call → ASHA → doctor) and one failure path.
usage: python3 scripts/record_demo.py dist/index.html docs/demo_video.mp4   (needs playwright + ffmpeg)"""
import sys, os, subprocess, shutil, tempfile, pathlib
from playwright.sync_api import sync_playwright

src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "dist/index.html").resolve()
out = sys.argv[2] if len(sys.argv) > 2 else "docs/demo_video.mp4"
URL = src.as_uri() + "?speed=3"
CAP = """(t)=>{let c=document.getElementById('cap');if(!c){c=document.createElement('div');c.id='cap';
c.style.cssText='position:fixed;left:50%;bottom:26px;transform:translateX(-50%);max-width:1000px;background:rgba(19,32,42,.92);color:#fff;font:600 21px/1.35 Inter,system-ui,sans-serif;padding:14px 22px;border-radius:14px;z-index:9999;box-shadow:0 10px 30px rgba(0,0,0,.3);text-align:center';
document.body.appendChild(c);} c.textContent=t; c.style.display=t?'block':'none';}"""

tmp = tempfile.mkdtemp()
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 810}, record_video_dir=tmp, record_video_size={"width": 1440, "height": 810})
    # The video has no soundtrack, so hide the per-browser voice notes (the recording browser has no voices).
    ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='#audioNote,#voiceList,#paud{visibility:hidden}';document.head.appendChild(s);});")
    pg = ctx.new_page()
    cap = lambda t: pg.evaluate(CAP, t)
    pg.goto(URL + "#/"); pg.wait_for_timeout(1500)
    cap("Meet Rina, 22. Her first baby was born 19 days ago. She shares a basic phone with her husband. No one asks how SHE is."); pg.wait_for_timeout(7000)
    cap("Mamta Mann calls every new mother on any phone, in her own language: English, Hindi, Bengali, Odia or Tamil."); pg.wait_for_timeout(4500)
    pg.goto(URL + "#/call"); pg.wait_for_timeout(1200)
    cap("Here is Rina's call, playing by itself. She picks Odia, confirms it is her and enters her private code.")
    pg.click("#autob"); pg.wait_for_timeout(300); pg.click("#place")
    pg.wait_for_selector("#flow span.on[data-f=question]", timeout=90000)
    cap("She answers 10 simple questions by keypad or voice. On the right: her live score, the reasons, and her voice compared with her usual voice.")
    pg.wait_for_selector("#ans div.cur", timeout=60000); pg.wait_for_timeout(9000)
    cap("Fixed safety rules decide. The AI only helps choose whom to call first. A change in her voice can only ask a person to check.")
    pg.wait_for_selector("#result .result", timeout=120000); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('#result').scrollIntoView({behavior:'smooth',block:'center'})")
    cap("Result: needs care (16 out of 30, up by 8). Every task gets a person and a deadline. The SMS shows nothing private on a shared phone."); pg.wait_for_timeout(7000)
    cap("Her ASHA worker's app lists visits in order of need and plans her day, including walking time."); pg.goto(URL + "#/asha"); pg.wait_for_timeout(5000)
    pg.click("[data-case] >> nth=1"); pg.wait_for_timeout(800)
    cap("It shows why Rina was flagged, what she said on the call, how to start the conversation, and a simple activity plan."); pg.wait_for_timeout(6000)
    pg.click("#net"); pg.wait_for_timeout(500); pg.click("[data-ack] >> nth=0"); pg.wait_for_timeout(1200)
    cap("No network? The action is saved on the phone and sent exactly once when the signal returns."); pg.click("#net"); pg.wait_for_timeout(800)
    if pg.locator("#sync").count(): pg.click("#sync")
    pg.wait_for_timeout(3500)
    cap("The PHC doctor sees every mother who needs a person: how serious it is, why, who is responsible and by when."); pg.goto(URL + "#/clinic"); pg.wait_for_timeout(4500)
    pg.click("tr.click >> nth=0"); pg.wait_for_timeout(900)
    cap("Every time a record is opened, it is logged and the mother can see it. Only a Medical Officer can close a serious case."); pg.wait_for_timeout(6000)
    cap("When things go wrong: Rina reports thoughts of self-harm and the Tele-MANAS line is busy."); pg.goto(URL + "#/lab"); pg.wait_for_timeout(1200)
    pg.click("[data-run=crisis_busy]"); pg.wait_for_timeout(1200)
    pg.evaluate("document.querySelector('#d-crisis_busy').scrollIntoView({block:'center'})"); pg.wait_for_timeout(2500)
    cap("The call never hangs up on her. Helplines are read out, a counsellor calls back within 10 minutes, and her ASHA and doctor are alerted. If no one responds in 15 minutes, a senior is alerted."); pg.wait_for_timeout(8000)
    pg.click("[data-run=someone_else]"); pg.wait_for_timeout(800)
    cap("If her husband answers, he only hears a vaccination reminder. Nothing about her mood is said or saved."); pg.wait_for_timeout(6500)
    cap("The district view: mothers reached, deadlines met, fairness across languages, and about ₹6 per check-in."); pg.goto(URL + "#/district"); pg.wait_for_timeout(6500)
    pg.goto(URL + "#/audit"); pg.wait_for_timeout(200)
    cap("Every decision is saved in a tamper-proof audit log. Mamta Mann: a check-in call for every new mother."); pg.wait_for_timeout(6000)
    cap(""); pg.wait_for_timeout(300)
    video = pg.video.path()
    ctx.close(); b.close()

os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", video, "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], check=True)
dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], capture_output=True, text=True).stdout.strip()
print("wrote", out, "duration", dur, "s", os.path.getsize(out) // 1024, "KB")
shutil.rmtree(tmp, ignore_errors=True)
