import type { AgeBand } from '@/shared/api';

export type ViewMode = 'list' | 'map';
export type ReplyState = 'waiting' | 'accepted' | 'declined' | 'no_reply' | 'cancelled';
export type SendState = 'sending' | 'sent' | 'error';

export const AGE_BANDS: AgeBand[] = ['0-17', '18-34', '35-49', '50-64', '65+'];
export const DEFAULT_AGE_BAND: AgeBand = '50-64';
