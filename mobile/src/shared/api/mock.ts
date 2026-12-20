// Offline adapter used when EXPO_PUBLIC_USE_MOCK=1. Mirrors the contract using bundled data.
// Travel times come from the bundled OSRM matrix; everything else follows the contract rules.
import registryJson from './bundled/registry.json';
import simulationJson from './bundled/simulation.json';
import originsJson from './bundled/origins.json';
import type {
  Condition,
  Decision,
  Evidence,
  Excluded,
  Hospital,
  LedgerEntry,
  LedgerResponse,
  MatchRequest,
  MatchResponse,
  ClockGate,
  Conditions,
  DutyRequest,
  DutyStatus,
  MatchResult,
  Period,
  Prealert,
  PrealertRequest,
  ReplyResponse,
  ServiceKey,
  SimulationSummary,
} from './types';
import { ApiError } from './errors';

const origins = originsJson as unknown as {
  origins: { id: string; lat: number; lon: number; label: string | null }[];
  presets: { id: string; label: string; origin_id: string; note: string }[];
  times_min: number[][];
  hosp_times_min: number[][];
  hospital_ids: string[];
};
// The offline mock has road times only for the hospitals in origins.json, so it lists just those.
const registry = {
  hospitals: (registryJson as unknown as { hospitals: Hospital[] }).hospitals.filter((h) => origins.hospital_ids.includes(h.id)),
};

const SERVICE_FOR: Record<Condition, ServiceKey> = {
  heart_attack: 'cath',
  stroke: 'neuro',
  injury: 'trauma',
  other: 'er',
};
const BUDGET: Record<Condition, number> = { heart_attack: 45, stroke: 45, injury: 30, other: 30 };
const MULT: Record<Period, number> = { peak: 2.2, day: 1.5, night: 1.0 };
const PRIOR_ER: Record<Evidence, number> = { stated: 0.95, partial: 0.8, not_found: 0.6 };
const PRIOR_SP: Record<Evidence, number> = { stated: 0.9, partial: 0.5, not_found: 0.15 };
const N0 = 4;
const DECAY = 0.998;
const PENALTY = 16;

const wait = (ms = 250) => new Promise<void>((r) => setTimeout(r, ms));
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

interface Tally {
  s: number;
  n: number;
  accepts: number;
  declines: number;
}
let tallies: Record<string, Tally> = {};
let prealerts: Prealert[] = [];
let counter = 0;

const key = (hid: string, svc: ServiceKey) => `${hid}:${svc}`;
const prior = (h: Hospital, svc: ServiceKey) =>
  (svc === 'er' ? PRIOR_ER : PRIOR_SP)[h.services[svc].evidence];
// Availability prior, simulated. Private (owner column) 0.80; big municipal 0.45; other municipal 0.65.
function availPrior(h: Hospital): number {
  if (h.owner === 'Private') return 0.8;
  return h.mcgm_beds >= 1000 ? 0.45 : 0.65;
}
function belief(h: Hospital, svc: ServiceKey): number {
  const t = tallies[key(h.id, svc)];
  if (!t) return prior(h, svc);
  return (N0 * prior(h, svc) + t.s) / (N0 + t.n);
}

async function health() {
  await wait(100);
  return { status: 'ok' as const, version: '1', simulated_data: true };
}
async function getHospitals() {
  await wait();
  return { simulated: false, hospitals: registry.hospitals };
}
async function getOrigins() {
  await wait();
  return { origins: origins.origins, presets: origins.presets };
}

async function match(req: MatchRequest): Promise<MatchResponse> {
  await wait(500);
  const oi = origins.origins.findIndex((o) => o.id === req.origin_id);
  const fi = registry.hospitals.findIndex((h) => h.id === req.from_hospital_id);
  if (req.from_hospital_id ? fi < 0 : oi < 0) {
    throw new ApiError('bad_request', 'Unknown place', 400, { origin_id: 'unknown origin' });
  }
  const times = req.from_hospital_id ? origins.hosp_times_min[fi] : origins.times_min[oi];
  const svc = SERVICE_FOR[req.condition];
  const budget = BUDGET[req.condition];
  const rows = registry.hospitals.map((h, i) => {
    const typical = round1(times[i] * MULT[req.period]);
    return { h, typical, slow: round1(typical * 1.35), b: belief(h, svc), p0: prior(h, svc) };
  }).filter((r) => r.h.id !== req.from_hospital_id);
  // Gate uses the static registry prior only. Learned belief never excludes a hospital.
  const eligible = rows.filter((r) => r.p0 >= 0.5);
  const excluded: Excluded[] = rows
    .filter((r) => r.p0 < 0.5)
    .map((r) => ({
      hospital_id: r.h.id,
      name: r.h.name,
      reason: `No registry claim for this service (prior ${r.p0.toFixed(2)})`,
    }));
  const results: MatchResult[] = eligible
    .map((r) => ({ ...r, expected: round1(r.typical + (1 - r.b * availPrior(r.h)) * PENALTY) }))
    .sort((a, b) => a.expected - b.expected)
    .map((r, idx) => ({
      rank: idx + 1,
      hospital_id: r.h.id,
      name: r.h.name,
      area: r.h.area,
      owner: r.h.owner,
      eligible: true,
      gate_reason: 'Registry claims this service',
      evidence: r.h.services[svc].evidence,
      symbol: r.h.services[svc].symbol,
      belief: round2(r.b),
      time_typical_min: r.typical,
      time_slow_min: r.slow,
      within_budget: r.slow <= budget,
      expected_min: r.expected,
      learned: !!tallies[key(r.h.id, svc)],
    }));

  const nearestCapable = [...eligible].sort((a, b) => a.slow - b.slow)[0] ?? null;
  const slowMin = nearestCapable ? nearestCapable.slow : null;
  const fires = req.condition !== 'other' && (nearestCapable === null || nearestCapable.slow > budget);
  // Stabilise-first rules, same as backend matching/service.py: the ER must be confirmed (stated or partial evidence),
  // not itself eligible, and stabilising must save at least 15 min or the ER must be within a third of the transfer time.
  const eligibleIds = new Set(eligible.map((r) => r.h.id));
  const topRow = results[0] ?? null;
  const transferSlow = topRow ? topRow.time_slow_min : 0;
  let er: (typeof rows)[number] | null = null;
  let stabStatus: ClockGate['stabilise_status'] = 'not_needed';
  if (fires && nearestCapable) {
    const confirmed = [...rows].filter((r) => prior(r.h, 'er') >= 0.8).sort((a, b) => a.typical - b.typical);
    const nearestEr = confirmed[0] ?? null;
    if (!nearestEr) stabStatus = 'no_confirmed_er';
    else if (eligibleIds.has(nearestEr.h.id)) stabStatus = 'nearest_er_is_capable';
    else {
      const saved = Math.max(0, transferSlow - nearestEr.typical);
      if (saved < 15 && nearestEr.typical > transferSlow / 3) stabStatus = 'too_far';
      else {
        stabStatus = 'ok';
        er = nearestEr;
      }
    }
  } else if (fires) stabStatus = 'none';
  const CAVEAT = 'Budget is illustrative, not clinician reviewed.';
  let reason: string;
  let advice: string;
  if (!fires) {
    reason = 'A capable hospital is within the illustrative budget';
    advice = 'Go directly to the top ranked hospital and send a pre-alert. Dispatcher decides. ' + CAVEAT;
  } else if (!nearestCapable) {
    reason = 'No listed hospital has a registry claim for this service';
    advice = 'No listed hospital has a registry claim for this service. Call the dispatcher. ' + CAVEAT;
  } else {
    reason = `Nearest capable hospital is about ${Math.round(nearestCapable.slow)} min away in the slow case, over the ${budget} min budget`;
    advice =
      stabStatus === 'ok'
        ? 'Stabilise first at the nearest emergency department, send a pre-alert for transfer. Dispatcher decides. ' + CAVEAT
        : stabStatus === 'nearest_er_is_capable'
          ? 'Go direct. The nearest emergency department can also treat this case. ' + CAVEAT
          : stabStatus === 'no_confirmed_er'
            ? 'Go direct and call the dispatcher. No emergency department with confirmed evidence is close enough to stabilise first. ' + CAVEAT
            : 'Go direct and call the dispatcher. The nearest confirmed emergency department saves too little time to stabilise first. ' + CAVEAT;
  }
  return {
    simulated: true,
    request: req,
    budget_min: budget,
    clock_gate: {
      fires,
      reason,
      slow_min_to_nearest_capable: slowMin,
      stabilise_at: er
        ? {
            hospital_id: er.h.id,
            name: er.h.name,
            time_typical_min: er.typical,
            emergency_evidence: er.h.services.er.evidence,
            time_saved_min: round1(Math.max(0, transferSlow - er.typical)),
          }
        : null,
      stabilise_status: stabStatus,
      transfer_to: topRow && fires ? { hospital_id: topRow.hospital_id, name: topRow.name } : null,
      advice,
    },
    results,
    excluded,
    flood_mode: req.flood === 'on',
  };
}

let duty: (DutyRequest & { at: number })[] = [];

async function getConditions(): Promise<Conditions> {
  await wait(100);
  return { period: 'peak', rain_mm_h: null, flood_mode: false, source: 'Open-Meteo' };
}

async function getDuty(hospital: string): Promise<{ statuses: DutyStatus[] }> {
  await wait(100);
  const statuses = duty
    .filter((d) => d.hospital_id === hospital)
    .map((d) => ({ service: d.service, available: d.available, minutes_old: Math.floor((Date.now() - d.at) / 60000) }))
    .filter((d) => d.minutes_old < 120);
  return { statuses };
}

async function setDuty(body: DutyRequest) {
  await wait(100);
  duty = [...duty.filter((d) => d.hospital_id !== body.hospital_id || d.service !== body.service), { ...body, at: Date.now() }];
  return {};
}

async function cancelPrealert(id: string): Promise<Prealert> {
  await wait(100);
  const p = prealerts.find((x) => x.id === id);
  if (!p) throw new ApiError('not_found', 'Pre-alert not found', 404);
  if (p.status !== 'pending' && p.status !== 'accepted') throw new ApiError('conflict', 'This pre-alert is already closed', 409);
  const updated: Prealert = { ...p, status: 'cancelled' };
  prealerts = prealerts.map((x) => (x.id === id ? updated : x));
  return updated;
}

async function updateEta(id: string, etaMin: number): Promise<Prealert> {
  await wait(100);
  const p = prealerts.find((x) => x.id === id);
  if (!p) throw new ApiError('not_found', 'Pre-alert not found', 404);
  if (p.status === 'declined' || p.status === 'cancelled') throw new ApiError('conflict', 'This pre-alert is closed', 409);
  const updated = { ...p, eta_min: etaMin, eta_updated_at: new Date().toISOString() };
  prealerts = prealerts.map((x) => (x.id === id ? updated : x));
  return updated;
}

async function createPrealert(body: PrealertRequest): Promise<Prealert> {
  await wait();
  counter += 1;
  const p: Prealert = {
    id: `pa_${String(counter).padStart(6, '0')}`,
    status: 'pending',
    hospital_id: body.hospital_id,
    condition: body.condition,
    age_band: body.age_band,
    eta_min: body.eta_min,
    created_at: new Date().toISOString(),
    simulated: true,
    reply: null,
    reason: body.reason ?? null,
    sent_to_many: body.sent_to_many === true,
  };
  prealerts = [p, ...prealerts];
  return p;
}

async function listPrealerts(hospital: string, status?: string) {
  await wait(150);
  return {
    prealerts: prealerts.filter((p) => p.hospital_id === hospital && (!status || p.status === status)),
  };
}

async function getPrealert(hospital: string, id: string): Promise<Prealert> {
  await wait(150);
  const found = prealerts.find((p) => p.hospital_id === hospital && p.id === id);
  if (!found) throw new ApiError('not_found', 'Pre-alert not found', 404);
  return found;
}

async function replyPrealert(id: string, decision: Decision): Promise<ReplyResponse> {
  await wait();
  const p = prealerts.find((x) => x.id === id);
  if (!p) throw new ApiError('not_found', 'Pre-alert not found', 404);
  if (p.status !== 'pending') throw new ApiError('conflict', 'This pre-alert has already been answered', 409);
  const h = registry.hospitals.find((x) => x.id === p.hospital_id)!;
  const svc = SERVICE_FOR[p.condition];
  const before = belief(h, svc);
  for (const t of Object.values(tallies)) {
    t.s *= DECAY;
    t.n *= DECAY;
  }
  const k = key(h.id, svc);
  const t = tallies[k] ?? { s: 0, n: 0, accepts: 0, declines: 0 };
  t.n += 1;
  if (decision === 'accept') {
    t.s += 1;
    t.accepts += 1;
  } else t.declines += 1;
  tallies[k] = t;
  const updated: Prealert = {
    ...p,
    status: decision === 'accept' ? 'accepted' : 'declined',
    reply: { decision, at: new Date().toISOString() },
  };
  prealerts = prealerts.map((x) => (x.id === id ? updated : x));
  return {
    prealert: updated,
    ledger: {
      hospital_id: h.id,
      service: svc,
      belief_before: round2(before),
      belief_after: round2(belief(h, svc)),
      n: t.accepts + t.declines,
      accepts: t.accepts,
      declines: t.declines,
    },
  };
}

async function getLedger(): Promise<LedgerResponse> {
  await wait(150);
  const entries: LedgerEntry[] = Object.entries(tallies).map(([k, t]) => {
    const [hid, svc] = k.split(':') as [string, ServiceKey];
    const h = registry.hospitals.find((x) => x.id === hid)!;
    return {
      hospital_id: hid,
      name: h.name,
      service: svc,
      prior: prior(h, svc),
      belief: round2(belief(h, svc)),
      accepts: t.accepts,
      declines: t.declines,
      n: t.accepts + t.declines,
    };
  });
  return { simulated: true, params: { n0: N0, decay: DECAY }, entries };
}

async function resetLedger() {
  await wait(150);
  tallies = {};
  prealerts = [];
  return { status: 'reset' };
}

async function getSimulationSummary(): Promise<SimulationSummary> {
  await wait();
  return simulationJson as unknown as SimulationSummary;
}

export const mockApi = {
  health,
  getHospitals,
  getOrigins,
  match,
  createPrealert,
  listPrealerts,
  getPrealert,
  replyPrealert,
  getLedger,
  resetLedger,
  getSimulationSummary,
  getConditions,
  getDuty,
  setDuty,
  updateEta,
  cancelPrealert,
};
