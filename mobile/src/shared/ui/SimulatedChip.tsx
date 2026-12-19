import React from 'react';
import { Badge } from './Badge';

export type SimulatedChipProps = { label?: string };

export function SimulatedChip({ label = 'Simulated' }: SimulatedChipProps) {
  return <Badge label={label} tone="caution" icon="info" />;
}
