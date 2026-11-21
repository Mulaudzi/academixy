import { useCallback, useEffect, useRef } from 'react';

/** Lifetime and identity fence for async work. Cancellation is not a database rollback. */
export function useRequestLease(scope: string) {
  const identity = useRef(scope);
  identity.current = scope;
  const mounted = useRef(false);
  const pending = useRef(new Map<string, AbortController>());
  useEffect(() => {
    mounted.current = true;
    const requests = pending.current;
    return () => {
      mounted.current = false;
      for (const request of requests.values()) request.abort();
      requests.clear();
    };
  }, [scope]);
  return useCallback((channel = 'read') => {
    const controller = new AbortController();
    if (!mounted.current || identity.current !== scope) controller.abort();
    else {
      pending.current.get(channel)?.abort();
      pending.current.set(channel, controller);
    }
    return {
      signal: controller.signal,
      current: () => mounted.current && identity.current === scope && !controller.signal.aborted && pending.current.get(channel) === controller,
      finish: () => { if (pending.current.get(channel) === controller) pending.current.delete(channel); },
      cancel: () => controller.abort(),
    };
  }, [scope]);
}
