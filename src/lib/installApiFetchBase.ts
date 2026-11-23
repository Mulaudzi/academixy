const configuredApiBase = () => (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export function resolveApiFetchInput(input: RequestInfo | URL): RequestInfo | URL {
  const base = configuredApiBase();
  if (base === '/api' || typeof window === 'undefined') return input;

  const rewrite = (value: string | URL): URL | null => {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin || (url.pathname !== '/api' && !url.pathname.startsWith('/api/'))) return null;
    const target = new URL(base, window.location.origin);
    target.pathname = `${target.pathname.replace(/\/$/, '')}${url.pathname.slice('/api'.length)}`;
    target.search = url.search;
    target.hash = url.hash;
    return target;
  };

  if (input instanceof Request) {
    const target = rewrite(input.url);
    return target ? new Request(target, input) : input;
  }
  const target = rewrite(input);
  if (!target) return input;
  return typeof input === 'string' && input.startsWith('/')
    ? `${target.pathname}${target.search}${target.hash}`
    : target;
}

export function installApiFetchBase(): void {
  const base = configuredApiBase();
  if (base === '/api' || typeof window === 'undefined') return;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => original(resolveApiFetchInput(input), init);
}
