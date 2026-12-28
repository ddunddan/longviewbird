import { shortWon } from './AgeChart'
import { fmt } from './demo'

/** Looks shared by the screens that put up to three plans side by side. */
export const colors = ['#2359cf', '#b45509', '#00766c']
export const dots = ['●', '◆', '▲']
export const money = (n: number) => fmt(n) + '원'
/** Table cells: whole won when small, two decimals of 억 when large. */
export const cell = (n: number) =>
  n < 0.5
    ? '0'
    : n < 1e6
      ? fmt(n)
      : n < 1e8
        ? fmt(n / 1e4) + '만'
        : n < 1e12
          ? (n / 1e8).toFixed(2) + '억'
          : shortWon(n)

/** Years and months, leaving out a zero part. */
export function span(months: number) {
  const [years, rest] = [Math.floor(months / 12), months % 12]
  return (
    [years && `${years}년`, rest && `${rest}개월`].filter(Boolean).join(' ') ||
    '0개월'
  )
}
/** The calendar month that many months from today. */
export function dateOf(months: number) {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth() + months, 1)
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월`
}
export const ageAt = (p: { age: number }, months: number) =>
  p.age + Math.floor(months / 12)
/** An amount typed in 만원 the way it is said: 1억 5,000만원. */
export function said(man: number) {
  const [eok, rest] = [Math.floor(man / 10_000), man % 10_000]
  return (
    [eok && `${fmt(eok)}억`, (rest || !eok) && `${fmt(rest)}만`]
      .filter(Boolean)
      .join(' ') + '원'
  )
}
/** Chart months: one a year, plus the months that matter. */
export const yearly = (last: number, ...others: number[]) =>
  [
    ...new Set([
      ...Array.from({ length: Math.floor(last / 12) + 1 }, (_, i) => 12 * i),
      ...others,
      last,
    ]),
  ].sort((a, b) => a - b)
