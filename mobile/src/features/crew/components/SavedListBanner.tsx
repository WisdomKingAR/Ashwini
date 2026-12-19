import React, { useEffect, useState } from 'react';
import { Banner, Button, Text } from '@/shared/ui';

const TICK_MS = 30000;

/** Shown above a ranking that came from memory because the server could not be reached. */
export function SavedListBanner({ at, madeFor, onRetry }: { at: number; madeFor: string; onRetry: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.max(0, Math.floor((now - at) / 60000));
  return (
    <>
      <Banner tone="caution" icon="alert" title={`Saved list from ${minutes} min ago. Not live.`} />
      <Text variant="caption" tone="muted">{`Made for ${madeFor}. Call the dispatcher if unsure.`}</Text>
      <Button label="Try again" icon="refresh" variant="secondary" onPress={onRetry} fullWidth />
    </>
  );
}
