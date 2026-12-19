export type EvidenceView = 'registry' | 'learned' | 'results';
export const VIEWS: { value: EvidenceView; label: string }[] = [
  { value: 'registry', label: 'Registry' },
  { value: 'learned', label: 'Learned' },
  { value: 'results', label: 'Results' },
];
