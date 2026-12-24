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

/** A length of time in its largest whole unit, such as "40 s" or "3 h". */
export const duration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h`;
};
