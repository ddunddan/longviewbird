import { policy } from './tax.ts'
import { gainsTax, monthlyFactor } from './wallet.ts'

/** Amounts are typed in 만원 and calculated in won. */
export type Harvest = {
  value: number // what the account is worth now
  cost: number // what those shares were bought for
  monthly: number
  years: number
  growth: number
  fee: number // % of the amount sold and bought back
}
export const harvestPolicy = 'KR-HARVEST-2027.1'
export const example: Harvest = {
  value: 3000,
  cost: 2000,
  monthly: 50,
  years: 10,
  growth: 5,
  fee: 0.2,
}

export function harvestIssue(p: Harvest) {
  const whole = (n: number, lo: number, hi: number) =>
    Number.isInteger(n) && n >= lo && n <= hi
  if (!whole(p.value, 0, 1_000_000) || !whole(p.cost, 0, 1_000_000))
    return '지금 평가액과 산 금액은 각각 0~1,000,000만원의 정수로 입력하세요.'
  if (!p.value !== !p.cost)
    return '지금 가진 주식이 있으면 평가액과 산 금액을 둘 다 입력하고, 없으면 둘 다 0으로 두세요.'
  if (!whole(p.monthly, 0, 10_000))
    return '매월 투자금은 0~10,000만원의 정수로 입력하세요.'
  if (!(p.value + p.monthly))
    return '지금 평가액이나 매월 투자금 중 하나는 입력하세요.'
  if (!whole(p.years, 1, 40)) return '투자 기간은 1~40년의 정수로 입력하세요.'
  if (!Number.isFinite(p.growth) || p.growth < -20 || p.growth > 20)
    return '연 수익률은 −20~20% 사이로 입력하세요.'
  if (!Number.isFinite(p.fee) || p.fee < 0 || p.fee > 5)
    return '팔고 다시 사는 비용은 0~5%로 입력하세요.'
  return ''
}

/** Smallest sale that realizes the yearly exemption, or the whole gain. */
export function saleFor(value: number, cost: number) {
  const gain = Math.max(0, Math.min(value - cost, policy.exemption))
  return { gain, sold: gain && (value * gain) / (value - cost) }
}

export type HarvestYear = {
  year: number
  gain: number
  sold: number
  fee: number
  value: number
  cost: number
}
/** The same account sold once at the end, with or without yearly sales. */
function run(p: Harvest, yearly: boolean) {
  const factor = monthlyFactor(p.growth)
  let value = 10_000 * p.value
  let cost = 10_000 * p.cost
  const rows: HarvestYear[] = []
  for (let year = 1; year <= p.years; year++) {
    for (let m = 0; m < 12; m++) {
      value = value * factor + 10_000 * p.monthly
      cost += 10_000 * p.monthly
    }
    // Everything is sold in the last year anyway.
    if (!yearly || year === p.years) continue
    const { gain, sold } = saleFor(value, cost)
    const fee = (sold * p.fee) / 100
    // The buy-back is smaller by the fee, which is not deducted from the gain.
    cost += gain - fee
    value -= fee
    rows.push({ year, gain, sold, fee, value, cost })
  }
  const gain = value - cost
  const tax = gainsTax * Math.max(0, gain - policy.exemption)
  return {
    value,
    cost,
    gain,
    tax,
    net: value - tax,
    fees: rows.reduce((n, r) => n + r.fee, 0),
    rows,
  }
}
export function runHarvest(p: Harvest) {
  const issue = harvestIssue(p)
  if (issue) throw Error(issue)
  const once = run(p, false)
  const each = run(p, true)
  return {
    once,
    each,
    paid: 10_000 * (p.cost + 12 * p.monthly * p.years),
    more: each.net - once.net,
    used: each.rows.filter((r) => r.gain > 0).length,
    now: saleFor(10_000 * p.value, 10_000 * p.cost),
  }
}
export type HarvestResult = ReturnType<typeof runHarvest>
