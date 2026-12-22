/** "13 Oct 2026" from an ISO date or timestamp. */
export function shortDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "13 Oct" for lists where the year is obvious. */
export function dayMonth(iso?: string | null): string {
  return shortDate(iso).replace(/ \d{4}$/, '');
}
