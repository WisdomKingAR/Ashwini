import type {
  Decision,
  Health,
  HospitalsResponse,
  LedgerResponse,
  MatchRequest,
  MatchResponse,
  OriginsResponse,
  Prealert,
  PrealertRequest,
  ReplyResponse,
  SimulationSummary,
  ApiErrorBody,
  Conditions,
  DutyRequest,
  DutyStatus,
} from './types';
import { mockApi } from './mock';
import { ApiError } from './errors';

const API_URL_ENV = (process.env.EXPO_PUBLIC_API_URL || '').trim();
const USE_MOCK = process.env.EXPO_PUBLIC_USE_MOCK === '1';
const BASE_URL = (API_URL_ENV || (__DEV__ ? 'http://localhost:8000' : '')).replace(/\/$/, '');
// True in a release build with no API address and no mock mode. Requests then throw code 'config'.
export const apiConfigMissing = !USE_MOCK && BASE_URL === '';
const TIMEOUT_MS = 15000;

export { ApiError };

async function request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  if (apiConfigMissing) {
    throw new ApiError('config', 'API address is not set in this build', 0);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE_URL}/api${path}`, {
      method: init?.method ?? 'GET',
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: unknown = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        throw new ApiError(
          'server',
          res.ok
            ? 'The server sent a reply the app could not read. Try again in a moment.'
            : `The server is not ready (${res.status}). It may be waking up. Try again in a moment.`,
          res.status,
        );
      }
    }
    if (!res.ok) {
      const body = json as ApiErrorBody | null;
      throw new ApiError(
        body?.error?.code ?? 'server',
        body?.error?.message ?? `Request failed (${res.status})`,
        res.status,
        body?.error?.fields,
      );
    }
    return json as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof Error && e.name === 'AbortError') {
      throw new ApiError('timeout', 'The server took too long to answer.', 0);
    }
    throw new ApiError('network', 'Could not reach the server.', 0);
  } finally {
    clearTimeout(timer);
  }
}

const live = {
  health: () => request<Health>('/health'),
  getHospitals: () => request<HospitalsResponse>('/hospitals'),
  getOrigins: () => request<OriginsResponse>('/origins'),
  match: (body: MatchRequest) => request<MatchResponse>('/match', { method: 'POST', body }),
  createPrealert: (body: PrealertRequest) => request<Prealert>('/prealerts', { method: 'POST', body }),
  listPrealerts: (hospital: string, status?: string) =>
    request<{ prealerts: Prealert[] }>(
      `/prealerts?hospital=${encodeURIComponent(hospital)}${status ? `&status=${status}` : ''}`,
    ),
  // The backend has no single-prealert read; look it up in the hospital's list (GET /prealerts?hospital=).
  getPrealert: async (hospital: string, id: string): Promise<Prealert> => {
    const res = await request<{ prealerts: Prealert[] }>(`/prealerts?hospital=${encodeURIComponent(hospital)}`);
    const found = res.prealerts.find((p) => p.id === id);
    if (!found) throw new ApiError('not_found', 'Pre-alert not found', 404);
    return found;
  },
  replyPrealert: (id: string, decision: Decision) =>
    request<ReplyResponse>(`/prealerts/${encodeURIComponent(id)}/reply`, { method: 'POST', body: { decision } }),
  getLedger: () => request<LedgerResponse>('/ledger'),
  resetLedger: () => request<{ status: string }>('/ledger/reset', { method: 'POST', body: {} }),
  getSimulationSummary: () => request<SimulationSummary>('/simulation/summary'),
  getConditions: () => request<Conditions>('/conditions'),
  getDuty: (hospital: string) => request<{ statuses: DutyStatus[] }>(`/duty?hospital_id=${encodeURIComponent(hospital)}`),
  setDuty: (body: DutyRequest) => request<unknown>('/duty', { method: 'POST', body }),
  cancelPrealert: (id: string) =>
    request<Prealert>(`/prealerts/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: {} }),
  updateEta: (id: string, etaMin: number) =>
    request<Prealert>(`/prealerts/${encodeURIComponent(id)}/eta`, { method: 'POST', body: { eta_min: etaMin } }),
};

export const isMockMode = USE_MOCK;
const impl: typeof live = USE_MOCK ? mockApi : live;

export const health = impl.health;
export const getHospitals = impl.getHospitals;
export const getOrigins = impl.getOrigins;
export const match = impl.match;
export const createPrealert = impl.createPrealert;
export const listPrealerts = impl.listPrealerts;
export const getPrealert = impl.getPrealert;
export const replyPrealert = impl.replyPrealert;
export const getLedger = impl.getLedger;
export const resetLedger = impl.resetLedger;
export const getSimulationSummary = impl.getSimulationSummary;
export const getConditions = impl.getConditions;
export const getDuty = impl.getDuty;
export const setDuty = impl.setDuty;
export const updateEta = impl.updateEta;
export const cancelPrealert = impl.cancelPrealert;
