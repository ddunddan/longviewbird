import {
  ageRate,
  creditRate,
  lowTaxLimit,
  share,
  separateRate,
} from './pension.ts'
import { policy } from './tax.ts'
import { gainsTax, monthlyFactor, wallet } from './wallet.ts'

/** What happens to the ISA once its three-year contract can end. */
export type Route = 'keep' | 'renew' | 'pension'
/** 만원 a month. What is left of the monthly total goes to a general account. */
export type Share = { pension: number; isa: number; route: Route }
export type Split = {
  age: number
  monthly: number
  years: number
  growth: number
  payout: number
  credit: 'low' | 'high' | 'none'
  isa: 'basic' | 'preferred'
  harvest: boolean
  reinvest: boolean
  items: Share[]
}
export const splitPolicy = 'KR-SPLIT-2027.1'
export const splitNames = ['A', 'B', 'C']
export const example: Split = {
  age: 30,
  monthly: 100,
  years: 30,
  growth: 5,
  payout: 30,
  credit: 'low',
  isa: 'basic',
  harvest: false,
  reinvest: false,
  items: [
    { pension: 0, isa: 0, route: 'keep' },
    { pension: 50, isa: 0, route: 'keep' },
    { pension: 50, isa: 50, route: 'keep' },
  ],
}
export const isaYear = 20_000_000
export const isaTotal = 100_000_000
export const isaTax = 0.099
export const isaFree = { basic: 2_000_000, preferred: 4_000_000 }
export const term = 3
const pensionCredit = 6_000_000
const mostTransferCredit = 3_000_000

/** Conditions shared by every split. */
export function splitIssue(s: Split) {
  const whole = (n: number, lo: number, hi: number) =>
    Number.isInteger(n) && n >= lo && n <= hi
  if (!whole(s.age, 0, 80)) return '지금 나이는 0~80세의 정수로 입력하세요.'
  if (!whole(s.monthly, 1, 10_000))
    return '매월 넣는 돈은 1~10,000만원의 정수로 입력하세요.'
  if (!whole(s.years, 3, 40))
    return '넣는 기간은 3~40년의 정수로 입력하세요. ISA는 3년을 채워야 세금 혜택을 받습니다.'
  if (!Number.isFinite(s.growth) || s.growth < -20 || s.growth > 20)
    return '연 수익률은 −20~20% 사이로 입력하세요.'
  if (!whole(s.payout, 10, 40))
    return '연금을 나눠 받는 기간은 10~40년의 정수로 입력하세요. 더 짧으면 한 해에 받을 수 있는 한도를 넘어 세금이 늘어납니다.'
  return ''
}
export function shareIssue(s: Split, p: Share) {
  const whole = (n: number, hi: number) =>
    Number.isInteger(n) && n >= 0 && n <= hi
  if (!whole(p.pension, 150))
    return '연금저축은 매월 0~150만원의 정수로 입력하세요. 한 해 1,800만원까지만 넣을 수 있습니다.'
  if (!whole(p.isa, 166))
    return 'ISA는 매월 0~166만원의 정수로 입력하세요. 한 해 2,000만원까지만 넣을 수 있습니다.'
  if (p.isa && s.age < 19)
    return 'ISA는 만 19세부터 가입한다고 봅니다. 19세 미만이면 ISA를 0으로 두세요.'
  if (p.pension + p.isa > s.monthly)
    return `연금저축과 ISA를 더하면 ${p.pension + p.isa}만원으로, 매월 넣는 돈 ${s.monthly}만원보다 많습니다.`
  return ''
}

/** Yearly pension payments with no growth left, so every account is compared
 * at the same moment. Money that never got a credit leaves first, untaxed. */
export function payOut(
  value: number,
  free: number,
  start: number,
  payout: number,
) {
  const gross = value / payout
  let untaxed = Math.min(free, value)
  let tax = 0
  let over = false
  for (let i = 0; i < payout; i++) {
    const part = Math.min(untaxed, gross)
    untaxed -= part
    const taxable = gross - part
    const high = taxable > lowTaxLimit + 1e-6
    over ||= high
    tax += (taxable * (high ? separateRate : ageRate(start + i))) / 1000
  }
  return { tax, over }
}

/** Month-by-month result in won of one way to split the deposits. */
export function runSplit(s: Split, p: Share) {
  const issue = splitIssue(s) || shareIssue(s, p)
  if (issue) throw Error(issue)
  const factor = monthlyFactor(s.growth)
  const rest = 10_000 * (s.monthly - p.pension - p.isa)
  const general = wallet(0)
  const isa = { value: 0, paid: 0, opened: 0 }
  const pension = { value: 0, free: 0 }
  const paid = { general: 0, isa: 0, pension: 0 }
  let isaPaidTax = 0
  let moved = 0 // from a finished ISA into the pension account
  let renewed = 0
  let refunds = 0
  let lastRefund = 0
  let kept = 0 // refunds left in cash
  let full: number | null = null // first month the ISA cannot take it all

  const settleIsa = () => {
    const tax = isaTax * Math.max(0, isa.value - isa.paid - isaFree[s.isa])
    isaPaidTax += tax
    return isa.value - tax
  }
  for (let year = 0; year < s.years; year++) {
    let transfer = 0
    // A new contract starts only when it can also reach three years.
    if (
      p.isa &&
      p.route !== 'keep' &&
      year - isa.opened === term &&
      s.years - year >= term
    ) {
      const net = settleIsa()
      // Keep room for this year's own deposits.
      const back =
        p.route === 'renew' ? Math.min(net, isaYear - 120_000 * p.isa) : 0
      Object.assign(isa, { value: back, paid: back, opened: year })
      if (p.route === 'renew') general.add(net - back)
      else {
        transfer = net
        pension.value += net
        moved += net
      }
      renewed++
    }
    for (let m = 1; m <= 12; m++) {
      general.grow(factor)
      isa.value *= factor
      pension.value *= factor
      const room =
        Math.min(isaTotal, isaYear * (year - isa.opened + 1)) - isa.paid
      const put = Math.min(10_000 * p.isa, room)
      if (put < 10_000 * p.isa) full ??= 12 * year + m
      isa.value += put
      isa.paid += put
      pension.value += 10_000 * p.pension
      const spill = rest + 10_000 * p.isa - put
      general.add(spill)
      paid.isa += put
      paid.pension += 10_000 * p.pension
      paid.general += spill
      // Last year's refund arrives around the end of March.
      if (m === 3) {
        if (s.reinvest) general.add(lastRefund)
        else kept += lastRefund
      }
    }
    const put = 120_000 * p.pension + transfer
    const limit = pensionCredit + Math.min(transfer / 10, mostTransferCredit)
    const credited = s.credit === 'none' ? 0 : Math.min(put, limit)
    lastRefund = share(credited, creditRate[s.credit])
    refunds += lastRefund
    pension.free += put - credited
    // The last year ends with the sale of everything instead.
    if (s.harvest && year < s.years - 1) general.harvest()
  }
  kept += lastRefund
  const gain = general.value - general.cost
  const generalTax = gainsTax * Math.max(0, gain - policy.exemption)
  const isaNet = settleIsa()
  const opened = p.pension ? 0 : term
  const start = Math.max(55, s.age + opened + 5, s.age + s.years)
  const out = payOut(pension.value, pension.free, start, s.payout)
  const pensionNet = pension.value - out.tax
  const ready = general.value - generalTax + isaNet + kept
  return {
    paid,
    totalPaid: 120_000 * s.monthly * s.years,
    general: {
      value: general.value,
      tax: generalTax,
      net: general.value - generalTax,
    },
    isa: { value: isa.value, tax: isaPaidTax, net: isaNet },
    pension: {
      value: pension.value,
      tax: out.tax,
      net: pensionNet,
      over: out.over,
      start,
      monthly: pensionNet / (12 * s.payout),
    },
    refunds,
    kept,
    moved,
    renewed,
    full,
    /** Won that can be used when the deposits end. */
    ready,
    total: ready + pensionNet,
    taxes: generalTax + isaPaidTax + out.tax,
  }
}
export type SplitResult = ReturnType<typeof runSplit>
