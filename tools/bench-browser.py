#!/usr/bin/env python3
"""Times bench/character.js in headless Chromium (doc 14 section 9): as is, and with the CPU throttled 4x (Chrome's
"low-end mobile" preset) as a stand-in for a phone. Needs Go (for the bundle) and Python Playwright's Chromium.

    python3 tools/bench-browser.py            from the 521-engine root
"""
import json
import os
import subprocess
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
script = subprocess.run(["go", "run", ".", "bench", "..", "--print"], cwd=os.path.join(ROOT, "goja"),
                        check=True, capture_output=True, text=True).stdout
RUN = "JSON.stringify(Bench.run({ now: () => performance.now() }))"

with sync_playwright() as p:
    browser = p.chromium.launch()
    try:
        out = {"where": f"chromium {browser.version} headless"}
        for label, rate in (("unthrottled", 1), ("cpu_4x_slower", 4)):
            page = browser.new_page()
            cdp = page.context.new_cdp_session(page)
            cdp.send("Emulation.setCPUThrottlingRate", {"rate": rate})
            page.add_script_tag(content=script)
            out[label] = json.loads(page.evaluate(RUN))
            page.close()
        json.dump(out, sys.stdout, indent=2)
        print()
    finally:
        browser.close()
