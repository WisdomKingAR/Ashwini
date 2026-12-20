"""Fetch road routes (with road names and geometry) for every origin and hospital pair from the public OSRM demo server.

One request per second, as the server's usage policy asks. Resumable: pairs already in the output are skipped.
Output: one JSON line per pair:
  {"k": "o12-h3" or "h2-h5", "routes": [{"s": seconds, "steps": [[name, ref, seconds]], "pts": [[lat, lon], ...]}]}
routes[0] is the fastest; later entries are alternatives. pts are thinned to about one per 150 m.
Usage: python fetch_routes.py <out.jsonl>
"""
import json, math, pathlib, sys, time, urllib.request

HERE = pathlib.Path(__file__).parent
BASE = 'https://router.project-osrm.org/route/v1/driving/'


def thin(coords, step_m=150):
    out, last = [], None
    for lon, lat in coords:
        if last is None or math.hypot((lat - last[0]) * 111000, (lon - last[1]) * 105000) >= step_m:
            last = (lat, lon)
            out.append([round(lat, 5), round(lon, 5)])
    if coords:
        out.append([round(coords[-1][1], 5), round(coords[-1][0], 5)])
    return out


def fetch(a, b):
    url = f'{BASE}{a[1]},{a[0]};{b[1]},{b[0]}?steps=true&alternatives=2&overview=full&geometries=geojson'
    req = urllib.request.Request(url, headers={'User-Agent': 'student-research-client'})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.load(r)
    routes = []
    for rt in data['routes']:
        steps = [[s.get('name', ''), s.get('ref', ''), round(s['duration'], 1)] for leg in rt['legs'] for s in leg['steps'] if s['duration'] > 0]
        routes.append({'s': round(rt['duration'], 1), 'steps': steps, 'pts': thin(rt['geometry']['coordinates'])})
    return routes


def main(out_path):
    m = json.loads((HERE / 'osrm_matrix.json').read_text(encoding='utf-8'))
    pairs = [(f'h{i}-h{j}', a, b) for i, a in enumerate(m['hosp_xy']) for j, b in enumerate(m['hosp_xy']) if i != j]
    pairs += [(f'o{i}-h{j}', a, b) for i, a in enumerate(m['origins']) for j, b in enumerate(m['hosp_xy'])]
    # the demo origins go first so the app can be tested before the whole download finishes
    first = {92, 188}
    pairs.sort(key=lambda p: (not (p[0].startswith('o') and int(p[0][1:].split('-')[0]) in first), not p[0].startswith('o')))
    out = pathlib.Path(out_path)
    done = set()
    if out.exists():
        done = {json.loads(line)['k'] for line in out.read_text(encoding='utf-8').splitlines() if line.strip()}
    built = HERE / 'route_profile.json'
    if built.exists():   # pairs already in the app file are not downloaded again
        done |= set(json.loads(built.read_text(encoding='utf-8')))
    failed = 0
    with out.open('a', encoding='utf-8') as f:
        for n, (key, a, b) in enumerate(pairs):
            if key in done:
                continue
            t = time.time()
            for attempt in range(3):
                try:
                    f.write(json.dumps({'k': key, 'routes': fetch(a, b)}, separators=(',', ':')) + '\n')
                    f.flush()
                    break
                except Exception as e:
                    if attempt == 2:
                        failed += 1
                        print('failed', key, e, flush=True)
                    time.sleep(5)
            if n % 250 == 0:
                print(f'{n}/{len(pairs)} failed={failed}', flush=True)
            time.sleep(max(0.0, 1.05 - (time.time() - t)))
    print(f'finished {len(pairs)} failed={failed}', flush=True)


if __name__ == '__main__':
    main(sys.argv[1])
