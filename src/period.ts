/** Points in time to look at, counted in months from the start of the plan. */
type Dated = { date: string }

/** The row reached after these months, or null when the plan ends by then. */
export function rowAfter(rows: Dated[], months: number, daily = false) {
  if (!daily) return months < rows.length - 1 ? months : null
  const [y, m, d] = rows[0].date.split('-').map(Number)
  // The same day of the month, or its last day when there is none.
  const days = new Date(Date.UTC(y, m + months, 0)).getUTCDate()
  const until = new Date(Date.UTC(y, m - 1 + months, Math.min(d, days)))
    .toISOString()
    .slice(0, 10)
  if (until >= rows.at(-1)!.date) return null
  let i = rows.length - 1
  while (rows[i].date > until) i--
  return i
}
/** At most four shorter periods, the longest ones, and the whole plan (0). */
export const periodsOf = (rows: Dated[], daily = false) => [
  ...[12, 36, 60, 120, 240, 360]
    .filter((n) => rowAfter(rows, n, daily) !== null)
    .slice(-4),
  0,
]
export const periodName = (months: number) => `${months / 12}년 뒤`
