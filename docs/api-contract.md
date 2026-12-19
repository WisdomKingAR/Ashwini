# ASHWINI API contract (v1)

Base path `/api`. JSON only. No auth (demo). Every response that carries synthetic data includes `"simulated": true`. Times are minutes. All ids are strings. This file is the contract: backend (Django) and mobile (Expo) both code against it. Change it only through the orchestrator.

## Vocabulary
- `condition`: `heart_attack` | `stroke` | `injury` | `other`. Maps to sim services: heart_attack=cath, stroke=neuro, injury=trauma, other=er.
- `period`: `peak` (x2.2) | `day` (x1.5) | `night` (x1.0). Multipliers on OSRM free flow road time. These are assumptions.
- `evidence`: `stated` (symbol ●) | `partial` (◐) | `not_found` (○).
- Time range: `time_typical_min` = free flow x period multiplier. `time_slow_min` = typical x 1.35 (assumption, labelled in the app).
- Capability gate (same as simulation policy B1): a hospital is eligible for a condition when its STATIC registry prior for that service is >= 0.5. Priors: er {stated .95, partial .80, not_found .60}; specialist {stated .90, partial .50, not_found .15}. Learned belief never gates: a hospital with a partial claim stays eligible forever, and learning (see /ledger) only moves its `belief` and `expected_min`.
- The app implements a SIMPLIFIED version of the simulated policy (no live availability feed, learns only from pre-alert replies, decay per reply). The deck's simulated minutes belong to the simulated policy, not to this API.
- Clock gate budgets (ILLUSTRATIVE, clinician pending): heart_attack 45, stroke 45, injury 30, other 30. Gate fires when the minimum `time_slow_min` among eligible hospitals exceeds the budget. For `other` the gate never fires.

## GET /api/health
`{"status":"ok","version":"1","simulated_data":true}`

## GET /api/hospitals
```json
{"simulated": false, "hospitals": [{
  "id": "lilavati", "name": "Lilavati", "area": "Bandra", "owner": "Private",
  "lat": 19.05, "lon": 72.83, "mcgm_beds": 320,
  "services": {
    "er":     {"evidence": "stated",  "symbol": "●", "text": "24x7 emergency ..."},
    "trauma": {"evidence": "stated",  "symbol": "●", "text": "..."},
    "cath":   {"evidence": "partial", "symbol": "◐", "text": "..."},
    "neuro":  {"evidence": "partial", "symbol": "◐", "text": "..."}
  },
  "evidence_level": "string from registry csv",
  "source_urls": ["https://..."], "notes": "string"
}]}
```
`simulated` is false here: locations and rows are real, tagged by evidence. Hospital ids are slugs of the names in `backend/data/osrm_matrix.json` (`hospitals` list order is the matrix column order).

## GET /api/origins
`{"origins":[{"id":"o177","lat":19.23,"lon":72.85,"label":null}], "presets":[{"id":"shimpoli","label":"Shimpoli, Borivali","origin_id":"o177","note":"far hospital example"}, ...]}`
189 origins from the OSRM matrix, plus exactly 3 presets chosen from them (one far from capable hospitals: Shimpoli 19.23, 72.85; one central; one in the eastern suburbs).

## POST /api/match
Request `{"condition":"heart_attack","origin_id":"o177","period":"peak"}`
Response
```json
{"simulated": true,
 "request": {"condition":"heart_attack","origin_id":"o177","period":"peak"},
 "budget_min": 45,
 "clock_gate": {
   "fires": true,
   "reason": "Nearest capable hospital is about 73 min away in the slow case, over the 45 min budget",
   "slow_min_to_nearest_capable": 72.6,
   "stabilise_at": {"hospital_id":"bhagwati","name":"Bhagwati Hospital","time_typical_min":6.4,"emergency_evidence":"not_found","time_saved_min":66.2},
   "transfer_to": {"hospital_id":"lilavati","name":"Lilavati"},
   "advice": "Stabilise first at the nearest emergency department, send a pre-alert for transfer. Dispatcher decides. Budget is illustrative, not clinician reviewed."
 },
 "results": [{
   "rank": 1, "hospital_id": "lilavati", "name": "Lilavati", "area": "Bandra", "owner": "Private",
   "eligible": true, "gate_reason": "Registry claims this service (prior 0.50 or more)",
   "evidence": "partial", "symbol": "◐", "belief": 0.50,
   "time_typical_min": 53.8, "time_slow_min": 72.6, "within_budget": false,
   "expected_min": 63.4, "learned": false
 }],
 "excluded": [{"hospital_id":"jj","name":"JJ Hospital","reason":"No registry claim for this service (prior 0.15)"}]}
```
`results` are eligible hospitals (static registry prior >= 0.5) ranked by `expected_min`, a simplified port of the simulation chooser: `expected_min = time_typical_min + (1 - pok) * (R + ALT)` with `pok = belief * availability_prior`, R = 4 (reply wait), ALT = 12, so the penalty weight is 16. `availability_prior` is internal and not in the response: 0.80 for private hospitals (fortis, lilavati, hinduja), 0.45 for municipal with `mcgm_beds` >= 1000, 0.65 for other municipal. `belief` is the registry prior moved by the ledger. `excluded` lists hospitals gated out by prior, with the reason (prior, never learned belief). If the gate fires, `results` still lists the capable hospitals and the clock gate block carries the advice.

Clock gate rules:
- `slow_min_to_nearest_capable` is the minimum `time_slow_min` among eligible hospitals; `fires` is true when it exceeds `budget_min`.
- `transfer_to` is rank 1 (best `expected_min`) when the gate fires, otherwise null.
- `stabilise_at` is the nearest hospital by typical time with an emergency prior >= 0.5, only if that hospital is NOT itself eligible for the condition. If the nearest emergency department is itself capable (or none qualifies), or the gate does not fire, `stabilise_at` is null and `advice` reads "Go direct. The nearest emergency department can also treat this case." plus the illustrative budget caveat (when the gate fires). `stabilise_at.time_saved_min` = slow time to `transfer_to` minus typical time to `stabilise_at`, one decimal, never negative.
- Condition `other`: never fires. `fires` false, `reason` "No clock gate for general emergencies.", `stabilise_at` and `transfer_to` null.
- No eligible hospital: `results` empty, `fires` true, `transfer_to`, `stabilise_at` and `slow_min_to_nearest_capable` null, `advice` says no listed hospital has a registry claim for this service and to call the dispatcher.
- Nullable fields: `slow_min_to_nearest_capable` (number or null), `stabilise_at` (object or null), `transfer_to` (object or null).

## POST /api/prealerts
Request `{"hospital_id":"lilavati","condition":"heart_attack","age_band":"50-64","eta_min":54,"origin_id":"o177"}`
Response `201 {"id":"pa_tq9qt2vb6","status":"pending","hospital_id":"lilavati","condition":"heart_attack","age_band":"50-64","eta_min":54,"created_at":"ISO","simulated":true}`
No name, phone, address or free text note is accepted or stored. Unknown fields (including `note`) are rejected with 400. `id` is an opaque string (`pa_` plus base36 epoch seconds plus 3 random characters), unique across server restarts; do not parse it.

## GET /api/prealerts?hospital=lilavati[&status=pending]
`{"prealerts":[ ...same object..., "reply": null | {"decision":"accept","at":"ISO"} ]}`

## POST /api/prealerts/{id}/reply
Request `{"decision":"accept"}` or `{"decision":"decline"}`
Response `{"prealert":{...,"status":"accepted"}, "ledger":{"hospital_id":"lilavati","service":"cath","belief_before":0.50,"belief_after":0.60,"n":1,"accepts":1,"declines":0}}`
A decline lowers that hospital's belief for the condition's service, an accept raises it (see ledger rule). A second reply to the same alert returns 409.

## GET /api/ledger
`{"simulated": true, "params":{"n0":4,"decay":0.998}, "entries":[{"hospital_id":"lilavati","name":"Lilavati","service":"cath","prior":0.50,"belief":0.60,"accepts":1,"declines":0,"n":1}]}`
Ledger rule (from the simulation): belief = (n0 * prior + S) / (n0 + N), where S is the decayed sum of accepts and N the decayed count of replies, both multiplied by `decay` per new reply anywhere. Starts empty (belief = prior).

## POST /api/ledger/reset
`{"status":"reset"}`. Demo helper so a presenter can restart the story. Unauthenticated on purpose for the demo; it must not exist in a production deployment.

## GET /api/simulation/summary
```json
{"simulated": true, "label": "Simulated results, not a prediction",
 "policies": [{"key":"b0","label":"B0 nearest hospital","mean_min":52.3,"p90_min":110.8}],
 "learning_curve": [{"reporting":0,"mean_min":25.05}],
 "edge": [{"window":"peak hours","condition":"heart attack (cath lab)","capable_over_45min_pct":14.3}],
 "assumptions": ["Hospitals are full 20 to 55% of the time", "..."]}
```
Built from `backend/data/sim/*.csv` and `summary.json`; never recomputed at request time.

## Errors
`{"error":{"code":"bad_request|not_found|conflict|server","message":"human text","fields":{"field":"problem"}}}`

## Offline and cold start
The mobile app bundles `registry.json` (a copy of `/api/hospitals`) and `simulation.json`, so the Evidence tab renders with the server asleep. Home shows a quiet "Waking the server" state while `/api/health` retries.

## Fixed ids and mappings
- Hospital ids, in matrix column order: `jj` (JJ Hospital), `kem` (KEM Hospital), `sion` (Lokmanya Tilak (Sion)), `cooper` (Dr R N Cooper), `hbt` (HBT Trauma Care), `bhagwati` (Bhagwati Hospital), `rajawadi` (Rajawadi), `fortis` (Fortis Mulund), `lilavati` (Lilavati), `hinduja` (Hinduja). Origin ids are `o000` to `o188` in `osrm_matrix.json` `origins` order.
- Evidence per service is the `SYM` table in `backend/data/sim/ashwini_sim_reference.py` (Y=stated, P=partial, N=not_found). The service `text` is the matching cell of `backend/data/registry.csv` (columns emergency_24x7, trauma, cath_lab, neurosurgery; icu is not a matching service).
- Hospital coordinates come from `backend/data/hospital_coords.json` (keys are the matrix names) or `hosp_xy` in the matrix.
- App-side primitives and screen exports are fixed in the agent briefs (`src/shared/theme`, `src/shared/ui`, `src/features/*/index.ts`).
