"""Secretary, on its own: a small server that runs the office suite in a window of its own, from this folder, on this PC.
Only Python's standard library is used, so nothing needs installing. No studio, no ComfyUI: just the app and (optionally) an AI.

It serves:
  /             the app (web/): PDF, Docs, Slides, Sheets, Base, Brief, Money, Payroll, Tax, Sell & Find
  /ai/status    which AI is here: Claude (the Claude Code program, if installed and signed in) and/or LM Studio
  /ai/models    the models an AI offers
  /ai/chat      one question to that AI (used by Sell It's photo reading and pricing, and Find It's second opinion)
  /ping         the window says it's still open; a couple of minutes after the last ping this closes itself
Everything you make is kept by the app inside the browser profile on this PC; nothing is uploaded.
"""
import base64
import glob
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, "web")
WORK = os.path.join(tempfile.gettempdir(), "secretary")
SETTINGS = os.path.join(HERE, "settings.json")
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".jslib": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
        ".wasm": "application/wasm", ".gz": "application/gzip", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8"}
os.makedirs(WORK, exist_ok=True)


def settings():
    s = {"port": 8783, "lmstudio": "http://127.0.0.1:1234/v1", "open_window": True}
    try:
        with open(SETTINGS, encoding="utf8") as f:
            s.update(json.load(f))
    except (OSError, ValueError):
        pass
    return s


CFG = settings()
LAST_PING = [time.time()]


# ---------------------------------------------------------------- the AI: Claude Code (if installed) or LM Studio
def claude_exe():
    roots = [shutil.which("claude")] + glob.glob(os.path.join(os.environ.get("APPDATA", ""), "Claude", "claude-code", "*", "claude.exe")) + glob.glob(os.path.join(os.path.expanduser("~"), ".local", "bin", "claude*.exe"))
    roots += glob.glob(os.path.join(os.environ.get("LOCALAPPDATA", ""), "Claude-Data", "*", "claude-code", "*", "*", "claude.exe"))
    roots = [r for r in roots if r and os.path.exists(r)]
    return max(roots, key=os.path.getmtime) if roots else None


OWN_ENV = {k: v for k, v in os.environ.items() if not k.upper().startswith(("CLAUDE", "ANTHROPIC"))}


def lm_models():
    try:
        return [m["id"] for m in json.load(urllib.request.urlopen(CFG["lmstudio"] + "/models", timeout=1.5)).get("data", [])]
    except Exception:
        return []


def flatten(messages):
    """chat messages (text and pictures) -> one prompt for Claude Code, with pictures saved as files it may read"""
    system, parts, pics = [], [], []
    for m in messages:
        c = m.get("content")
        items = c if isinstance(c, list) else [{"type": "text", "text": str(c or "")}]
        for it in items:
            if it.get("type") == "text":
                (system if m.get("role") == "system" else parts).append(it.get("text", ""))
            elif it.get("type") == "image_url":
                url = (it.get("image_url") or {}).get("url", "")
                if url.startswith("data:image/"):
                    head, data = url.split(",", 1)
                    ext = ".png" if "png" in head else ".jpg"
                    fd, p = tempfile.mkstemp(suffix=ext, dir=WORK)
                    with os.fdopen(fd, "wb") as f:
                        f.write(base64.b64decode(data))
                    pics.append(p)
    msg = "\n\n".join(parts)
    if pics:
        msg += "\n\nThe pictures are these files (read them to see them, in this order): " + " ".join(pics)
    return "\n\n".join(system), msg, pics


def ask_claude(messages):
    exe = claude_exe()
    if not exe:
        raise RuntimeError("Claude Code isn't installed on this PC.")
    system, msg, pics = flatten(messages)
    cmd = [exe, "-p", "--output-format", "json", "--allowedTools", "Read", "--disallowedTools", "Bash,Write,Edit,NotebookEdit,WebFetch,WebSearch,Agent", "--append-system-prompt", system]
    try:
        r = subprocess.run(cmd, input=msg, capture_output=True, text=True, encoding="utf8", timeout=600, cwd=WORK, creationflags=NO_WINDOW, env=OWN_ENV)
    finally:
        for p in pics:
            try:
                os.remove(p)
            except OSError:
                pass
    if r.returncode and not r.stdout.strip():
        raise RuntimeError((r.stderr or "Claude did not answer").strip()[:400])
    out = json.loads(r.stdout)
    if out.get("is_error"):
        raise RuntimeError(str(out.get("result"))[:400])
    return out.get("result", "")


def ask_lm(model, messages):
    req = urllib.request.Request(CFG["lmstudio"] + "/chat/completions", json.dumps({"model": model, "messages": messages, "temperature": .3}).encode(), {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=600))["choices"][0]["message"]["content"]


# ---------------------------------------------------------------- the server
class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _send(self, code, obj, ctype="application/json"):
        body = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _own(self):   # only this app's own pages, never another website
        o = self.headers.get("Origin")
        return not o or o == f"http://127.0.0.1:{self.server.server_port}"

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/ping":
            LAST_PING[0] = time.time()
            return self._send(200, {"ok": True})
        if path == "/ai/status":
            return self._send(200, {"standalone": True, "lmstudio": bool(lm_models()), "keys": {"claude": bool(claude_exe())}})
        if path == "/ai/models":
            brain = (self.path.split("brain=") + [""])[1].split("&")[0]
            return self._send(200, {"models": lm_models() if brain == "lmstudio" else ["claude-code"] if brain == "claude" and claude_exe() else []})
        rel = (path.lstrip("/") or "index.html").replace("/", os.sep)
        full = os.path.normpath(os.path.join(WEB, rel))
        if not full.startswith(WEB) or not os.path.isfile(full):
            return self._send(404, {"error": "not here"})
        with open(full, "rb") as f:
            self._send(200, f.read(), MIME.get(os.path.splitext(full)[1].lower(), "application/octet-stream"))

    def do_POST(self):
        if not self._own():
            return self._send(403, {"error": "not this app"})
        n = int(self.headers.get("Content-Length") or 0)
        try:
            b = json.loads(self.rfile.read(n) or b"{}")
        except ValueError:
            return self._send(400, {"error": "bad request"})
        if self.path.split("?")[0] == "/ai/chat":
            try:
                text = ask_lm(b.get("model"), b.get("messages", [])) if b.get("brain") == "lmstudio" else ask_claude(b.get("messages", []))
                return self._send(200, {"message": {"role": "assistant", "content": text}})
            except Exception as e:   # noqa: BLE001
                return self._send(200, {"error": str(e)})
        return self._send(404, {"error": "not here"})

    def log_message(self, *a):
        pass


def ours(port):
    try:
        return json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/ai/status", timeout=1)).get("standalone") is True
    except Exception:
        return False


def open_window(url):
    """its own window when a Chromium browser is here (Edge comes with Windows), otherwise the usual browser"""
    for exe in [os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"), os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
                os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"), os.path.expandvars(r"%LocalAppData%\Google\Chrome\Application\chrome.exe")]:
        if os.path.exists(exe):
            subprocess.Popen([exe, f"--app={url}", "--window-size=1600,1000"], creationflags=NO_WINDOW)
            return
    webbrowser.open(url)


def main():
    port = int(CFG["port"])
    if "--port" in sys.argv:
        port = int(sys.argv[sys.argv.index("--port") + 1])
    for p in range(port, port + 20):
        if ours(p):                                   # already running: just open another window
            if CFG["open_window"] and "--no-window" not in sys.argv:
                open_window(f"http://127.0.0.1:{p}/")
            return
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", p)):
                port = p
                break
    srv = ThreadingHTTPServer(("127.0.0.1", port), H)
    url = f"http://127.0.0.1:{port}/"
    print("Secretary is at", url, flush=True)
    if CFG["open_window"] and "--no-window" not in sys.argv:
        threading.Timer(.4, open_window, [url]).start()

    def watch():                                      # the window pings now and then; when the pings stop, so does this
        while True:
            time.sleep(30)
            if time.time() - LAST_PING[0] > 150 and "--stay" not in sys.argv:
                os._exit(0)
    threading.Thread(target=watch, daemon=True).start()
    srv.serve_forever()


if __name__ == "__main__":
    main()
