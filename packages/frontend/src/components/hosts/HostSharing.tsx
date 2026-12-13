import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';
import { fetchAudit, fetchShares, shareHost, unshareHost } from '#/lib/api';
import { formatAgo } from '#/lib/utils';
import { buttonClass, inputClass } from '../ui';

const LEVELS = [
  { value: 'read', label: 'watch' },
  { value: 'drive', label: 'watch + prompt' },
];

export function HostSharing({ hostId }: { hostId: string }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [level, setLevel] = useState('read');
  const shares = useQuery({
    queryKey: ['shares', hostId],
    queryFn: () => fetchShares(hostId),
  });
  const audit = useQuery({
    queryKey: ['audit', hostId],
    queryFn: () => fetchAudit(hostId),
  });
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['shares', hostId] });
  const share = useMutation({
    mutationFn: (body: { email: string; level: string }) =>
      shareHost(hostId, body.email, body.level),
    onSuccess: () => {
      setEmail('');
      void refresh();
    },
  });
  const unshare = useMutation({
    mutationFn: (userId: string) => unshareHost(hostId, userId),
    onSuccess: refresh,
  });
  const error = shares.error ?? share.error ?? unshare.error;

  return (
    <div className="pl-4 py-1 space-y-2 text-sm">
      <p className="text-muted">
        Teammates see this machine's sessions. "watch + prompt" can send
        prompts, which run commands here as you.
      </p>
      <ul>
        {shares.data?.map((s) => (
          <li key={s.userId} className="flex flex-row items-center gap-2">
            <span className="flex-1 min-w-0 truncate">
              {s.name} <span className="text-muted">{s.email}</span>
            </span>
            <select
              className={inputClass}
              value={s.level}
              onChange={(e) =>
                share.mutate({ email: s.email, level: e.target.value })
              }
              aria-label={`access for ${s.name}`}
            >
              {LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={`stop sharing with ${s.name}`}
              className="cursor-pointer text-muted hover:text-red"
              onClick={() => unshare.mutate(s.userId)}
            >
              <X size={16} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-row flex-wrap gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (email.trim()) {
            share.mutate({ email: email.trim(), level });
          }
        }}
      >
        <input
          type="email"
          className={`${inputClass} flex-1 min-w-40`}
          placeholder="teammate@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="teammate email"
        />
        <select
          className={inputClass}
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          aria-label="access"
        >
          {LEVELS.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className={buttonClass}
          disabled={share.isPending}
        >
          share
        </button>
      </form>
      {error && <div className="text-red">{error.message}</div>}
      <details>
        <summary className="cursor-pointer select-none text-muted">
          activity
        </summary>
        <ul className="max-h-64 overflow-y-auto">
          {audit.data?.map((a) => (
            <li key={a.id} className="flex flex-row gap-2">
              <span className="text-muted shrink-0">{formatAgo(a.ts)}</span>
              <span className="shrink-0">{a.userName}</span>
              <span className="text-muted truncate">{a.action}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
