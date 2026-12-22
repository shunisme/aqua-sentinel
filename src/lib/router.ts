import { useSyncExternalStore } from 'react';

/** A few paths do not need a routing library. vercel.json serves index.html for all of them. */

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
if (typeof window !== 'undefined') window.addEventListener('popstate', notify);

export function navigate(path: string, options: { replace?: boolean } = {}) {
  if (path === window.location.pathname) return;
  window.history[options.replace ? 'replaceState' : 'pushState'](null, '', path);
  notify();
}

export function usePath(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => window.location.pathname
  );
}

/** Props for a real link that navigates without a reload. */
export function linkTo(path: string) {
  return {
    href: path,
    onClick: (e: React.MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      navigate(path);
      window.scrollTo(0, 0);
    },
  };
}
