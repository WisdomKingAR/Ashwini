import React from 'react';
import { Banner, Text } from '@/shared/ui';
import type { MatchResponse } from '@/shared/api';

export function ClockGateBanner({ match }: { match: MatchResponse }) {
  const g = match.clock_gate;
  if (!g.fires) return null;
  const parts: string[] = [];
  if (g.reason) parts.push(g.reason.replace(/\.$/, '') + '.');
  if (g.advice) parts.push(g.advice);
  if (g.stabilise_at) {
    const saved = g.stabilise_at.time_saved_min;
    parts.push(
      `Stabilise at ${g.stabilise_at.name} (about ${Math.round(g.stabilise_at.time_typical_min)} min)` +
        (typeof saved === 'number' ? `, about ${Math.round(saved)} min saved.` : '.'),
    );
  }
  if (g.transfer_to) parts.push(`Transfer to ${g.transfer_to.name}.`);
  return (
    <>
      <Banner tone="alert" icon="clock" title={`Over the ${match.budget_min} min budget`} body={parts.join(' ')} />
      <Text variant="caption" tone="muted">
        Budgets are illustrative and have not been reviewed by a clinician.
      </Text>
    </>
  );
}
