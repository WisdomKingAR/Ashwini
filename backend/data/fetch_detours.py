"""For pairs whose every stored route crosses a flood zone, ask the FOSSGIS Valhalla server for a route with those
zones closed (exclude_polygons), and for the open route from the same server, so only their ratio is used.

About one request a second. Resumable. Usage (from backend/): python data/fetch_detours.py <routes_raw.jsonl> <detours.jsonl>
"""
import json, pathlib, sys, time, urllib.request

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from features.routing.traffic import flooded_on  # noqa: E402

zones = [{'id': f['properties']['id'], 'ring': f['geometry']['coordinates'][0]}
         for f in json.loads((HERE / 'zones.geojson').read_text(encoding='utf-8'))['features'] if f['properties']['kind'] == 'flood']
M = json.loads((HERE / 'osrm_matrix.json').read_text(encoding='utf-8'))


def ends(key):
    a, b = key.split('-')
    start = M['origins' if a[0] == 'o' else 'hosp_xy'][int(a[1:])]
    return start, M['hosp_xy'][int(b[1:])]


def decode(shape):
    out, i, lat, lon = [], 0, 0, 0
    while i < len(shape):
        d = []
        for _ in range(2):
            v, s = 0, 0
            while True:
                c = ord(shape[i]) - 63
                i += 1
                v |= (c & 31) << s
                s += 5
                if c < 32:
                    break
            d.append(~(v >> 1) if v & 1 else v >> 1)
        lat, lon = lat + d[0], lon + d[1]
        out.append([lat / 1e6, lon / 1e6])
    return out


def route(a, b, closed):
    body = {'locations': [{'lat': a[0], 'lon': a[1]}, {'lat': b[0], 'lon': b[1]}], 'costing': 'auto'}
    if closed:
        body['exclude_polygons'] = [z['ring'] for z in zones if z['id'] in closed]
    req = urllib.request.Request('https://valhalla1.openstreetmap.de/route', data=json.dumps(body).encode(),
                                 headers={'User-Agent': 'student-research-client', 'Content-Type': 'application/json'})
    time.sleep(1.05)
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.load(r)['trip']


wet = []
for line in open(sys.argv[1], encoding='utf-8'):
    try:
        row = json.loads(line)
    except ValueError:
        continue
    hits = [flooded_on(r['pts'], zones) for r in row['routes']]
    if hits and all(hits):
        wet.append((row['k'], hits[0]))
# the demo origins first
wet.sort(key=lambda w: not w[0].startswith(('o188-', 'o92-')))
out = pathlib.Path(sys.argv[2])
done = {json.loads(x)['k'] for x in out.read_text(encoding='utf-8').splitlines()} if out.exists() else set()
print(len(wet), 'pairs need a detour', flush=True)
failed = 0
with out.open('a', encoding='utf-8') as f:
    for n, (key, closed) in enumerate(wet):
        if key in done:
            continue
        try:
            a, b = ends(key)
            open_trip, dry = route(a, b, None), route(a, b, closed)
            steps = [[(m.get('street_names') or [''])[0], '', m.get('time', 0)] for m in dry['legs'][0]['maneuvers']]
            f.write(json.dumps({'k': key, 'ratio': round(dry['summary']['time'] / max(open_trip['summary']['time'], 1), 3),
                                'steps': steps, 'pts': decode(dry['legs'][0]['shape'])[::4] + [b]}, separators=(',', ':')) + '\n')
            f.flush()
        except Exception as e:
            failed += 1
            print('failed', key, e, flush=True)
        if n % 200 == 0:
            print(f'{n}/{len(wet)} failed={failed}', flush=True)
print(f'finished {len(wet)} failed={failed}', flush=True)
