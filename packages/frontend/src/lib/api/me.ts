import type { Me } from '../dtos';
import { api } from './http';

export const fetchMe = () => api<Me>('/api/me');

export const logout = () => api<void>('/api/auth/logout', { method: 'POST' });
