"""Real-browser smoke test, requiring an installed Playwright Chromium.

This harness was prepared in an environment without a browser executable.
It is not a record that visual/mobile/service-worker checks have passed.
Run with: python ui.spec.py
Optional: STUEFORM_APP_DIR and STUEFORM_BROWSER_PATH.
"""
from __future__ import annotations

import functools
import json
import os
from pathlib import Path
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

OUT = Path(__file__).parent
_parent = OUT.parent
APP = Path(os.environ.get("STUEFORM_APP_DIR", str(_parent if (_parent / "app.js").is_file() else _parent / "stueform-v1.3")))


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def main():
    handler = functools.partial(QuietHandler, directory=str(APP))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"
    results = []
    try:
        with sync_playwright() as pw:
            options = {"headless": True}
            if os.environ.get("STUEFORM_BROWSER_PATH"):
                options["executable_path"] = os.environ["STUEFORM_BROWSER_PATH"]
            browser = pw.chromium.launch(**options)
            context = browser.new_context(viewport={"width": 390, "height": 844}, service_workers="allow")
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(url, wait_until="networkidle")
            page.locator('[data-action="select-mode"][data-mode="15"]').wait_for()

            for width in (320, 390, 768, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), f"Horizontal overflow at {width}px"
            page.set_viewport_size({"width": 390, "height": 844})
            page.screenshot(path=str(OUT / "home-mobile.png"), full_page=True)
            results.append("No horizontal overflow at 320/390/768/1280px; home screenshot captured")

            page.locator('[data-nav="library"]').click()
            assert page.locator('[data-action="detail"]').count() == 14
            for button in page.locator('[data-action="detail"]').all():
                button.scroll_into_view_if_needed()
            page.wait_for_function("Array.from(document.images).filter(i=>i.getAttribute('src')).every(i=>i.complete && i.naturalWidth>0)")
            page.screenshot(path=str(OUT / "library-mobile.png"), full_page=True)
            results.append("Fourteen exercise cards and all visible library images loaded")

            page.locator('[data-nav="home"]').click()
            for minutes in (10, 15, 20):
                page.locator(f'[data-action="select-mode"][data-mode="{minutes}"]').click()
                assert page.evaluate("m => StueFormCore.buildPlan(m).plannedSeconds", minutes) == minutes * 60
            results.append("All three program selections work")

            # Service worker registration and real offline navigation are browser-only checks.
            page.evaluate("navigator.serviceWorker.ready")
            page.reload(wait_until="networkidle")
            page.wait_for_function("!!navigator.serviceWorker.controller")
            context.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            page.locator('[data-action="select-mode"][data-mode="15"]').wait_for()
            page.locator('[data-nav="library"]').click()
            assert page.locator('[data-action="detail"]').count() == 14
            results.append("Offline reload retains shell and exercise library")

            assert not errors, errors
            browser.close()
    finally:
        server.shutdown()
    print(json.dumps({"status": "passed", "checks": results}, ensure_ascii=False, indent=2))
    (OUT / "ui-browser-results.json").write_text(json.dumps({"status": "passed", "checks": results}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
