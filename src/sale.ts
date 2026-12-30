import { allKorean, depositsOf, fmt, someKorean, type Plan } from './demo.ts'
import type { Balance } from './engine.ts'
import { creditRange, payFrom, payYears, type Shelter } from './shelter.ts'
import { policy } from './tax.ts'

type End = Balance & { month: number; shelter: Shelter | null }
/** A pension is received over years, so nothing is sold for one payment. */
export const saleName = (p: Pick<Plan, 'account'>) =>
  p.account === 'pension' ? '연금으로 받는 돈' : '모두 팔면 받는 돈'
/** Tax still due when the money leaves the account. */
export const saleTax = (r: End) =>
  r.shelter?.tax ?? (r.capitalTax ?? 0) + (r.fundTax ?? 0)
/** The sale itself pushes the year's income above the limit. */
export const isOverIncome = (r: End) =>
  !r.shelter && r.fundGain + r.annualGross > policy.incomeLimit
export function creditNote(p: Plan, r: End) {
  const { low, high } = creditRange(depositsOf(p), r.month)
  const man = (n: number) => fmt(n / 1e4)
  return `세액공제로 돌려받는 ${man(low)}만~${man(high)}만원은 별도`
}
/** One line that names the tax behind the final amount. */
export function saleNote(p: Plan, r: End) {
  const tax = fmt(saleTax(r)) + '원'
  if (r.shelter) {
    if (p.account === 'pension')
      return `${payFrom}세부터 ${payYears}년 나눠 받을 때 연금소득세 ${tax} 차감 · ${creditNote(p, r)}`
    if (r.shelter.early) return `3년 전에 해지해 혜택 없이 15.4%, ${tax} 차감`
    return r.shelter.base
      ? `${fmt(r.shelter.free / 1e4)}만원 비과세 뒤 9.9%, ${tax} 차감`
      : '비과세 한도 안이라 세금 0원'
  }
  if (!someKorean(p)) return `예상 양도세 ${tax} 차감`
  return (
    (allKorean(p)
      ? `배당소득세 15.4%, ${tax} 차감`
      : `양도세와 배당소득세 ${tax} 차감`) +
    (isOverIncome(r)
      ? ' · 금융소득이 2천만원을 넘어 다음 해 종합소득세를 더 낼 수 있음'
      : '')
  )
}
