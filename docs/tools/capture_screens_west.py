"""Western line version: Virar heart attack at peak. Capture phone-sized screenshots of the ASHWINI app running on the Expo web dev server.

Drives headless Edge over the DevTools protocol (no Playwright needed).
Needs: Expo web at http://localhost:8081 (started with EXPO_PUBLIC_API_URL=http://localhost:8000)
and the Django API at http://localhost:8000 (DEBUG=1 python manage.py runserver 8000 --noreload).
These are WEB renders of the same React Native code, not photos of a phone.
Usage: python capture_screens.py <output_dir> [night]
"""
import json, os, subprocess, sys, time, urllib.request
import websocket  # pip install websocket-client

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
BASE = "http://localhost:8081"
API = os.environ.get("ASHWINI_API", "http://localhost:8000")
PORT = 9333
OUT = sys.argv[1] if len(sys.argv) > 1 else "."
NIGHT = len(sys.argv) > 2 and sys.argv[2] == "night"
os.makedirs(OUT, exist_ok=True)

profile = os.path.join(os.environ.get("TEMP", "."), "ashwini_edge_profile")
proc = subprocess.Popen([EDGE, "--headless=new", "--disable-gpu", f"--remote-debugging-port={PORT}",
                         f"--user-data-dir={profile}", "--no-first-run", "--hide-scrollbars", "about:blank"],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(40):
        try:
            tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json"))
            break
        except Exception:
            time.sleep(0.5)
    page = [t for t in tabs if t["type"] == "page"][0]
    ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=60)
    n = 0

    def call(method, **params):
        global n
        n += 1
        ws.send(json.dumps({"id": n, "method": method, "params": params}))
        while True:
            msg = json.loads(ws.recv())
            if msg.get("id") == n:
                return msg.get("result", {})

    def js(expr):
        r = call("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True)
        return r.get("result", {}).get("value")

    def shot(name):
        # hide the Expo dev warning toast (web only prop warnings), it is not part of the app UI
        js("""(()=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;const hits=[];
          while(n=w.nextNode()){ if(/React does not recognize|Received `|Warning:/.test(n.nodeValue||'')) hits.push(n.parentElement); }
          hits.forEach(el=>{ let e=el; while(e.parentElement && e.parentElement!==document.body && e.parentElement.getBoundingClientRect().height<130) e=e.parentElement; e.style.display='none'; });
          return hits.length;})()""")
        time.sleep(0.4)
        r = call("Page.captureScreenshot", format="png")
        import base64
        with open(os.path.join(OUT, name), "wb") as f:
            f.write(base64.b64decode(r["data"]))
        print("saved", name)

    def click_label(prefix, tag="button"):
        return js("""(()=>{const els=[...document.querySelectorAll('[aria-label],button,[role=radio],[role=tab]')];
          const e=els.find(x=>((x.getAttribute('aria-label')||x.innerText||'').trim()).startsWith(%s) && x.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && x.getBoundingClientRect().width>0 && !x.closest('[aria-hidden=true]'));
          if(!e) return false; e.scrollIntoView({block:'center'}); e.click(); return true;})()""" % json.dumps(prefix))


    def click_text(prefix):
        r = js("""(()=>{const els=[...document.querySelectorAll('div,span,button')].filter(x=>(x.innerText||'').trim().startsWith(%s) && x.getBoundingClientRect().width>0 && x.checkVisibility());
          if(!els.length) return null; els.sort((a,b)=>(a.innerText.length-b.innerText.length)); const e=els[0]; e.scrollIntoView({block:'center'});
          const b=e.getBoundingClientRect(); return [b.x+b.width/2, b.y+b.height/2];})()""" % json.dumps(prefix))
        if not r: return False
        time.sleep(0.3)
        for t in ("mousePressed", "mouseReleased"):
            call("Input.dispatchMouseEvent", type=t, x=r[0], y=r[1], button="left", clickCount=1)
        return True

    call("Page.enable")
    call("Emulation.setDeviceMetricsOverride", width=390, height=844, deviceScaleFactor=2, mobile=True)
    call("Emulation.setEmulatedMedia", features=[{"name": "prefers-color-scheme", "value": "dark" if NIGHT else "light"}])
    sfx = "_night" if NIGHT else ""

    def go(path, wait=6):
        call("Page.navigate", url=BASE + path)
        time.sleep(wait)
        js("""(()=>{const t=[...document.querySelectorAll('div,button')].find(e=>/^(×|x)$/i.test((e.innerText||'').trim())); })()""")

    # reset the demo ledger so the story starts clean
    req = urllib.request.Request(API + "/api/ledger/reset", method="POST", data=b"{}", headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req, timeout=20).read()

    go("/", 9)
    shot(f"01_home{sfx}.png")

    go("/crew", 6)
    print("virar", click_label("Virar"))
    time.sleep(1)
    print("peak", click_label("Peak hours"))
    time.sleep(1)
    print("find", click_label("Find hospitals"))
    time.sleep(3)
    js("(()=>{const e=[...document.querySelectorAll('[role=alert]')][0]; if(e) e.scrollIntoView({block:'start'}); window.scrollBy(0,-12);})()")
    time.sleep(1)
    shot(f"02_crew_clock_gate{sfx}.png")

    print("prealert", (click_label("Send pre-alert to Sanjivani") or click_text("Pre-alert this")))
    time.sleep(6)
    print("tab", js("(()=>{const t=[...document.querySelectorAll('[role=tab]')].find(e=>e.getAttribute('href')==='/hospital'); if(!t) return false; t.click(); return true;})()"))
    time.sleep(3)
    ok = False
    for _ in range(8):
        ok = click_label("Accept") or click_text("Accept")
        if ok: break
        time.sleep(2)
    print("accept", ok)
    time.sleep(3)
    js("window.scrollTo(0,0)")
    shot(f"03_hospital_reply{sfx}.png")

    print("tab evidence", js("(()=>{const t=[...document.querySelectorAll('[role=tab]')].find(e=>e.getAttribute('href')==='/evidence'); if(!t) return false; t.click(); return true;})()"))
    time.sleep(3)
    shot(f"04_evidence{sfx}.png")

    urllib.request.urlopen(urllib.request.Request(API + "/api/ledger/reset", method="POST", data=b"{}", headers={"Content-Type": "application/json"}), timeout=20).read()
    ws.close()
finally:
    proc.terminate()
