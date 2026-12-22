import type { NavigationPage } from '../types';

const PAGES: NavigationPage[] = [
  'sensors',
  'preview',
  'overview',
  'buildings',
  'monitoring',
  'alerts',
  'queue',
  'maintenance',
  'settings',
  'resident_portal',
  'technician_view',
];

/** The dashboard page an address such as /app/alerts points at. */
export const pageFromPath = (path: string) => PAGES.find((p) => path === `/app/${p}`);
