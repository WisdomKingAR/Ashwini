import { useEffect, useRef } from 'react';
import { match, updateEta, type FloodSetting, type Origin, type Period } from '@/shared/api';
import { getPosition, nearestOrigin } from '@/shared/location';

const EVERY_MS = 60000;

export type OpenAlert = { hospitalId: string; id: string; etaMin: number };

type Args = {
  live: boolean;
  alerts: OpenAlert[];
  origins: Origin[];
  period: Period;
  flood: FloodSetting;
  onSent: (hospitalId: string, etaMin: number) => void;
};

/** While live location is on, tell alerted hospitals the new arrival time, at most once a minute and only on change. */
export function useEtaUpdates(args: Args) {
  const latest = useRef(args);
  latest.current = args;
  const on = args.live && args.alerts.length > 0;

  useEffect(() => {
    if (!on) return;
    let stopped = false;
    const tick = async () => {
      try {
        const { origins, period, flood } = latest.current;
        const near = nearestOrigin(await getPosition(), origins);
        if (!near) return;
        // "Other emergency" lists every hospital with its time from this road point.
        const times = await match({ condition: 'other', period, flood, origin_id: near.origin.id });
        for (const alert of latest.current.alerts) {
          const row = times.results.find((r) => r.hospital_id === alert.hospitalId);
          const eta = row ? Math.round(row.time_typical_min) : alert.etaMin;
          if (stopped || eta === alert.etaMin) continue;
          try {
            await updateEta(alert.id, eta);
            latest.current.onSent(alert.hospitalId, eta);
          } catch {
            // This one stays as it was and is tried again. The others still go out.
          }
        }
      } catch {
        // No signal or no location just now. The next minute tries again.
      }
    };
    const timer = setInterval(tick, EVERY_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [on]);
}
