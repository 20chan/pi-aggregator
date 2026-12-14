import { Box } from '@pi-aggregator/design/components';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { inviteUser } from '#/lib/api';
import { usersQueryOptions } from '../queries';
import { buttonClass, inputClass } from '../ui';

/** Password accounts: the admin picks the username and a first password, and hands both over. */
export function InviteBox() {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const invite = useMutation({
    mutationFn: () => inviteUser(username.trim(), password),
    onSuccess: () => {
      setPassword('');
      return queryClient.invalidateQueries(usersQueryOptions);
    },
  });

  return (
    <Box>
      <Box.Header title="add member" uppercase />
      <p className="text-muted text-sm mb-2">
        Give them the username and this first password; they can change it in
        settings.
      </p>
      <form
        className="flex flex-row flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          invite.mutate();
        }}
      >
        <input
          className={inputClass}
          placeholder="username"
          aria-label="username"
          autoCapitalize="none"
          autoComplete="off"
          pattern="[A-Za-z0-9._\-]{1,64}"
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <input
          className={inputClass}
          type="password"
          placeholder="first password (8+)"
          aria-label="first password"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button
          type="submit"
          className={buttonClass}
          disabled={invite.isPending}
        >
          add
        </button>
        {invite.isSuccess && (
          <span className="text-green">added {username}</span>
        )}
        {invite.error && (
          <span className="text-red">{invite.error.message}</span>
        )}
      </form>
    </Box>
  );
}
