import { annualLimit, creditLimit, creditRate, share } from './pension.ts'
import { isaFree, isaTax, isaTotal, isaYear, payOut, term } from './split.ts'
import { policy } from './tax.ts'

/** Accounts that only hold funds listed in Korea. A general account has no
 * entry, so conditions saved before accounts existed keep their meaning. */
export type Account = 'isa' | 'isaPlus' | 'pension'
export const accountName: Record<Account, string> = {
  isa: 'ISA 일반형',
  isaPlus: 'ISA 서민형',
  pension: '연금저축',
}
export const shelterPolicy = 'KR-ACCOUNT-2027.1'
export const isAccount = (v: unknown): v is Account =>
  typeof v === 'string' && Object.hasOwn(accountName, v)
/** The pension is paid out evenly over these years, from the earliest age. */
export const payFrom = 55
export const payYears = 20

/** Amounts in 만원, as typed. */
type Deposits = { initial: number; monthly: number; years: number }
/** Yearly and total deposit limits in 만원. Unused ISA room carries over. */
const limits = (account: Account) =>
  account === 'pension'
    ? { year: annualLimit / 1e4, total: Infinity }
    : { year: isaYear / 1e4, total: isaTotal / 1e4 }

/** The largest whole monthly amount the account takes, or null. */
export function mostMonthlyIn(account: Account, p: Deposits) {
  const { year, total } = limits(account)
  const most = Math.floor(
    Math.min(
      (year - p.initial) / 12,
      total === Infinity ? Infinity : (total - p.initial) / (12 * p.years),
    ),
  )
  return most >= 0 && p.initial + most > 0 ? most : null
}
export function shelterIssue(account: Account, p: Deposits) {
  const { year, total } = limits(account)
  const n = (v: number) => {
    const [eok, man] = [Math.floor(v / 1e4), v % 1e4]
    return [eok && `${eok}억`, man && `${man.toLocaleString('ko-KR')}만`]
      .filter(Boolean)
      .join(' ')
  }
  const name = account === 'pension' ? '연금저축' : 'ISA'
  const first = p.initial + 12 * p.monthly
  if (first > year)
    return `${name}에는 한 해 ${n(year)}원까지 넣을 수 있습니다. 지금 조건은 첫해에 ${n(first)}원입니다.`
  const all = p.initial + 12 * p.monthly * p.years
  if (all > total)
    return `${name}에는 모두 합쳐 ${n(total)}원까지 넣을 수 있습니다. 지금 조건은 ${n(all)}원입니다.`
  return ''
}

/** Deposits in won by plan year. The first year includes the initial one. */
const byYear = (p: Deposits, months: number) =>
  Array.from(
    { length: Math.max(1, Math.ceil(months / 12)) },
    (_, y) =>
      10_000 *
      ((y ? 0 : p.initial) + p.monthly * Math.min(12, months - 12 * y)),
  )

export type Shelter = {
  tax: number
  /** Profit, or the pension that is taxed when it is received. */
  base: number
  /** Profit inside the tax-free allowance, or deposits without a credit. */
  free: number
  /** An ISA closed before three years loses its benefits. */
  early: boolean
  /** The yearly pension goes above the limit for the low rates. */
  over: boolean
}
/** Tax in won if the account ends in this month. */
export function settleShelter(
  account: Account,
  p: Deposits,
  at: { months: number; value: number; paid: number },
): Shelter {
  if (account === 'pension') {
    const free = byYear(p, at.months).reduce(
      (n, put) => n + Math.max(0, put - creditLimit),
      0,
    )
    const { tax, over } = payOut(at.value, free, payFrom, payYears)
    const untaxed = Math.min(free, at.value)
    return { tax, base: at.value - untaxed, free: untaxed, early: false, over }
  }
  const profit = Math.max(0, at.value - at.paid)
  if (at.months < 12 * term)
    return {
      tax: profit * Number(policy.fundRate),
      base: profit,
      free: 0,
      early: true,
      over: false,
    }
  const free = Math.min(
    profit,
    isaFree[account === 'isa' ? 'basic' : 'preferred'],
  )
  const base = profit - free
  return { tax: base * isaTax, base, free, early: false, over: false }
}

/** Income tax returned for the deposits so far, at the two credit rates. */
export function creditRange(p: Deposits, months: number) {
  const at = (perMille: number) =>
    byYear(p, months).reduce(
      (n, put) => n + share(Math.min(put, creditLimit), perMille),
      0,
    )
  return { low: at(creditRate.high), high: at(creditRate.low) }
}
