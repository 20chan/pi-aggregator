import type { AdminUser, Role } from '../dtos';
import { api } from './http';

export const fetchUsers = () => api<AdminUser[]>('/api/admin/users');

export const inviteUser = (username: string, password: string) =>
  api<{ id: string }>('/api/admin/users', {
    method: 'POST',
    body: { username, password },
  });

export const setUserPassword = (id: string, password: string) =>
  api<void>(`/api/admin/users/${id}/password`, {
    method: 'PUT',
    body: { password },
  });

export const setUserRole = (id: string, role: Role) =>
  api<void>(`/api/admin/users/${id}/role`, { method: 'PUT', body: { role } });

export const setUserDisabled = (id: string, disabled: boolean) =>
  api<void>(`/api/admin/users/${id}/disabled`, {
    method: 'PUT',
    body: { disabled },
  });

export const fetchRetention = () =>
  api<{ days: number | null }>('/api/admin/retention');

/** null = keep forever */
export const setRetention = (days: number | null) =>
  api<void>('/api/admin/retention', { method: 'PUT', body: { days } });
