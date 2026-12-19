import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createPrealert,
  getPrealert,
  match as apiMatch,
  type AgeBand,
  type Condition,
  type MatchResponse,
  type MatchResult,
  type Period,
} from '@/shared/api';
import { setLastAlertHospital } from '@/shared/api/lastAlert';
import type { ReplyState, SendState } from '../types';

// 45 seconds real time stands for 4 simulated minutes without a reply. A late reply still counts.
const POLL_MS = 3000;
const NO_REPLY_MS = 45000;

const isOpen = (s: ReplyState) => s === 'waiting' || s === 'no_reply';

type Tracked = { id: string; sentAt: number; state: ReplyState };
type Sendable = Pick<MatchResult, 'hospital_id' | 'time_typical_min'>;

export function useMatchFlow() {
  const [result, setResult] = useState<MatchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sendStates, setSendStates] = useState<Record<string, SendState>>({});
  const [replies, setReplies] = useState<Record<string, Tracked>>({});
  const [declinedIds, setDeclinedIds] = useState<string[]>([]);
  const repliesRef = useRef(replies);
  repliesRef.current = replies;
  const generation = useRef(0);

  const run = useCallback(
    async (condition: Condition, originId: string, period: Period, opts?: { rerank?: boolean }) => {
      generation.current += 1;
      const keepDeclined = opts?.rerank === true;
      setLoading(true);
      setError(null);
      // A re-rank keeps the declined replies; a new search clears everything.
      setReplies((r) => (keepDeclined ? Object.fromEntries(Object.entries(r).filter(([, v]) => v.state === 'declined')) : {}));
      setSendStates((s) =>
        keepDeclined ? Object.fromEntries(Object.entries(s).filter(([id]) => repliesRef.current[id]?.state === 'declined')) : {},
      );
      if (!keepDeclined) setDeclinedIds([]);
      try {
        setResult(await apiMatch({ condition, origin_id: originId, period }));
      } catch (e) {
        setResult(null);
        setError(e instanceof Error ? e.message : 'Could not find hospitals.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const sendPrealert = useCallback(
    async (r: Sendable, condition: Condition, originId: string, ageBand: AgeBand) => {
      const gen = generation.current;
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
        });
        if (gen !== generation.current) return;
        setLastAlertHospital(r.hospital_id);
        setSendStates((s) => ({ ...s, [r.hospital_id]: 'sent' }));
        setReplies((rs) => ({ ...rs, [r.hospital_id]: { id: created.id, sentAt: Date.now(), state: 'waiting' } }));
      } catch {
        if (gen !== generation.current) return;
        setSendStates((s) => ({ ...s, [r.hospital_id]: 'error' }));
      }
    },
    [],
  );

  const waiting = Object.values(replies).some((v) => isOpen(v.state));

  // Poll pending replies every 3 seconds. Stops when none are pending, on unmount, or on a new search.
  useEffect(() => {
    if (!waiting) return;
    const gen = generation.current;
    const tick = async () => {
      const pending = Object.entries(repliesRef.current).filter(([, v]) => isOpen(v.state));
      for (const [hospitalId, tracked] of pending) {
        let next: ReplyState = tracked.state;
        try {
          const p = await getPrealert(hospitalId, tracked.id);
          if (p.status === 'accepted') next = 'accepted';
          else if (p.status === 'declined') next = 'declined';
        } catch {
          // Keep waiting; the time limit still applies.
        }
        if (next === 'waiting' && Date.now() - tracked.sentAt >= NO_REPLY_MS) next = 'no_reply';
        if (gen !== generation.current) return;
        if (next === tracked.state) continue;
        setReplies((rs) =>
          rs[hospitalId]?.id === tracked.id && rs[hospitalId].state === tracked.state
            ? { ...rs, [hospitalId]: { ...tracked, state: next } }
            : rs,
        );
        if (next === 'declined') setDeclinedIds((d) => (d.includes(hospitalId) ? d : [...d, hospitalId]));
      }
    };
    const timer = setInterval(tick, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, result]);

  const replyStates: Record<string, ReplyState> = Object.fromEntries(Object.entries(replies).map(([k, v]) => [k, v.state]));

  return { result, loading, error, sendStates, replyStates, declinedIds, run, sendPrealert };
}
