(() => {
  function showRecovery() {
    if (document.getElementById('academixy-loading-recovery')) return;
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', showRecovery, { once: true });
      return;
    }

    const recovery = document.createElement('section');
    recovery.id = 'academixy-loading-recovery';
    recovery.setAttribute('role', 'alert');
    recovery.className = 'mx-auto my-8 max-w-md space-y-3 rounded-lg border bg-background p-6 text-foreground';

    const title = document.createElement('h1');
    title.className = 'text-xl font-semibold';
    title.textContent = 'Academixy couldn’t load this page';
    const details = document.createElement('p');
    details.textContent = 'Reload the page to get the latest files.';
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.className = 'rounded-md bg-primary px-4 py-2 text-primary-foreground';
    reload.textContent = 'Reload Academixy';
    reload.addEventListener('click', () => window.location.reload());
    recovery.append(title, details, reload);
    document.body.prepend(recovery);
  }

  const moduleFailure = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed/i;
  window.addEventListener('vite:preloadError', showRecovery);
  window.addEventListener('unhandledrejection', event => {
    if (moduleFailure.test(event.reason?.message ?? '')) showRecovery();
  });
  window.addEventListener('error', event => {
    const target = event.target;
    if (target instanceof HTMLScriptElement && target.type === 'module') {
      const url = new URL(target.src, location.origin);
      if (url.origin === location.origin && url.pathname.startsWith('/assets/')) showRecovery();
    } else if (moduleFailure.test(event.message ?? '')) {
      showRecovery();
    }
  }, true);
})();
