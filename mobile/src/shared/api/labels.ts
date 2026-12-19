import type { Condition, Period, ServiceKey } from './types';

export const CONDITIONS: { value: Condition; label: string; icon: 'heart' | 'brain' | 'bolt' | 'alert' }[] = [
  { value: 'heart_attack', label: 'Heart attack', icon: 'heart' },
  { value: 'stroke', label: 'Stroke', icon: 'brain' },
  { value: 'injury', label: 'Injury', icon: 'bolt' },
  { value: 'other', label: 'Other emergency', icon: 'alert' },
];

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'peak', label: 'Peak hours' },
  { value: 'day', label: 'Daytime' },
  { value: 'night', label: 'Night' },
];

export const conditionLabel = (c: Condition) => CONDITIONS.find((x) => x.value === c)?.label ?? c;

export const SERVICE_FOR_CONDITION: Record<Condition, ServiceKey> = {
  heart_attack: 'cath',
  stroke: 'neuro',
  injury: 'trauma',
  other: 'er',
};

export const SERVICE_CARE_LABEL: Record<ServiceKey, string> = {
  er: 'emergency care',
  trauma: 'trauma care',
  cath: 'cardiac care',
  neuro: 'stroke care',
};

export const SERVICE_NAME: Record<ServiceKey, string> = {
  er: 'Emergency 24x7',
  trauma: 'Trauma',
  cath: 'Cath lab',
  neuro: 'Neurosurgery',
};
