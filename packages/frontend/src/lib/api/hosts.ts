import type { ResumableSession, SpawnResult } from '@pi-aggregator/protocol';
import type { HostSummary, PairingCode } from '../dtos';
import { api } from './http';

export const fetchHosts = () => api<HostSummary[]>('/api/hosts');

export const createPairingCode = () =>
  api<PairingCode>('/api/hosts/pairing-codes', { method: 'POST' });

export const renameHost = (id: string, name: string) =>
  api<void>(`/api/hosts/${id}`, { method: 'PATCH', body: { name } });

export const revokeHost = (id: string) =>
  api<void>(`/api/hosts/${id}`, { method: 'DELETE' });

export const fetchResumable = (hostId: string) =>
  api<ResumableSession[]>(`/api/hosts/${hostId}/resumable`);

export const spawnSession = (
  hostId: string,
  body: { cwd: string; sessionFile?: string },
) => api<SpawnResult>(`/api/hosts/${hostId}/spawn`, { method: 'POST', body });
