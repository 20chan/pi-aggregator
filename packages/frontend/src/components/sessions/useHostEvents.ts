import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

/** Keeps host/session lists fresh: the server nudges on any change of a visible host. */
export function useHostEvents() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const source = new EventSource('/api/events');
    source.addEventListener('changed', () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        void queryClient.invalidateQueries({ queryKey: ['sessions'] });
        void queryClient.invalidateQueries({ queryKey: ['hosts'] });
      }, 300);
    });
    return () => {
      clearTimeout(timer);
      source.close();
    };
  }, [queryClient]);
}
