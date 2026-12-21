"""Western line version (Virar heart attack, 70 hospitals). Record a captioned demo of the ASHWINI app (web render at phone size) to an MP4.

Needs: Expo web on http://localhost:8081, the API (ASHWINI_API), Edge, ffmpeg, Pillow, websocket-client.
Usage: python record_demo.py <work_dir> <out.mp4> [music.mp3]
The demo ledger is reset before and after. Availability and replies are simulated.
"""
import base64, io, json, os, shutil, subprocess, sys, time, urllib.request
import websocket
from PIL import Image, ImageDraw, ImageFont

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
BASE = "http://localhost:8081"
API = os.environ.get("ASHWINI_API", "http://localhost:8000")
PORT = 9334
WORK, OUT = sys.argv[1], sys.argv[2]
MUSIC = sys.argv[3] if len(sys.argv) > 3 else None
VW, VH = 390, 844
frames, taps, captions = [], [], []   # (time, jpeg bytes), (time, x, y), (time, text)


def api_reset():
    req = urllib.request.Request(API + "/api/ledger/reset", method="POST", data=b"{}", headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req, timeout=90).read()


shutil.rmtree(os.path.join(WORK, "profile"), ignore_errors=True)
os.makedirs(WORK, exist_ok=True)
proc = subprocess.Popen([EDGE, "--headless=new", "--disable-gpu", f"--remote-debugging-port={PORT}",
                         f"--user-data-dir={os.path.abspath(os.path.join(WORK, 'profile'))}", "--no-first-run",
                         "--hide-scrollbars", "--force-device-scale-factor=2", f"--window-size={VW},{VH}", "about:blank"],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
n = 0
recording = False
try:
    for _ in range(60):
        try:
            page = [t for t in json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json")) if t["type"] == "page"][0]
            break
        except Exception:
            time.sleep(0.5)
    ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=90)

    def send(method, **params):
        global n
        n += 1
        ws.send(json.dumps({"id": n, "method": method, "params": params}))
        return n

    def handle(msg):
        if msg.get("method") == "Page.screencastFrame":
            p = msg["params"]
            if recording:
                frames.append((time.time(), base64.b64decode(p["data"])))
            send("Page.screencastFrameAck", sessionId=p["sessionId"])

    def call(method, **params):
        want = send(method, **params)
        while True:
            msg = json.loads(ws.recv())
            if msg.get("id") == want:
                return msg.get("result", {})
            handle(msg)

    def pump(seconds):
        end = time.time() + seconds
        while time.time() < end:
            ws.settimeout(max(0.05, end - time.time()))
            try:
                handle(json.loads(ws.recv()))
            except websocket.WebSocketTimeoutException:
                pass
        ws.settimeout(90)

    def js(expr):
        r = call("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True)
        return r.get("result", {}).get("value")

    FIND = """(()=>{const want=%s;const all=[...document.querySelectorAll('[aria-label],button,[role=radio],[role=tab],[role=button]')];
      const vis=all.filter(x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0&&x.checkVisibility({visibilityProperty:true,opacityProperty:true});});
      const name=x=>(x.getAttribute('aria-label')||x.innerText||'').trim(); const e=vis.find(x=>name(x)===want)||vis.find(x=>name(x).startsWith(want));
      if(!e) return null; %s })()"""

    def scroll_to(label, block="center", wait=1.4):
        ok = js(FIND % (json.dumps(label), "e.scrollIntoView({behavior:'smooth',block:'%s'}); return true;" % block))
        if not ok:
            raise RuntimeError("not on screen: " + label)
        pump(wait)

    def tap(label, wait=2.0):
        for _ in range(40):
            box = js(FIND % (json.dumps(label), "const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2];"))
            if box:
                break
            pump(0.5)
        else:
            open(os.path.join(WORK, "fail.jpg"), "wb").write(base64.b64decode(call("Page.captureScreenshot", format="jpeg")["data"]))
            print(js("""[...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).filter(s=>/KEM|Evidence|Results|Registry/.test(s)).join(' | ')"""), js("location.pathname"))
            raise RuntimeError("not found: " + label)
        if not 90 < box[1] < VH - 90 and not js(FIND % (json.dumps(label), "return e.getAttribute('role')==='tab';")):
            scroll_to(label, wait=1.0)
            box = js(FIND % (json.dumps(label), "const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2];"))
        taps.append((time.time(), box[0], box[1]))
        pump(0.45)
        js(FIND % (json.dumps(label), "e.click(); return true;"))
        pump(wait)

    def glide(dy, seconds=2.0):
        """Smooth scroll of whichever visible scroll area is tallest."""
        js("""(()=>{const els=[...document.querySelectorAll('div')].filter(e=>e.scrollHeight>e.clientHeight+20&&e.clientHeight>200&&e.checkVisibility({visibilityProperty:true,opacityProperty:true}));
          const e=els.sort((a,b)=>b.clientHeight-a.clientHeight)[0]; if(e) e.scrollBy({top:%d,behavior:'smooth'});})()""" % dy)
        pump(seconds)

    def say(text):
        captions.append((time.time(), text))

    call("Page.enable")
    call("Emulation.setDeviceMetricsOverride", width=VW, height=VH, deviceScaleFactor=2, mobile=True)
    call("Page.addScriptToEvaluateOnNewDocument", source="""
      new MutationObserver(()=>{for(const e of document.querySelectorAll('div')){ if(e.childElementCount===0 && /React does not recognize|Received `/.test(e.textContent)){let p=e; while(p.parentElement&&p.parentElement!==document.body&&p.parentElement.getBoundingClientRect().height<130)p=p.parentElement; p.style.display='none';}}}).observe(document,{subtree:true,childList:true});""")
    api_reset()
    call("Page.navigate", url=BASE + "/")
    time.sleep(12)
    recording = True
    call("Page.startScreencast", format="jpeg", quality=92, maxWidth=VW * 2, maxHeight=VH * 2, everyNthFrame=1)

    say("ASHWINI helps an ambulance crew choose a hospital that can treat the case")
    pump(5)
    glide(520, 3)
    say("Availability and hospital replies in this demo are simulated")
    pump(2)
    glide(-900, 1.5)
    tap("New emergency", 2.5)
    say("Say what happened and where the patient is")
    pump(1.5)
    tap("Virar", 1.5)
    tap("Peak hours", 1)
    glide(400, 2)
    say("A heart attack in Virar at peak hour")
    tap("Find hospitals", 4)
    say("The capable hospital is over the time limit, so it says stabilise first")
    pump(7)
    glide(380, 3)
    say("Each hospital shows a time range and how sure we are of the service")
    pump(3)
    glide(-600, 1.8)
    tap("Map", 5)
    glide(260, 2)
    say("The road route on a real street map, with directions in Google Maps")
    pump(5)
    glide(-800, 1.5)
    tap("List", 2)
    say("The crew warns the hospital before arriving")
    tap("Send pre-alert to Bhaktivedanta", 3)
    tap("Reply as the hospital", 4)
    say("The hospital sees only the condition, age band and arrival time")
    pump(4)
    say("Here it says no")
    tap("Decline", 4)
    say("ASHWINI learns from that reply and trusts this claim a little less")
    pump(3.5)
    tap("Crew", 2.5)
    say("The crew sees the decline")
    pump(2.5)
    glide(-900, 1.2)
    say("Now the top three are alerted at once, so one slow reply costs less time")
    tap("Alert the top", 4)
    tap("Reply as the hospital", 4)
    say("One accepts, and the other alerts are cancelled")
    tap("Accept", 4.5)
    tap("Crew", 3)
    glide(-4000, 1.5)
    say("Directions to that hospital open in Google Maps")
    pump(4)
    say("A hospital can also report that its heart specialist is not in")
    tap("Hospital", 2.5)
    tap("Change hospital", 1.2)
    tap("Bhaktivedanta", 2)
    tap("Not on duty", 3.5)
    say("The crew searches again")
    tap("Crew", 2)
    tap("Change case", 2)
    tap("Find hospitals", 4)
    say("That hospital drops to the bottom, marked no specialist on duty")
    pump(2)
    glide(5000, 3)
    tap("8 more can treat this", 2.5)
    found = False
    for _ in range(4):
        found = js("""(()=>{const e=[...document.querySelectorAll('div')].find(x=>x.childElementCount===0&&x.textContent==='Reports no specialist on duty'&&x.checkVisibility({visibilityProperty:true})); if(!e) return false; e.scrollIntoView({behavior:'smooth',block:'center'}); return true;})()""")
        if found:
            break
        glide(600, 1.5)
    print("specialist note found", found)
    pump(6)
    tap("Evidence", 3)
    say("Every hospital claim comes from a public source, tagged by how sure we are")
    pump(2)
    tap("KEM Hospital", 3)
    glide(420, 3.5)
    glide(-900, 1.5)
    tap("Results", 3)
    say("Simulated results: nearest capable hospital 21.7 min, with ASHWINI learning 12.1 min")
    pump(4)
    glide(420, 3)
    say("Simulated, not a prediction. The dispatcher always decides")
    pump(2)
    tap("Home", 4.5)
    call("Page.stopScreencast")
    recording = False
    api_reset()
    ws.close()
finally:
    proc.terminate()

# ---------------- compose 1080x1920 at 30 fps ----------------
W, H, FPS = 1080, 1920, 30
PH = 1640
PW = round(PH * VW / VH)
PX, PY = (W - PW) // 2, H - PH - 40
FONT = ImageFont.truetype(r"C:\Windows\Fonts\segoeuib.ttf", 46)


def wrap(draw, text, width):
    lines, cur = [], ""
    for word in text.split():
        trial = (cur + " " + word).strip()
        if draw.textlength(trial, font=FONT) <= width:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    return lines + [cur]


def backdrop(text):
    bg = Image.new("RGB", (W, H), (8, 52, 62))
    d = ImageDraw.Draw(bg)
    lines = wrap(d, text, W - 120)
    y = (PY - len(lines) * 58) // 2
    for line in lines:
        d.text(((W - d.textlength(line, font=FONT)) / 2, y), line, font=FONT, fill=(255, 255, 255))
        y += 58
    d.rounded_rectangle([PX - 14, PY - 14, PX + PW + 14, PY + PH + 14], radius=58, fill=(2, 20, 24))
    return bg


json.dump([[round(tt - frames[0][0], 1), x] for tt, x in captions], open(os.path.join(WORK, "captions.json"), "w"), indent=0)
mask = Image.new("L", (PW, PH), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, PW - 1, PH - 1], radius=44, fill=255)
t0, t1 = frames[0][0], time.time() if not frames else max(frames[-1][0], captions[-1][0] + 4)
ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-"]
                      + (["-stream_loop", "-1", "-i", MUSIC] if MUSIC else [])
                      + ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"]
                      + (["-af", "volume=0.18", "-c:a", "aac", "-b:a", "160k", "-shortest"] if MUSIC else [])
                      + [OUT], stdin=subprocess.PIPE)
fi, ci, shot, shot_i, cache = 0, 0, None, -1, {}
total = int((t1 - t0) * FPS)
for k in range(total):
    t = t0 + k / FPS
    while fi + 1 < len(frames) and frames[fi + 1][0] <= t:
        fi += 1
    while ci + 1 < len(captions) and captions[ci + 1][0] <= t:
        ci += 1
    if fi != shot_i:
        shot = Image.open(io.BytesIO(frames[fi][1])).convert("RGB").resize((PW, PH), Image.BILINEAR)
        shot_i = fi
    if ci not in cache:
        cache[ci] = backdrop(captions[ci][1])
    canvas = cache[ci].copy()
    canvas.paste(shot, (PX, PY), mask)
    for tt, x, y in taps:
        age = t - tt
        if 0 <= age < 0.7:
            r = 26 + 40 * age
            cx, cy = PX + x * PW / VW, PY + y * PH / VH
            over = Image.new("RGBA", (200, 200), (0, 0, 0, 0))
            ImageDraw.Draw(over).ellipse([100 - r, 100 - r, 100 + r, 100 + r], fill=(255, 184, 28, int(170 * (1 - age / 0.7))),
                                         outline=(255, 255, 255, int(255 * (1 - age / 0.7))), width=4)
            canvas.paste(over, (int(cx) - 100, int(cy) - 100), over)
    ff.stdin.write(canvas.tobytes())
ff.stdin.close()
ff.wait()
print("frames", len(frames), "seconds", round(total / FPS, 1), "->", OUT)
