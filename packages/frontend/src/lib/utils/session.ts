import type { SessionState } from '../dtos';
import { shortPath } from './paths';

export const sessionLabel = (s: Pick<SessionState, 'name' | 'title' | 'cwd'>) =>
  s.name ?? s.title ?? shortPath(s.cwd);
