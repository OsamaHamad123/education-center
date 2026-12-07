/** The first of the month a date falls in — the default payroll period. */
export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/**
 * The period a payroll screen reports on, from whichever half the query string gave.
 *
 * The default is "this month so far". A `to` on its own is a real request, though: when
 * that day is before this month, "the first of this month" would put `from` after `to`
 * and the screen would refuse the range, so the missing `from` becomes the first of
 * `to`'s own month instead. A range the user typed backwards is left as it is, so the
 * caller can still say so.
 */
export function resolvePayrollRange(
  requested: { from?: string | undefined; to?: string | undefined },
  today: string,
): { from: string; to: string } {
  const to = requested.to ?? today;
  const from = requested.from ?? (to < startOfMonth(today) ? startOfMonth(to) : startOfMonth(today));
  return { from, to };
}
