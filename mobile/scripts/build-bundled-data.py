"""One-off: builds mobile/src/shared/api/bundled/*.json from backend/data.
Run from the repo root: python mobile/scripts/build-bundled-data.py
"""
import csv, json, re
from pathlib import Path

root = Path(__file__).resolve().parents[2]
data = root / "backend" / "data"
out = root / "mobile" / "src" / "shared" / "api" / "bundled"
out.mkdir(parents=True, exist_ok=True)

matrix = json.load(open(data / "osrm_matrix.json", encoding="utf-8"))
names = matrix["hospitals"]
ids = ["jj", "kem", "sion", "cooper", "hbt", "bhagwati", "rajawadi", "fortis", "lilavati", "hinduja"]
xy = dict(zip(names, matrix["hosp_xy"]))

# Evidence table copied from SYM in backend/data/sim/ashwini_sim_reference.py
SYM = {
    "JJ Hospital": "PPNP", "KEM Hospital": "PNPY", "Lokmanya Tilak (Sion)": "PPNP",
    "Dr R N Cooper": "YYNP", "HBT Trauma Care": "NPNN", "Bhagwati Hospital": "NNNN",
    "Rajawadi": "PPNN", "Fortis Mulund": "YPPP", "Lilavati": "YYPP", "Hinduja": "YYNP",
}  # order: er, trauma, cath, neuro
EV = {"Y": ("stated", "\u25cf"), "P": ("partial", "\u25d0"), "N": ("not_found", "\u25cb")}
COLS = ["er", "trauma", "cath", "neuro"]
CSV_COL = {"er": "emergency_24x7", "trauma": "trauma", "cath": "cath_lab", "neuro": "neurosurgery"}

hospitals = []
rows = list(csv.DictReader(open(data / "registry.csv", encoding="utf-8")))
by_name = {r["hospital"]: r for r in rows}
for hid, name in zip(ids, names):
    r = by_name[name]
    services = {}
    for i, s in enumerate(COLS):
        ev, sym = EV[SYM[name][i]]
        services[s] = {"evidence": ev, "symbol": sym, "text": r[CSV_COL[s]]}
    hospitals.append({
        "id": hid, "name": name, "area": r["area"], "owner": r["owner"],
        "lat": xy[name][0], "lon": xy[name][1], "mcgm_beds": int(r["mcgm_beds"]),
        "services": services, "evidence_level": r["evidence_level"],
        "source_urls": [u.strip() for u in r["source_urls"].split("|") if u.strip()],
        "notes": r["notes"],
    })
json.dump({"simulated": False, "hospitals": hospitals}, open(out / "registry.json", "w", encoding="utf-8"), indent=1, ensure_ascii=False)

# Simulation summary
pol = [r for r in csv.DictReader(open(data / "sim" / "results.csv")) if r["reporting"] == "0"]
policies = [{"key": re.sub(r"\W+", "_", r["policy"]).strip("_").lower(), "label": r["policy"],
             "mean_min": float(r["mean_min"]), "p90_min": float(r["p90_min"])} for r in pol]
curve = [{"reporting": int(r["reporting"]), "mean_min": float(r["mean_min"])}
         for r in csv.DictReader(open(data / "sim" / "results_learning_curve.csv"))]
edge = [{"window": r["window"], "condition": r["condition"], "capable_over_45min_pct": float(r["capable_over_45min_pct"])}
        for r in csv.DictReader(open(data / "sim" / "results_edge.csv")) if r["window"] != "all hours" or True]
assumptions = [
    "Hospitals are full 20 to 55% of the time (private 20%, large public 55%, others 35%)",
    "The live availability feed reports a wrong state 10% of the time",
    "A pre-alert reply arrives 90% of the time and takes 4 minutes",
    "A crew that arrives at a hospital that cannot take the case loses 10 minutes",
    "A service with only partial evidence really exists 50% of the time",
    "Congestion multiplies free flow road time by 2.2 at peak, 1.5 by day, 1.0 at night",
    "Incident points are health post locations, used as a proxy for where people live",
]
json.dump({"simulated": True, "label": "Simulated results, not a prediction", "policies": policies,
           "learning_curve": curve, "edge": edge, "assumptions": assumptions},
          open(out / "simulation.json", "w", encoding="utf-8"), indent=1)

# Origins with travel times (minutes, free flow) for the offline mock
origins = [{"id": "o%03d" % i, "lat": o[0], "lon": o[1], "label": None} for i, o in enumerate(matrix["origins"])]
def nearest(lat, lon):
    return min(range(len(origins)), key=lambda i: (origins[i]["lat"] - lat) ** 2 + (origins[i]["lon"] - lon) ** 2)
presets = [
    {"id": "shimpoli", "label": "Shimpoli, Borivali", "origin_id": origins[nearest(19.23, 72.85)]["id"], "note": "far hospital example"},
    {"id": "dadar", "label": "Dadar, central", "origin_id": origins[nearest(19.018, 72.843)]["id"], "note": "central example"},
    {"id": "ghatkopar", "label": "Ghatkopar, eastern suburbs", "origin_id": origins[nearest(19.086, 72.909)]["id"], "note": "eastern suburbs example"},
]
times = [[round(s / 60.0, 1) for s in row] for row in matrix["origin_to_hosp_s"]]
json.dump({"origins": origins, "presets": presets, "times_min": times, "hospital_ids": ids},
          open(out / "origins.json", "w"), indent=0)
print("ok", len(hospitals), len(origins), presets)
