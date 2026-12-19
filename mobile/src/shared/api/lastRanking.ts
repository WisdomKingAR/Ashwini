// The last good ranking for each kind of case, shown when the server cannot be reached.
// Memory only: it is lost when the app is closed, because saving it on the phone needs a native module.
import { ApiError } from './errors';
import type { Condition, MatchResponse } from './types';

export type SavedRanking = { match: MatchResponse; at: number };

// Kept per condition so a list made for one kind of case is never shown for another.
const saved: Partial<Record<Condition, SavedRanking>> = {};

export const saveRanking = (match: MatchResponse) => {
  saved[match.request.condition] = { match, at: Date.now() };
};

/** The saved list for this condition, without the hospital the ambulance is now standing at. */
export const savedRanking = (condition: Condition, atHospitalId?: string | null): SavedRanking | null => {
  const s = saved[condition];
  if (!s) return null;
  return { ...s, match: { ...s.match, results: s.match.results.filter((r) => r.hospital_id !== atHospitalId) } };
};

/** True when the request never got an answer from the app server (no signal, timeout, gateway or cold start). */
export const isUnreachable = (e: unknown) =>
  e instanceof ApiError && (e.code === 'network' || e.code === 'timeout' || e.status >= 502);
