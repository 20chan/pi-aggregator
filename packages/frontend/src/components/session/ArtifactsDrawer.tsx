import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchArtifacts } from '#/lib/api';
import { ArtifactsPanel } from './ArtifactsPanel';
import { useSessionBase } from './SessionBaseContext';

/** "artifacts (n)" next to the prompts button: the session's images and files in a sheet. */
export function ArtifactsDrawer({ canFetch }: { canFetch: boolean }) {
  const base = useSessionBase();
  const [open, setOpen] = useState(false);
  const artifacts = useQuery({
    queryKey: ['artifacts', base],
    queryFn: () => fetchArtifacts(base),
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    void artifacts.refetch();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, artifacts.refetch]);

  return (
    <>
      <button
        type="button"
        className="text-muted underline cursor-pointer"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        artifacts ({artifacts.data?.length ?? 0})
      </button>
      {open &&
        createPortal(
          <>
            <button
              type="button"
              // Click-outside only; the ✕ and Esc are the accessible ways out.
              aria-hidden="true"
              tabIndex={-1}
              className="max-sm:hidden fixed inset-x-0 bottom-0 top-(--header-height) z-80 bg-fg/30 cursor-default"
              onClick={() => setOpen(false)}
            />
            <div className="fixed inset-x-0 bottom-0 top-(--header-height) z-90 bg-bg p-(--layout-padding) overflow-y-auto sm:left-auto sm:w-[28rem] sm:border-l sm:border-fg">
              <div className="flex flex-row items-center mb-2">
                <span className="font-bold uppercase flex-1">artifacts</span>
                <button
                  type="button"
                  aria-label="close artifacts"
                  className="cursor-pointer"
                  onClick={() => setOpen(false)}
                >
                  <X size={20} />
                </button>
              </div>
              <ArtifactsPanel canFetch={canFetch} />
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
