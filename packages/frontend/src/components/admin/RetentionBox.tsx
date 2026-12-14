import { Box } from '@pi-aggregator/design/components';
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { useState } from 'react';
import { setRetention } from '#/lib/api';
import { retentionQueryOptions } from '../queries';
import { buttonClass, inputClass } from '../ui';

export function RetentionBox() {
  const current = useSuspenseQuery(retentionQueryOptions).data.days;
  const queryClient = useQueryClient();
  const [forever, setForever] = useState(current === null);
  const [days, setDays] = useState(current ?? 90);

  const save = useMutation({
    mutationFn: () => setRetention(forever ? null : days),
    onSuccess: () => queryClient.invalidateQueries(retentionQueryOptions),
  });
  const shortening = !forever && (current === null || days < current);

  return (
    <Box>
      <Box.Header title="transcript retention" uppercase />
      <p className="text-muted text-sm mb-2">
        For every user. Mirrored transcripts are stored encrypted. Sessions idle
        longer than this are deleted daily (pi's own session files on the
        machines are never touched).
      </p>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            !shortening ||
            confirm(
              `Delete mirrored sessions idle for more than ${days} days? This can't be undone.`,
            )
          ) {
            save.mutate();
          }
        }}
      >
        <label className="flex flex-row gap-2 items-center">
          <input
            type="radio"
            checked={forever}
            onChange={() => setForever(true)}
          />
          keep forever
        </label>
        <label className="flex flex-row gap-2 items-center">
          <input
            type="radio"
            checked={!forever}
            onChange={() => setForever(false)}
          />
          delete after
          <input
            type="number"
            min={1}
            max={36500}
            value={days}
            disabled={forever}
            onChange={(e) => setDays(Number(e.target.value))}
            className={`${inputClass} w-20`}
            aria-label="days"
          />
          days
        </label>
        <button type="submit" className={buttonClass} disabled={save.isPending}>
          save
        </button>
        {save.isSuccess && <span className="text-green ml-2">saved</span>}
        {save.error && (
          <span className="text-red ml-2">{save.error.message}</span>
        )}
      </form>
    </Box>
  );
}
