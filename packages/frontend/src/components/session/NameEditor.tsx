import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { renameSession } from '#/lib/api';
import { buttonClass, inputClass } from '../ui';

/** Renames like `/name` in pi; an empty name falls back to the first prompt. */
export function NameEditor({
  base,
  name,
  onDone,
}: {
  base: string;
  name: string;
  onDone: () => void;
}) {
  const [value, setValue] = useState(name);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => renameSession(base, value),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
      onDone();
    },
  });
  return (
    <form
      className="flex flex-row flex-wrap items-center gap-1 min-w-0 flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <input
        className={`${inputClass} flex-1 min-w-40 font-bold`}
        value={value}
        maxLength={200}
        placeholder="session name (empty: use the first prompt)"
        aria-label="session name"
        // biome-ignore lint/a11y/noAutofocus: opened by an explicit click on rename
        autoFocus
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onDone()}
      />
      <button type="submit" className={buttonClass} disabled={save.isPending}>
        save
      </button>
      <button type="button" className={buttonClass} onClick={onDone}>
        cancel
      </button>
      {save.error && (
        <span className="text-red text-sm w-full">{save.error.message}</span>
      )}
    </form>
  );
}
