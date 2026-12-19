import { useEffect, useState } from 'react';
import { health } from './client';

export type ServerStatus = 'ok' | 'waking' | 'down';

const RETRY_MS = 5000;
const MAX_TRIES = 12;

/** Pings /api/health. 'waking' while retrying, 'down' after 12 failed tries. */
export function useServerStatus(): ServerStatus {
  const [status, setStatus] = useState<ServerStatus>('waking');

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;

    const ping = async () => {
      tries += 1;
      try {
        await health();
        if (!cancelled) setStatus('ok');
      } catch {
        if (cancelled) return;
        if (tries >= MAX_TRIES) {
          setStatus('down');
        } else {
          setStatus('waking');
          timer = setTimeout(ping, RETRY_MS);
        }
      }
    };
    ping();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return status;
}
