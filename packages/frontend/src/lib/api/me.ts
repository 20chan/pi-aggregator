import type { Me } from '../dtos';
import { api } from './http';

export const fetchMe = () => api<Me>('/api/me');

export async function logout() {
  await api<void>('/api/auth/logout', { method: 'POST' });
  navigator.serviceWorker?.controller?.postMessage('clear');
  await caches?.delete('agg-v1');
}
