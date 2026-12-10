import { useEffect, useState } from 'react';

const overview = '[data-tour="overview"]';
const pageTools = '[data-tour="resource-tools"]';
const recordList = '[data-tour="resource-list"]';

export function tutorialTarget(path: string, step: number): string {
  const url = new URL(path, window.location.origin);
  if (url.pathname === '/dashboard/settings') {
    const tab = url.searchParams.get('tab');
    if (tab === 'school') return '[aria-labelledby="school-branding-title"]';
    return tab ? '[data-tour="settings-content"]' : '[data-tour="profile-picture"]';
  }
  if (url.pathname === '/help-center') return '#help-guides';
  if (url.pathname === '/dashboard') return overview;
  if (url.pathname === '/dashboard/reports' || url.pathname.startsWith('/dashboard/analytics')) {
    return '[data-tour="report-tools"]';
  }
  return step === 0 ? pageTools : recordList;
}

export function TutorialHighlight({ target }: { target: string }) {
  const [bounds, setBounds] = useState<DOMRect | null>(null);

  useEffect(() => {
    let frame = 0;
    let current: Element | null = null;
    let scrolled: Element | null = null;
    const resize = new ResizeObserver(schedule);

    function update() {
      const visible = (matches: NodeListOf<Element>) => Array.from(matches).find(node => node.getClientRects().length);
      const node = visible(document.querySelectorAll(target)) ??
        visible(document.querySelectorAll('main h1, main h2, main [role="heading"]')) ?? null;
      if (node !== current) {
        resize.disconnect();
        current = node;
        if (node) resize.observe(node);
      }
      if (!node) { setBounds(null); return; }
      const rect = node.getBoundingClientRect();
      if (scrolled !== node && (rect.top < 80 || rect.top > window.innerHeight - 120)) {
        scrolled = node;
        node.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
      setBounds(node.getBoundingClientRect());
    }

    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }

    const root = document.querySelector('#root') ?? document.body;
    const observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
    };
  }, [target]);

  if (!bounds || bounds.bottom < 0 || bounds.top > window.innerHeight) return null;
  return <div data-tutorial-highlight aria-hidden="true"
    className="pointer-events-none fixed z-[65] rounded-lg border-2 border-primary ring-2 ring-background"
    style={{ left: Math.max(0, bounds.left - 4), top: bounds.top - 4, width: bounds.width + 8, height: bounds.height + 8 }} />;
}
