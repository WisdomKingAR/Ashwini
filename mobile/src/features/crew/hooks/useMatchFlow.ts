import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelPrealert,
  createPrealert,
  getPrealert,
  isUnreachable,
  replyPrealert,
  savedRanking,
  saveRanking,
  ApiError,
  match as apiMatch,
  type AgeBand,
  type Condition,
  type FloodSetting,
  type MatchResponse,
  type MatchResult,
  type Period,
  type PrealertReason,
} from '@/shared/api';
import { setLastAlertHospital } from '@/shared/api/lastAlert';
import type { ReplyState, SendState } from '../types';

// 45 seconds real time stands for 4 simulated minutes without a reply. A late reply still counts.
const POLL_MS = 3000;
const NO_REPLY_MS = 45000;

const isOpen = (s: ReplyState) => s === 'waiting' || s === 'no_reply';
/** Still asking or agreed: the hospital may be getting ready. */
const isLive = (s: ReplyState) => isOpen(s) || s === 'accepted';
const CANCEL_RETRY_MS = 5000;
const CANCEL_TRIES = 24;

/** Tell a hospital we are not coming. Tried again for about two minutes when there is no signal. */
function withdraw(id: string, tries = CANCEL_TRIES) {
  cancelPrealert(id).catch((e: unknown) => {
    const closed = e instanceof ApiError && (e.code === 'conflict' || e.code === 'not_found');
    if (!closed && tries > 1) setTimeout(() => withdraw(id, tries - 1), CANCEL_RETRY_MS);
  });
}

/** `stabilise` marks the first step emergency room, which does not compete with the destination hospital. */
type Tracked = { id: string; sentAt: number; state: ReplyState; etaMin: number; stabilise: boolean; rank: number };
type Sendable = Pick<MatchResult, 'hospital_id' | 'time_typical_min'> & { rank?: number };

export function useMatchFlow() {
  const [result, setResult] = useState<MatchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sendStates, setSendStates] = useState<Record<string, SendState>>({});
  const [replies, setReplies] = useState<Record<string, Tracked>>({});
  const [declinedIds, setDeclinedIds] = useState<string[]>([]);
  /** Set after a refusal at the door: the ambulance is now at this hospital. */
  const [fromHospitalId, setFromHospitalId] = useState<string | null>(null);
  /** Time the shown list was made, only when it is a saved one because the server could not be reached. */
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [refusalUnsaved, setRefusalUnsaved] = useState(false);
  const repliesRef = useRef(replies);
  repliesRef.current = replies;
  const generation = useRef(0);
  /** Changes only when the condition does, which is when earlier alerts are no longer about this case. */
  const caseNo = useRef(0);
  const caseCondition = useRef<Condition | null>(null);
  /** When a destination last accepted. A send that was still on its way then is withdrawn. */
  const destinationAt = useRef(0);

  const run = useCallback(
    async (condition: Condition, originId: string, period: Period, opts?: { rerank?: boolean; fromHospitalId?: string | null; flood?: FloodSetting }) => {
      generation.current += 1;
      const gen = generation.current;
      const from = opts?.fromHospitalId ?? null;
      setFromHospitalId(from);
      setSavedAt(null);
      setLoading(true);
      setError(null);
      // A re-rank keeps every reply. A new search keeps the live ones, so an alerted hospital is never forgotten,
      // unless the condition changed.
      if (opts?.rerank !== true) {
        const sameCase = caseCondition.current === condition;
        caseCondition.current = condition;
        if (!sameCase) caseNo.current += 1;
        setReplies((r) => (sameCase ? Object.fromEntries(Object.entries(r).filter(([, v]) => isLive(v.state))) : {}));
        setSendStates({});
        setDeclinedIds([]);
        setRefusalUnsaved(false);
      }
      try {
        const next = await apiMatch({
          condition,
          period,
          flood: opts?.flood ?? 'auto',
          ...(from ? { from_hospital_id: from } : { origin_id: originId }),
        });
        saveRanking(next);
        if (gen !== generation.current) return;
        setResult(next);
      } catch (e) {
        if (gen !== generation.current) return;
        const last = isUnreachable(e) ? savedRanking(condition, from) : null;
        setResult(last?.match ?? null);
        setSavedAt(last?.at ?? null);
        setError(last ? null : e instanceof Error ? e.message : 'Could not find hospitals.');
      } finally {
        if (gen === generation.current) setLoading(false);
      }
    },
    [],
  );

  const sendPrealert = useCallback(
    async (
      r: Sendable,
      condition: Condition,
      originId: string | undefined,
      ageBand: AgeBand,
      opts?: { reason?: PrealertReason; stabilise?: boolean; many?: boolean },
    ) => {
      const sentFor = caseNo.current;
      const startedAt = Date.now();
      // Sending again replaces the unanswered alert, so the hospital never holds two.
      const old = repliesRef.current[r.hospital_id];
      if (old && isOpen(old.state)) withdraw(old.id);
      setSendStates((s) => ({ ...s, [r.hospital_id]: 'sending' }));
      setReplies((rs) => {
        const { [r.hospital_id]: _gone, ...rest } = rs;
        return rest;
      });
      try {
        const created = await createPrealert({
          hospital_id: r.hospital_id,
          condition,
          age_band: ageBand,
          eta_min: Math.round(r.time_typical_min),
          origin_id: originId,
          reason: opts?.reason,
          sent_to_many: opts?.many === true,
        });
        if (sentFor !== caseNo.current) return withdraw(created.id);
        setLastAlertHospital(r.hospital_id);
        setSendStates((s) => ({ ...s, [r.hospital_id]: 'sent' }));
        const stabilise = opts?.stabilise === true;
        const tooLate = !stabilise && destinationAt.current >= startedAt;
        if (tooLate) withdraw(created.id);
        const tracked: Tracked = {
          id: created.id,
          sentAt: Date.now(),
          state: tooLate ? 'cancelled' : 'waiting',
          etaMin: Math.round(r.time_typical_min),
          stabilise,
          rank: r.rank ?? 0,
        };
        setReplies((rs) => ({ ...rs, [r.hospital_id]: tracked }));
      } catch {
        if (sentFor !== caseNo.current) return;
        setSendStates((s) => ({ ...s, [r.hospital_id]: 'error' }));
      }
    },
    [],
  );

  // Refused on arrival: rank again from this hospital at once. The decline is recorded alongside through the
  // normal pre-alert reply, so the hospital's record learns it. The crew never waits on that save.
  const refuse = useCallback(
    async (hospitalId: string, condition: Condition, originId: string, period: Period, ageBand: AgeBand, flood: FloodSetting) => {
      const accepted = repliesRef.current[hospitalId];
      if (accepted?.id) withdraw(accepted.id); // their inbox must not keep expecting us
      setReplies((rs) => ({
        ...rs,
        [hospitalId]: { ...(rs[hospitalId] ?? { id: '', sentAt: Date.now(), etaMin: 0, stabilise: false, rank: 0 }), state: 'declined' },
      }));
      setDeclinedIds((d) => (d.includes(hospitalId) ? d : [...d, hospitalId]));
      setRefusalUnsaved(false);
      run(condition, originId, period, { rerank: true, fromHospitalId: hospitalId, flood });
      const gen = generation.current;
      try {
        const created = await createPrealert({ hospital_id: hospitalId, condition, age_band: ageBand, eta_min: 0 });
        await replyPrealert(created.id, 'decline');
      } catch (e) {
        // A conflict means it already has an answer, so there is nothing left to record.
        const answered = e instanceof ApiError && e.code === 'conflict';
        if (!answered && gen === generation.current) setRefusalUnsaved(true);
      }
    },
    [run],
  );

  const waiting = Object.values(replies).some((v) => isOpen(v.state));

  // Poll pending replies every 3 seconds. Stops when none are pending or on unmount.
  // One destination at a time: when an alert turns accepted, every other live one of its kind is cancelled.
  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      const pending = Object.entries(repliesRef.current).filter(([, v]) => isOpen(v.state));
      const changes: { hospitalId: string; id: string; state: ReplyState; rank: number }[] = [];
      // Asked together, so the answers are one snapshot of who has accepted.
      const check = async ([hospitalId, tracked]: [string, Tracked]) => {
        let next: ReplyState = tracked.state;
        try {
          const p = await getPrealert(hospitalId, tracked.id);
          if (p.status !== 'pending') next = p.status;
        } catch {
          // Keep waiting; the time limit still applies.
        }
        if (next === 'waiting' && Date.now() - tracked.sentAt >= NO_REPLY_MS) next = 'no_reply';
        if (next !== tracked.state) changes.push({ hospitalId, id: tracked.id, state: next, rank: tracked.rank });
      };
      await Promise.all(pending.map(check));
      busy = false;
      if (stopped || changes.length === 0) return;

      const now = { ...repliesRef.current };
      const taken = new Set<boolean>();
      // Two accepts seen in the same check: the better ranked hospital wins.
      changes.sort((x, y) => x.rank - y.rank);
      for (const change of changes) {
        const current = now[change.hospitalId];
        if (current?.id !== change.id || !isOpen(current.state)) continue; // replaced or cancelled meanwhile
        now[change.hospitalId] = { ...current, state: change.state };
        if (change.state !== 'accepted' || taken.has(current.stabilise)) continue;
        taken.add(current.stabilise);
        if (!current.stabilise) destinationAt.current = Date.now();
        for (const [otherId, other] of Object.entries(now)) {
          if (otherId === change.hospitalId || other.stabilise !== current.stabilise || !isLive(other.state)) continue;
          withdraw(other.id);
          now[otherId] = { ...other, state: 'cancelled' };
        }
      }
      repliesRef.current = now;
      setReplies(now);
      const declined = changes.filter((c) => now[c.hospitalId]?.state === 'declined').map((c) => c.hospitalId);
      if (declined.length) setDeclinedIds((d) => [...d, ...declined.filter((id) => !d.includes(id))]);
    };
    const timer = setInterval(tick, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [waiting]);

  // Alerts that can still take a new arrival time: not yet declined.
  const openAlerts = Object.entries(replies)
    .filter(([, v]) => isLive(v.state))
    .map(([hospitalId, v]) => ({ hospitalId, id: v.id, etaMin: v.etaMin }));
  const setSentEta = useCallback((hospitalId: string, etaMin: number) => {
    setReplies((rs) => (rs[hospitalId] ? { ...rs, [hospitalId]: { ...rs[hospitalId], etaMin } } : rs));
  }, []);

  const destinationId = Object.entries(replies).find(([, v]) => v.state === 'accepted' && !v.stabilise)?.[0] ?? null;

  const replyStates: Record<string, ReplyState> = Object.fromEntries(Object.entries(replies).map(([k, v]) => [k, v.state]));

  return {
    result,
    loading,
    error,
    sendStates,
    replyStates,
    declinedIds,
    fromHospitalId,
    savedAt,
    refusalUnsaved,
    run,
    refuse,
    sendPrealert,
    openAlerts,
    setSentEta,
    destinationId,
  };
}
