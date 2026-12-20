"""Append new hospitals and pickup points to data/osrm_matrix.json using the OSRM public demo table service.

A new hospital is any row of data/registry.csv whose name is not yet in the matrix. Pickup points come from an
optional JSON file of [lat, lon] pairs and are appended after the existing origins. Existing durations are never
changed. About one request a second. Usage (from backend/): python data/extend_matrix.py [origins.json]
"""
import csv, json, pathlib, sys, time, urllib.request

HERE = pathlib.Path(__file__).parent
BASE = 'https://router.project-osrm.org/table/v1/driving/'
CHUNK = 45   # sources plus destinations per request stay under the server limit of 100


def request(sources, dests):
    points = sources + dests
    url = (BASE + ';'.join(f'{lon},{lat}' for lat, lon in points)
           + '?sources=' + ';'.join(map(str, range(len(sources))))
           + '&destinations=' + ';'.join(map(str, range(len(sources), len(points)))))
    req = urllib.request.Request(url, headers={'User-Agent': 'student-research-client'})
    time.sleep(1.05)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)['durations']


def table(sources, dests):
    """Seconds from every source to every destination."""
    out = [[] for _ in sources]
    for j in range(0, len(dests), CHUNK):
        for i in range(0, len(sources), CHUNK):
            block = request(sources[i:i + CHUNK], dests[j:j + CHUNK])
            for k, row in enumerate(block):
                if any(v is None for v in row):
                    raise ValueError('no road route for a pair; check the coordinates')
                out[i + k].extend(row)
    return out


def main(origins_path=None):
    path = HERE / 'osrm_matrix.json'
    M = json.loads(path.read_text(encoding='utf-8'))
    with open(HERE / 'registry.csv', newline='', encoding='utf-8') as f:
        new = [r for r in csv.DictReader(f) if r['hospital'] not in M['hospitals']]
    old_h, new_h = M['hosp_xy'], [[float(r['lat']), float(r['lon'])] for r in new]
    old_o = M['origins']
    new_o = json.loads(pathlib.Path(origins_path).read_text(encoding='utf-8')) if origins_path else []
    new_o = [p for p in new_o if p not in old_o]
    hosps = old_h + new_h

    if new_h:
        for row, extra in zip(M['origin_to_hosp_s'], table(old_o, new_h)):
            row.extend(extra)
        for row, extra in zip(M['hosp_to_hosp_s'], table(old_h, new_h)):
            row.extend(extra)
        M['hosp_to_hosp_s'].extend(table(new_h, hosps))
    if new_o:
        M['origin_to_hosp_s'].extend(table(new_o, hosps))
    M['origins'] = old_o + new_o
    M['hosp_xy'] = hosps
    M['hospitals'] = M['hospitals'] + [r['hospital'] for r in new]
    path.write_text(json.dumps(M, separators=(',', ':')), encoding='utf-8')
    print('added', len(new_h), 'hospitals and', len(new_o), 'pickup points; now', len(M['origins']), 'x', len(hosps))


if __name__ == '__main__':
    main(*sys.argv[1:2])
