import type { SessionState } from '../dtos/index.ts';
import { shortPath } from './paths.ts';

export const sessionLabel = (s: Pick<SessionState, 'name' | 'title' | 'cwd'>) =>
  s.name ?? s.title ?? shortPath(s.cwd);
