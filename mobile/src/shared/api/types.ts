// Types copied from docs/api-contract.md (v1). Change only through the contract.
export type Condition = 'heart_attack' | 'stroke' | 'injury' | 'other';
export type Period = 'peak' | 'day' | 'night';
export type Evidence = 'stated' | 'partial' | 'not_found';
export type ServiceKey = 'er' | 'trauma' | 'cath' | 'neuro';
export type AgeBand = '0-17' | '18-34' | '35-49' | '50-64' | '65+';

export interface Health {
  status: 'ok';
  version: string;
  simulated_data: boolean;
}

export interface ServiceEntry {
  evidence: Evidence;
  symbol: string;
  text: string;
}

export interface Hospital {
  id: string;
  name: string;
  area: string;
  owner: string;
  lat: number;
  lon: number;
  mcgm_beds: number;
  services: Record<ServiceKey, ServiceEntry>;
  evidence_level: string;
  source_urls: string[];
  notes: string;
}

export interface HospitalsResponse {
  simulated: boolean;
  hospitals: Hospital[];
}

export interface Origin {
  id: string;
  lat: number;
  lon: number;
  label: string | null;
}

export interface OriginPreset {
  id: string;
  label: string;
  origin_id: string;
  note: string;
}

export interface OriginsResponse {
  origins: Origin[];
  presets: OriginPreset[];
}

export interface MatchRequest {
  condition: Condition;
  /** Exactly one of origin_id and from_hospital_id says where the ambulance is. */
  origin_id?: string;
  from_hospital_id?: string;
  period: Period;
  flood?: FloodSetting;
}

export type FloodSetting = 'auto' | 'on' | 'off';

export interface Conditions {
  period: Period;
  rain_mm_h: number | null;
  flood_mode: boolean;
  source: string;
}

export type DutyService = 'cath' | 'neuro' | 'trauma' | 'er';

export interface DutyStatus {
  service: DutyService;
  available: boolean;
  minutes_old: number;
}

export interface DutyRequest {
  hospital_id: string;
  service: DutyService;
  available: boolean;
}

export interface ClockGate {
  fires: boolean;
  reason: string;
  slow_min_to_nearest_capable: number | null;
  stabilise_at: {
    hospital_id: string;
    name: string;
    time_typical_min: number;
    emergency_evidence: Evidence;
    time_saved_min?: number | null;
  } | null;
  stabilise_status: 'ok' | 'nearest_er_is_capable' | 'no_confirmed_er' | 'too_far' | 'not_needed' | 'none';
  transfer_to: { hospital_id: string; name: string } | null;
  advice: string;
}

export interface MatchResult {
  rank: number;
  hospital_id: string;
  name: string;
  area: string;
  owner: string;
  eligible: boolean;
  gate_reason: string;
  evidence: Evidence;
  symbol: string;
  belief: number;
  time_typical_min: number;
  time_slow_min: number;
  within_budget: boolean;
  expected_min: number;
  learned: boolean;
  flood?: { state: 'clear' | 'detour' | 'flooded_no_detour'; zones: string[] } | null;
  slow_roads?: string[];
  specialist?: 'on_duty' | 'off_duty' | null;
}

export interface Excluded {
  hospital_id: string;
  name: string;
  reason: string;
}

export interface MoreCapable {
  hospital_id: string;
  name: string;
  rank: number;
  off_duty: boolean;
}

export interface MatchResponse {
  simulated: boolean;
  request: MatchRequest;
  budget_min: number;
  clock_gate: ClockGate;
  results: MatchResult[];
  /** Hospitals that can also treat the case, ranked below the listed ones. */
  more?: MoreCapable[];
  excluded: Excluded[];
  flood_mode?: boolean;
}

export interface PrealertRequest {
  hospital_id: string;
  condition: Condition;
  age_band: AgeBand;
  eta_min: number;
  origin_id?: string;
  reason?: PrealertReason;
  sent_to_many?: boolean;
}

export type PrealertReason = 'patient_choice' | 'own_hospital' | 'cost' | 'crew_judgement';

export type PrealertStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface Prealert {
  id: string;
  status: PrealertStatus;
  hospital_id: string;
  condition: Condition;
  age_band: AgeBand;
  eta_min: number;
  created_at: string;
  simulated: boolean;
  reply?: { decision: 'accept' | 'decline'; at: string } | null;
  eta_updated_at?: string | null;
  reason?: PrealertReason | null;
  sent_to_many?: boolean;
}

export type Decision = 'accept' | 'decline';

export interface LedgerChange {
  hospital_id: string;
  service: ServiceKey;
  belief_before: number;
  belief_after: number;
  n: number;
  accepts: number;
  declines: number;
}

export interface ReplyResponse {
  prealert: Prealert;
  ledger: LedgerChange;
}

export interface LedgerEntry {
  hospital_id: string;
  name: string;
  service: ServiceKey;
  prior: number;
  belief: number;
  accepts: number;
  declines: number;
  n: number;
}

export interface LedgerResponse {
  simulated: boolean;
  params: { n0: number; decay: number };
  entries: LedgerEntry[];
}

export interface SimulationSummary {
  simulated: boolean;
  label: string;
  policies: { key: string; label: string; mean_min: number; p90_min: number }[];
  learning_curve: { reporting: number; mean_min: number }[];
  edge: { window: string; condition: string; capable_over_45min_pct: number }[];
  assumptions: string[];
}

export interface ApiErrorBody {
  error: {
    code: 'bad_request' | 'not_found' | 'conflict' | 'server' | 'timeout' | 'network' | 'config';
    message: string;
    fields?: Record<string, string>;
  };
}
