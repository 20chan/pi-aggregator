import { Box } from '@pi-aggregator/design/components';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { changePassword } from '#/lib/api';
import { buttonClass, inputClass } from '../ui';

export function PasswordBox() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const change = useMutation({
    mutationFn: () => changePassword(current, next),
    onSuccess: () => {
      setCurrent('');
      setNext('');
    },
  });

  return (
    <Box>
      <Box.Header title="password" uppercase />
      <form
        className="flex flex-row flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate();
        }}
      >
        <input
          className={inputClass}
          type="password"
          autoComplete="current-password"
          placeholder="current"
          aria-label="current password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
        <input
          className={inputClass}
          type="password"
          autoComplete="new-password"
          placeholder="new (8+ characters)"
          aria-label="new password"
          minLength={8}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
        />
        <button
          type="submit"
          className={buttonClass}
          disabled={change.isPending}
        >
          change
        </button>
        {change.isSuccess && <span className="text-green">changed</span>}
        {change.error && (
          <span className="text-red">{change.error.message}</span>
        )}
      </form>
    </Box>
  );
}
