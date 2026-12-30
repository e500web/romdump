"""画面から録音を読ませて ROM を保存し、期待する ROM と比べる。

使い方: uv run --with playwright python tests/e2e.py <サイトのフォルダー> <期待する ROM> <録音>... [--model 1] [--limit 秒]
サイトのフォルダーは docs/ か、dotnet publish の wwwroot。期待する ROM は Windows 版の beepdump で同じ録音を読んで作る。
"""
import argparse, functools, http.server, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

p = argparse.ArgumentParser()
p.add_argument("site"); p.add_argument("expected"); p.add_argument("recordings", nargs="+")
p.add_argument("--model", type=int, default=0); p.add_argument("--limit", type=float, default=600)
a = p.parse_args()

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
Handler.extensions_map.update({".wasm": "application/wasm", ".js": "text/javascript", ".mjs": "text/javascript"})
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=a.site))
threading.Thread(target=server.serve_forever, daemon=True).start()

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(accept_downloads=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    page.wait_for_function("!document.getElementById('files').disabled && !document.getElementById('status').textContent.includes('準備')", timeout=60000)
    page.select_option("#model", index=a.model)
    start = time.time()
    page.set_input_files("#files", a.recordings)
    page.wait_for_function("!document.getElementById('clearButton').disabled && document.getElementById('log').value.length > 0", timeout=a.limit * 1000)
    seconds = time.time() - start
    print(page.input_value("#log").strip())
    print("status:", page.text_content("#status"))
    print(f"time: {seconds:.1f} s")
    page.on("dialog", lambda d: d.accept())  # 足りない所を FFh で埋める確認
    with page.expect_download() as download:
        page.click("#saveButton")
    rom = Path(download.value.path()).read_bytes()
    expected = Path(a.expected).read_bytes()
    print("ROM", "same as expected" if rom == expected else f"DIFFERS ({len(rom)} vs {len(expected)} bytes)")
    if errors: print("page errors:", *errors, sep="\n  ")
    browser.close()
    raise SystemExit(0 if rom == expected and not errors else 1)
