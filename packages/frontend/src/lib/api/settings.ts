import { api } from './http';

/** null = keep forever */
export const setRetention = (days: number | null) =>
  api<void>('/api/settings/retention', { method: 'PUT', body: { days } });
