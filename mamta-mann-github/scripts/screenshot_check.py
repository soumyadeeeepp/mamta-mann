"""Open every screen in a real Chromium, fail on any console error, and save screenshots.
usage: python3 scripts/screenshot_check.py http://localhost:8080 docs/screenshots
"""
import sys, os, time
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
out = sys.argv[2] if len(sys.argv) > 2 else "docs/screenshots"
os.makedirs(out, exist_ok=True)
ROUTES = ["", "district", "clinic", "asha", "lab", "privacy", "audit", "about"]
errors = []

with sync_playwright() as p:
    b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    pg = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    pg.on("console", lambda m: errors.append(f"console[{m.type}] {m.text}") if m.type == "error" and "fonts" not in m.text and "net::ERR" not in m.text else None)
    pg.on("pageerror", lambda e: errors.append(f"pageerror {e}"))
    sep = "&" if "?" in base else "?"
    pg.goto(f"{base}{sep}speed=4#/", wait_until="load")
    pg.wait_for_timeout(5200)
    pg.screenshot(path=f"{out}/01_story.png")
    # autopilot call as Rina (Odia), wait for the result card
    pg.goto(f"{base}{sep}speed=4#/call/rina/auto", wait_until="load")
    pg.wait_for_selector("#result .result", timeout=150000)
    pg.wait_for_timeout(800)
    pg.screenshot(path=f"{out}/02_call_result.png", full_page=True)
    for i, r in enumerate(ROUTES[1:], start=3):
        pg.goto(f"{base}{sep}speed=4#/{r}", wait_until="load")
        pg.wait_for_timeout(1500)
        if r == "lab":
            pg.click("[data-run=crisis_busy]"); pg.wait_for_timeout(600)
            pg.click("[data-run=someone_else]"); pg.wait_for_timeout(600)
            pg.click("[data-run=call_drop]"); pg.wait_for_timeout(900)
        if r == "clinic":
            pg.click("tr.click >> nth=0"); pg.wait_for_timeout(900)
        pg.screenshot(path=f"{out}/{i:02d}_{r}.png", full_page=(r not in ("asha",)))
    b.close()

print("\n".join(errors) if errors else "NO CONSOLE ERRORS")
sys.exit(1 if errors else 0)
