import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { buildLeaks } from '../lib/leaks';

export function useLeaks() {
  const { alerts, inspections, buildings, settings } = useApp();
  return useMemo(() => buildLeaks(alerts, inspections, buildings, settings), [alerts, inspections, buildings, settings]);
}
