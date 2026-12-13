import type { SessionSummary } from '../dtos';
import { api } from './http';

export const fetchSessions = () => api<SessionSummary[]>('/api/sessions');

export const sessionPath = (hostId: string, sessionId: string) =>
  `/api/hosts/${hostId}/sessions/${sessionId}`;

export const fetchSession = (hostId: string, sessionId: string) =>
  api<SessionSummary>(sessionPath(hostId, sessionId));
