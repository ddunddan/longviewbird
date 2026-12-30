export type Pension = {
  age: number
  initial: number // 만원
  monthly: number // 만원
  years: number
  growth: number
  start: number
  payout: number
  payoutGrowth: number
  credit: 'low' | 'high' | 'none'
  reinvest: boolean
}
export const pensionPolicy = 'KR-PENSION-2027.1'
export const example: Pension = {
  age: 30,
  initial: 0,
  monthly: 50,
  years: 30,
  growth: 5,
  start: 60,
  payout: 20,
  payoutGrowth: 3,
  credit: 'low',
  reinvest: false,
}
export const annualLimit = 18_000_000
export const creditLimit = 6_000_000
export const lowTaxLimit = 15_000_000
// Per mille. Income tax only: the local 10% on top applies until 2026-12-31.
// If a law extends it, these become 165 and 132 (docs/tax-2027.md).
export const creditRate = { low: 150, high: 120, none: 0 }
// Per mille, national plus local income tax.
export const separateRate = 165
export const ageRate = (age: number) => (age < 70 ? 55 : age < 80 ? 44 : 33)
export const share = (won: number, perMille: number) =>
  Math.floor((won * perMille + 500) / 1000)

// Ages are counted on 1 January, so every plan year is one tax year.
const eligible = (p: Pension) => Math.max(55, p.age + 5)
/** Shortest payout that can finish inside the yearly receiving limits. */
const shortest = (p: Pension, start = p.start) =>
  Math.max(1, 10 - (start - eligible(p)))

export type Issue = {
  text: string
  fix?: { label: string; change: Partial<Pension> }
}
export function pensionIssue(p: Pension): Issue | null {
  const whole = (n: number, lo: number, hi: number) =>
    Number.isInteger(n) && n >= lo && n <= hi
  const rate = (n: number) => Number.isFinite(n) && n >= -20 && n <= 20
  if (!whole(p.age, 0, 80))
    return { text: '지금 나이는 0~80세의 정수로 입력하세요.' }
  if (!whole(p.initial, 0, 1800) || !whole(p.monthly, 0, 150))
    return {
      text: '처음 넣는 돈은 0~1,800만원, 매월 납입은 0~150만원의 정수로 입력하세요. 연금계좌에는 한 해 1,800만원까지만 넣을 수 있습니다.',
    }
  if (!(p.initial + p.monthly))
    return { text: '처음 넣는 돈이나 매월 납입 중 하나는 입력하세요.' }
  if (p.initial + 12 * p.monthly > 1800)
    return {
      text: '첫해에 넣는 돈이 연금계좌 납입 한도 1,800만원을 넘습니다.',
      fix: {
        label: `처음 넣는 돈을 ${1800 - 12 * p.monthly}만원으로`,
        change: { initial: 1800 - 12 * p.monthly },
      },
    }
  if (!whole(p.years, 1, 40))
    return { text: '납입 기간은 1~40년의 정수로 입력하세요.' }
  if (!rate(p.growth) || !rate(p.payoutGrowth))
    return { text: '연 수익률은 −20~20% 사이로 입력하세요.' }
  if (!whole(p.start, 0, 120) || !whole(p.payout, 1, 40))
    return { text: '받기 시작하는 나이와 1~40년의 받는 기간을 입력하세요.' }
  const from = Math.max(eligible(p), p.age + p.years)
  if (p.start < from)
    return {
      text:
        p.start < eligible(p)
          ? '연금은 만 55세가 넘고 가입한 지 5년이 지나야 받을 수 있습니다.'
          : '받기 시작하는 나이가 납입이 끝나는 나이보다 빠릅니다.',
      fix: {
        label: `${from}세부터 받기`,
        change: {
          start: from,
          payout: Math.max(p.payout, shortest(p, from)),
        },
      },
    }
  if (p.payout < shortest(p))
    return {
      text: `한 해에 연금으로 받을 수 있는 한도가 있어 ${p.start}세부터는 ${shortest(p)}년 이상 나눠 받아야 합니다. 더 빨리 꺼낸 돈에는 16.5% 세금이 붙습니다.`,
      fix: {
        label: `${shortest(p)}년 동안 받기`,
        change: { payout: shortest(p) },
      },
    }
  return null
}

export type PensionYear = {
  age: number
  opening: number
  paidIn: number
  refund: number
  reinvested: number
  gross: number
  taxable: number
  tax: number
  net: number
  rate: number // per mille applied to the taxable part
  capped: boolean
  closing: number
}

/** Month-by-month balance of one new pension account. Check the issue first. */
export function runPension(p: Pension) {
  const issue = pensionIssue(p)
  if (issue) throw Error(issue.text)
  const rows: PensionYear[] = []
  const factor = (rate: number) => (1 + rate / 100) ** (1 / 12)
  const saving = factor(p.growth)
  const paying = factor(p.payoutGrowth)
  let balance = 0
  // Principal that never received a tax credit. It leaves first and untaxed.
  let untaxed = 0
  let lastRefund = 0
  const end = p.start + p.payout
  for (let age = p.age; age < end; age++) {
    const index = age - p.age
    const row: PensionYear = {
      age,
      opening: index ? balance : 10000 * p.initial,
      paidIn: 0,
      refund: 0,
      reinvested: 0,
      gross: 0,
      taxable: 0,
      tax: 0,
      net: 0,
      rate: 0,
      capped: false,
      closing: 0,
    }
    if (age < p.start) {
      const open = index < p.years
      if (open) {
        row.paidIn = 10000 * (12 * p.monthly + (index ? 0 : p.initial))
        if (p.reinvest)
          row.reinvested = Math.min(lastRefund, annualLimit - row.paidIn)
        const credited =
          p.credit === 'none'
            ? 0
            : Math.min(creditLimit, row.paidIn + row.reinvested)
        row.refund = share(credited, creditRate[p.credit])
        untaxed += row.paidIn + row.reinvested - credited
        if (!index) balance = 10000 * p.initial
      }
      for (let m = 1; m <= 12; m++) {
        balance *= saving
        if (open) balance += 10000 * p.monthly
        // Last year's refund goes back in at the end of March.
        if (m === 3) balance += row.reinvested
      }
      lastRefund = row.refund
    } else {
      // Level payments over the months left, at the start of each month.
      const months = 12 * (end - age)
      const annuity =
        paying === 1 ? months : (1 - paying ** -months) / (1 - 1 / paying)
      const level = balance / annuity
      const order = age - eligible(p) + 1
      const limit = order > 10 ? Infinity : balance / (11 - order) / 10
      const payment = Math.min(level, limit)
      row.capped = limit < level
      let free = 0
      for (let m = 0; m < 12; m++) {
        // A loss reduces credited money first, untaxed principal last.
        untaxed = Math.min(untaxed, balance)
        const part = Math.min(untaxed, payment)
        untaxed -= part
        free += part
        balance = Math.max(0, balance - payment) * paying
      }
      row.gross = Math.round(12 * payment)
      row.taxable = Math.max(0, row.gross - Math.round(free))
      row.rate = row.taxable > lowTaxLimit ? separateRate : ageRate(age)
      row.tax = share(row.taxable, row.rate)
      row.net = row.gross - row.tax
    }
    row.closing = balance
    rows.push(row)
  }
  const sum = (
    key: 'paidIn' | 'refund' | 'reinvested' | 'gross' | 'tax' | 'net',
  ) => rows.reduce((n, r) => n + r[key], 0)
  const received = rows.slice(p.start - p.age)
  return {
    rows,
    received,
    atStart: received[0].opening,
    paid: sum('paidIn'),
    refunds: sum('refund'),
    reinvested: sum('reinvested'),
    gross: sum('gross'),
    tax: sum('tax'),
    net: sum('net'),
    over: received.filter((r) => r.taxable > lowTaxLimit).length,
    capped: received.filter((r) => r.capped).length,
  }
}
export type PensionResult = ReturnType<typeof runPension>

/** Fewest payout years, up to age 100, that keep every year at the low rates. */
export function lowTaxPayout(p: Pension) {
  if (!runPension(p).over) return null
  for (let n = p.payout + 1; n <= 40 && p.start + n <= 100; n++)
    if (!runPension({ ...p, payout: n }).over) return n
  return null
}

/** Same plan with both growth assumptions moved together. */
export function pensionCases(p: Pension, spread = 2) {
  return [
    ['비관', -spread],
    ['보통', 0],
    ['낙관', spread],
  ].map(([name, step]) => {
    const move = (n: number) =>
      Math.max(-20, Math.min(20, Number((n + Number(step)).toFixed(4))))
    const plan = {
      ...p,
      growth: move(p.growth),
      payoutGrowth: move(p.payoutGrowth),
    }
    return { name: String(name), plan, result: runPension(plan) }
  })
}

/** Same deposits, end of saving and payout, but the account opens later. */
export function lateStarts(p: Pension) {
  const target = runPension(p).atStart
  const plans = [10, 5, 3, 1]
    .filter((delay) => delay < p.years)
    .map((delay) => ({
      delay,
      plan: { ...p, age: p.age + delay, years: p.years - delay },
    }))
    .filter(({ plan }) => !pensionIssue(plan))
    .slice(0, 2)
    .reverse()
  return plans.map(({ delay, plan }) => {
    const reaches = (monthly: number) =>
      runPension({ ...plan, monthly }).atStart >= target
    // Smallest whole 만원 a month that catches up inside the yearly limit.
    let low = p.monthly
    let high = Math.min(150, Math.floor((1800 - p.initial) / 12))
    const possible = reaches(high)
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if (reaches(middle)) high = middle
      else low = middle + 1
    }
    return {
      delay,
      plan,
      result: runPension(plan),
      catchUp: possible ? high : null,
    }
  })
}
export type LateStart = ReturnType<typeof lateStarts>[number]
