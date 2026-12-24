import type { NavigationPage } from '../types';

const PAGES: NavigationPage[] = [
  'sensors',
  'preview',
  'leak_demo',
  'overview',
  'buildings',
  'monitoring',
  'alerts',
  'maintenance',
  'settings',
  'resident_portal',
];

/** Addresses from before alerts, inspections and work orders became one page. */
const MOVED: Record<string, NavigationPage> = { '/app/queue': 'alerts', '/app/technician_view': 'alerts' };

/** The dashboard page an address such as /app/alerts points at. */
export const pageFromPath = (path: string) => PAGES.find((p) => path === `/app/${p}`) ?? MOVED[path];
