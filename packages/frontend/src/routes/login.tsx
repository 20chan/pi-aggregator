import { Box } from '@pi-aggregator/design/components';
import { Page } from '@pi-aggregator/design/layouts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { authConfigQueryOptions } from '#/components/queries';
import { buttonClass, inputClass } from '#/components/ui';
import { passwordLogin } from '#/lib/api';

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
  }),
  component: RouteComponent,
});

// Same rule as the server's LocalOnly: no open redirects.
const localOnly = (path: string | undefined) =>
  path?.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\')
    ? path
    : '/';

function RouteComponent() {
  const { redirect } = Route.useSearch();
  const target = localOnly(redirect);
  const config = useQuery(authConfigQueryOptions);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({
    mutationFn: () => passwordLogin(username.trim(), password),
    // A full load, so the app starts over with the new session cookie.
    onSuccess: () => location.assign(target),
  });

  return (
    <Page className="sm:max-w-sm sm:mx-auto sm:mt-[12vh]">
      <Box>
        <Box.Header title="log in" uppercase />
        {config.data?.password && (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              login.mutate();
            }}
          >
            <label className="block">
              <span className="text-muted text-sm">username</span>
              <input
                className={`${inputClass} w-full`}
                autoComplete="username"
                autoCapitalize="none"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className="text-muted text-sm">password</span>
              <input
                className={`${inputClass} w-full`}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            <div className="flex flex-row items-center gap-2">
              <button
                type="submit"
                className={buttonClass}
                disabled={login.isPending}
              >
                log in
              </button>
              {login.error && (
                <span className="text-red text-sm">{login.error.message}</span>
              )}
            </div>
          </form>
        )}
        {config.data?.oidc && (
          <a
            className={`${buttonClass} inline-block ${config.data.password ? 'mt-3' : ''}`}
            href={`/api/auth/oidc?redirect=${encodeURIComponent(target)}`}
          >
            log in with SSO
          </a>
        )}
        {config.data?.dev && (
          <p className="mt-3 text-sm text-muted">
            development:{' '}
            <a
              className="underline"
              href={`/api/auth/dev-login?redirect=${encodeURIComponent(target)}`}
            >
              dev login
            </a>
          </p>
        )}
        {config.error && <p className="text-red">{config.error.message}</p>}
      </Box>
    </Page>
  );
}
