"""Turn the raw OSRM download into the small file the API uses.

Usage (from backend/): python data/build_route_profile.py <routes_raw.jsonl> [detours.jsonl]
Adds to data/route_profile.json: {"o12-h3": [{"s": seconds, "c": {corridor: seconds}, "f": [spot ids]}, ...]}
"""
import json, pathlib, sys

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from features.routing.traffic import corridor_seconds, flooded_on  # noqa: E402

zones = [{'id': f['properties']['id'], 'ring': f['geometry']['coordinates'][0]}
         for f in json.loads((HERE / 'zones.geojson').read_text(encoding='utf-8'))['features'] if f['properties']['kind'] == 'flood']


def read(path):
    for line in open(path, encoding='utf-8'):
        try:
            yield json.loads(line)
        except ValueError:
            continue          # a half written last line while the download is still running


def small(route):
    return {'s': route['s'], 'c': {k: round(v, 1) for k, v in corridor_seconds(route['steps']).items()},
            'f': flooded_on(route['pts'], zones)}


out = {row['k']: [small(r) for r in row['routes']] for row in read(sys.argv[1])}
# optional second file: detours with the flood zones closed, as ratios to the same router's open route
for row in read(sys.argv[2]) if len(sys.argv) > 2 else []:
    main = out.get(row['k'])
    if main:
        main.append({'s': round(main[0]['s'] * row['ratio'], 1), 'c': corridor_seconds(row['steps']), 'f': flooded_on(row['pts'], zones)})
# pairs built earlier are kept; the raw files only need to hold the new ones
target = HERE / 'route_profile.json'
if target.exists():
    out = {**json.loads(target.read_text(encoding='utf-8')), **out}
target.write_text(json.dumps(out, separators=(',', ':'), sort_keys=True), encoding='utf-8')
wet = [v for v in out.values() if v[0]['f']]
print(len(out), 'pairs;', len(wet), 'fastest routes cross a flood zone;', sum(1 for v in wet if any(not r['f'] for r in v)), 'of them have a dry route')
