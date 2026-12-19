import { useCallback, useState } from 'react';
import {
  createPrealert,
  match as apiMatch,
  type AgeBand,
  type Condition,
  type MatchResponse,
  type MatchResult,
  type Period,
} from '@/shared/api';
import type { SendState } from '../types';

export function useMatchFlow() {
  const [result, setResult] = useState<MatchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sendStates, setSendStates] = useState<Record<string, SendState>>({});

  const run = useCallback(async (condition: Condition, originId: string, period: Period) => {
    setLoading(true);
    setError(null);
    setSendStates({});
    try {
      setResult(await apiMatch({ condition, origin_id: originId, period }));
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : 'Could not find hospitals.');
    } finally {
      setLoading(false);
    }
  }, []);

  const sendPrealert = useCallback(
    async (r: MatchResult, condition: Condition, originId: string, ageBand: AgeBand) => {
      setSendStates((s) => ({ ...s, [r.hospital_id]: 'sending' }));
      try {
        await createPrealert({
          hospital_id: r.hospital_id,
          condition,
          age_band: ageBand,
          eta_min: Math.round(r.time_typical_min),
          origin_id: originId,
        });
        setSendStates((s) => ({ ...s, [r.hospital_id]: 'sent' }));
      } catch {
        setSendStates((s) => ({ ...s, [r.hospital_id]: 'error' }));
      }
    },
    [],
  );

  return { result, loading, error, sendStates, run, sendPrealert };
}
