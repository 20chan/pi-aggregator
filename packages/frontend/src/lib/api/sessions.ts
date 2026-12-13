import type { ModelOption } from '@pi-aggregator/protocol';
import type { SessionSummary } from '../dtos';
import { api } from './http';

export const fetchSessions = () => api<SessionSummary[]>('/api/sessions');

export const sessionPath = (hostId: string, sessionId: string) =>
  `/api/hosts/${hostId}/sessions/${sessionId}`;

export const fetchSession = (hostId: string, sessionId: string) =>
  api<SessionSummary>(sessionPath(hostId, sessionId));

export type PromptMode = 'now' | 'queue';

export const sendPrompt = (
  base: string,
  body: { text: string; artifactIds: string[]; mode: PromptMode },
) => api<{ delivered: string }>(`${base}/prompt`, { method: 'POST', body });

export const editQueueItem = (base: string, id: string, text: string) =>
  api<void>(`${base}/queue/${id}`, { method: 'PUT', body: { text } });

export const deleteQueueItem = (base: string, id: string) =>
  api<void>(`${base}/queue/${id}`, { method: 'DELETE' });

export const reorderQueue = (base: string, ids: string[]) =>
  api<void>(`${base}/queue/reorder`, { method: 'POST', body: { ids } });

export const abortSession = (base: string, clearQueue: boolean) =>
  api<void>(`${base}/abort`, { method: 'POST', body: { clearQueue } });

export const compactSession = (base: string) =>
  api<void>(`${base}/compact`, { method: 'POST' });

export const fetchModels = (base: string) =>
  api<{ models: ModelOption[]; thinkingLevels: string[] }>(`${base}/models`);

export const setModel = (
  base: string,
  body: { model?: string; thinking?: string },
) => api<void>(`${base}/model`, { method: 'POST', body });

export const deleteSession = (base: string) =>
  api<void>(base, { method: 'DELETE' });

export async function uploadArtifact(base: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  return await api<{ id: string; mime: string; size: number }>(
    `${base}/artifacts`,
    { method: 'POST', body: form },
  );
}
