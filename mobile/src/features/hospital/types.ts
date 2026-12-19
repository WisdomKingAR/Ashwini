import type { Decision, LedgerChange } from '@/shared/api';

export interface ReplyNote {
  prealertId: string;
  decision: Decision;
  change: LedgerChange;
}
