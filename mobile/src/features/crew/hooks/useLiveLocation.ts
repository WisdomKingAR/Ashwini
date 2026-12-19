import { useCallback, useRef, useState } from 'react';
import type { Origin } from '@/shared/api';
import { getPosition, nearestOrigin } from '@/shared/location';

export type LiveLocation = { live: boolean; busy: boolean; message: string | null };

const OUTSIDE = 'You are outside the Mumbai area this app covers. Choose a place below.';

/** "Use my location". On while the crew has it chosen; picking a place by hand turns it off. */
export function useLiveLocation(origins: Origin[], onSelect: (originId: string) => void) {
  const [state, setState] = useState<LiveLocation>({ live: false, busy: false, message: null });
  const request = useRef(0);

  const locate = useCallback(async () => {
    const mine = ++request.current;
    setState({ live: false, busy: true, message: null });
    try {
      const near = nearestOrigin(await getPosition(), origins);
      if (mine !== request.current) return;
      if (!near) return setState({ live: false, busy: false, message: OUTSIDE });
      onSelect(near.origin.id);
      setState({ live: true, busy: false, message: `Using the nearest road point, ${near.km.toFixed(1)} km from you.` });
    } catch (e) {
      if (mine !== request.current) return;
      setState({ live: false, busy: false, message: e instanceof Error ? e.message : 'Could not get your location.' });
    }
  }, [origins, onSelect]);

  const stop = useCallback(() => {
    request.current += 1;
    setState({ live: false, busy: false, message: null });
  }, []);

  return { ...state, locate, stop };
}
