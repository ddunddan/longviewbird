import { findFund, type FundTicker } from './themeCatalog.ts'
import { assess, settlement, type TaxChoice } from './tax.ts'
import {
  accountName,
  isAccount,
  mostMonthlyIn,
  settleShelter,
  shelterIssue,
  type Account,
  type Shelter,
} from './shelter.ts'
import { Decimal } from 'decimal.js'
import {
  runLedger,
  type Balance,
  type Frame,
  type LedgerInput,
} from './engine.ts'

// Synthetic price paths and gross annual dividend assumptions. No provider data.
// The fourth field scales how widely a path swings, not how fast it grows.
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN })
export const assets = {
  VOO: ['S&P 500', 'ETF', '#b82941', 1, 0.016],
  QQQ: ['나스닥 100', 'ETF', '#284ad2', 1.27, 0.007],
  SCHD: ['미국 배당주', 'ETF', '#08778e', 0.76, 0.035],
  AAPL: ['애플', '개별주식', '#283146', 1.42, 0.005],
  MSFT: ['마이크로소프트', '개별주식', '#0864a0', 1.31, 0.009],
  NVDA: ['엔비디아', '개별주식', '#477708', 1.78, 0.001],
  SPY: ['S&P 500', 'ETF', '#5843b0', 1, 0.015],
  SMH: ['반도체', 'ETF', '#8740ad', 1.5, 0.006],
  // Listed in Korea. The fund already paid the 15% US tax on its dividends.
  A133690: ['TIGER 미국나스닥100', '국내 상장 ETF', '#b4530a', 1.27, 0.00595],
  A360750: ['TIGER 미국S&P500', '국내 상장 ETF', '#8f4a14', 1, 0.0136],
  A458730: [
    'TIGER 미국배당다우존스',
    '국내 상장 ETF',
    '#76600a',
    0.76,
    0.02975,
  ],
} as const
/** Korean funds and the US fund with the same index, so the same path. */
const twins = {
  A133690: 'QQQ',
  A360750: 'VOO',
  A458730: 'SCHD',
} as const
export type Korean = keyof typeof twins
export const isKorean = (id: string): id is Korean => Object.hasOwn(twins, id)
export const twinOf = (id: Korean) => twins[id]
/** The name people know. US tickers already are. */
export const label = (id: string) => (isKorean(id) ? assets[id][0] : id)
export type Ticker = keyof typeof assets | FundTicker
export const isExample = (id: string): id is keyof typeof assets =>
  Object.hasOwn(assets, id)
export const hasPast = (p: Plan) => p.holdings.every((h) => isExample(h.id))
/** Example gross dividends a year, in %. Theme funds have none on record. */
export const yieldOf = (id: string) =>
  isExample(id) ? Number((assets[id][4] * 100).toFixed(4)) : 0
export const yieldText = (p: Plan) =>
  p.holdings.map((h) => `${label(h.id)} ${yieldOf(h.id)}%`).join(' · ')
export function exampleAsset(id: Ticker) {
  if (!isExample(id)) throw Error('가상 과거 경로가 없는 종목입니다.')
  return assets[id]
}
export function themePlan(id: FundTicker, previous: Plan): Plan {
  const base = detailOf(previous)
  return {
    ...initial,
    initial: previous.initial,
    monthly: previous.monthly,
    years: previous.years,
    future: true,
    rate: 0,
    tax: 'excluded',
    holdings: [{ id, weight: 100 }],
    detail: {
      basis: 'price',
      years: yearsOf(previous),
      startFx: base?.startFx ?? 1400,
      endFx: base?.endFx ?? 1400,
      rates: { [id]: { price: 0, dividend: 0 } },
    },
  }
}
export type FutureDetail = {
  basis: 'price'
  years: number
  startFx: number
  endFx: number
  rates: Record<string, { price: number; dividend: number }>
}
export type Plan = TaxChoice & {
  /** Missing for a general account. */
  account?: Account
  detail?: FutureDetail
  holdings: { id: Ticker; weight: number }[]
  initial: number
  monthly: number
  years: number
  fixed: boolean
  future: boolean
  rate: number
}
// The legacy years/rate/fixed fields remain available when switching back.
export const detailOf = (p: Plan) => (p.future ? p.detail : undefined)
export const yearsOf = (p: Plan) => detailOf(p)?.years ?? p.years
export const maxYears = 40
const validYears = (n: number) => Number.isInteger(n) && n >= 1 && n <= maxYears
export function fxLabel(d: FutureDetail) {
  const won = (n: number) => n.toLocaleString('ko-KR') + '원'
  return d.startFx === d.endFx
    ? won(d.startFx) + ' 고정'
    : won(d.startFx) + ' → ' + won(d.endFx)
}
export const initial: Plan = {
  holdings: [
    { id: 'VOO', weight: 60 },
    { id: 'QQQ', weight: 40 },
  ],
  initial: 1000,
  monthly: 50,
  years: 10,
  fixed: false,
  future: false,
  // The long-run average that the generated past uses, before dividends.
  rate: 7,
  tax: 'standard',
}
/** What the site opens with: the largest Korean fund of each index. */
export const starter: Plan = {
  ...initial,
  holdings: [
    { id: 'A133690', weight: 50 },
    { id: 'A360750', weight: 50 },
  ],
  years: 30,
  account: 'pension',
}
export const allKorean = (p: Plan) => p.holdings.every((h) => isKorean(h.id))
export const someKorean = (p: Plan) => p.holdings.some((h) => isKorean(h.id))
export const accountOf = (p: Plan) =>
  p.account ? accountName[p.account] : '일반계좌'
/** The same plan with Korean funds, when every holding has one. */
export function koreanPlan(p: Plan): Plan | null {
  const pairs = p.holdings.map((h) => {
    if (isKorean(h.id)) return [h, h.id] as const
    const like = h.id === 'SPY' ? 'VOO' : h.id
    const id = (Object.keys(twins) as Korean[]).find((k) => twins[k] === like)
    return [h, id] as const
  })
  if (!pairs.length || pairs.some(([, id]) => !id)) return null
  const holdings: Plan['holdings'] = []
  const rates: FutureDetail['rates'] = {}
  for (const [h, id] of pairs) {
    const known = holdings.find((v) => v.id === id)
    if (known) known.weight += h.weight
    else holdings.push({ id: id!, weight: h.weight })
    if (p.detail) rates[id!] ??= p.detail.rates[h.id]
  }
  return {
    ...p,
    holdings,
    tax: p.tax === 'checked' ? 'standard' : p.tax,
    checks: undefined,
    ...(p.detail && { detail: { ...p.detail, rates } }),
  }
}
/** Deposits as the account rules count them. */
export const depositsOf = (p: Plan) => ({
  initial: p.initial,
  monthly: p.monthly,
  years: yearsOf(p),
})
/** The monthly amount that would fit the account, when only that is wrong. */
export const fittingMonthly = (p: Plan) =>
  p.account &&
  [p.initial, p.monthly, yearsOf(p)].every(Number.isInteger) &&
  shelterIssue(p.account, depositsOf(p))
    ? mostMonthlyIn(p.account, depositsOf(p))
    : null
// Very long compound scenarios can exceed the precision of a displayed integer.
export const fmt = (n: number) =>
  Math.abs(n) >= 1e15
    ? n.toLocaleString('ko-KR', {
        notation: 'compact',
        maximumSignificantDigits: 6,
      })
    : Math.round(n).toLocaleString('ko-KR')
export const signed = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '')
export const pct = (n: number) =>
  signed(n) + (Math.abs(n) * 100).toFixed(2) + '%'
/**
 * Limit one allocation so that the total never exceeds 100%. `others` holds
 * the other weights; blank (NaN) fields count as 0. A blank value stays blank
 * so the field can be cleared while typing.
 */
export function capWeight(value: number, others: number[]) {
  if (!Number.isFinite(value)) return value
  const used = others.reduce((n, w) => n + (Number.isFinite(w) ? w : 0), 0)
  return Math.min(Math.max(value, 0), Math.max(0, 100 - used))
}
export function name(p: Plan) {
  return p.holdings.map((h) => label(h.id) + ' ' + h.weight + '%').join(' · ')
}
function checkDetail(d: FutureDetail, holdings: Plan['holdings']) {
  // Treat stored conditions as untrusted. Never reinterpret a total return as
  // price growth while also crediting dividends.
  if (
    !d ||
    d.basis !== 'price' ||
    Object.keys(d).length !== 5 ||
    !d.rates ||
    typeof d.rates !== 'object' ||
    Array.isArray(d.rates) ||
    Object.keys(d.rates).length !== holdings.length
  )
    return '보유 종목별로 배당을 뺀 가격수익률과 배당률을 입력해 주세요.'
  if (!validYears(d.years))
    return `상세 투자 기간은 1~${maxYears}년의 정수로 입력해 주세요.`
  const valid = (v: number, min: number, max: number, places: number) =>
    Number.isFinite(v) &&
    v >= min &&
    v <= max &&
    v === Number(v.toFixed(places))
  for (const [label, v] of [
    ['시작', d.startFx],
    ['종료', d.endFx],
  ] as const)
    if (!valid(v, 1, 100000, 2))
      return label + ' 환율은 1~100,000원, 소수 둘째 자리까지 입력해 주세요.'
  for (const { id } of holdings) {
    const r = d.rates[id]
    if (!r || Object.keys(r).length !== 2 || !valid(r.price, -50, 50, 4))
      return (
        label(id) +
        ' 연 가격수익률은 −50~50%, 소수 넷째 자리까지 입력해 주세요.'
      )
    if (!valid(r.dividend, 0, 100, 4))
      return (
        label(id) +
        ' 연 세전 배당률은 0~100%, 소수 넷째 자리까지 입력해 주세요.'
      )
  }
  return ''
}
export function problem(p: Plan) {
  if (!Array.isArray(p.holdings) || !p.holdings.length)
    return '종목을 한 개 이상 추가해 주세요.'
  if (
    p.holdings.length > 5 ||
    new Set(p.holdings.map((h) => h.id)).size !== p.holdings.length ||
    p.holdings.some(
      (h) =>
        (!isExample(h.id) && !findFund(h.id)) ||
        !Number.isInteger(h.weight) ||
        h.weight <= 0,
    ) ||
    p.holdings.reduce((n, h) => n + h.weight, 0) !== 100
  )
    return '비중은 양의 정수로 입력하고 합계를 100%로 맞춰 주세요.'
  if (
    ![p.initial, p.monthly].every(
      (v) => Number.isInteger(v) && v >= 0 && v <= 100000,
    ) ||
    !(p.initial + p.monthly)
  )
    return '투자금은 각각 0~100,000만원의 정수로 입력하고 한 항목 이상에 금액을 넣어 주세요.'
  if (!validYears(p.years))
    return `투자 기간은 1~${maxYears}년의 정수로 입력해 주세요.`
  if (
    ![p.fixed, p.future].every((v) => typeof v === 'boolean') ||
    !Number.isFinite(p.rate) ||
    p.rate < -50 ||
    p.rate > 50 ||
    !['standard', 'checked', 'excluded'].includes(p.tax)
  )
    return '수익률은 −50~50%로 입력하고 세금 조건을 확인해 주세요.'
  if (!p.future && !hasPast(p))
    return '가상 과거 경로가 없습니다. 일별 자료나 미래 가정을 사용해 주세요.'
  const wrong = p.detail === undefined ? '' : checkDetail(p.detail, p.holdings)
  if (wrong) return wrong
  if (p.account !== undefined) {
    if (!isAccount(p.account)) return '계좌를 다시 골라 주세요.'
    const foreign = p.holdings.find((h) => !isKorean(h.id))
    if (foreign)
      return `${foreign.id}는 미국에 상장된 종목이라 ISA와 연금저축에 담을 수 없습니다. 종목을 빼거나 일반계좌를 골라 주세요.`
    const over = shelterIssue(p.account, depositsOf(p))
    if (over) return over
  }
  if (p.tax === 'checked' && someKorean(p))
    return '조건 직접 확인은 미국 상장 종목만 담은 일반계좌에서 쓸 수 있습니다. 세후 수령액 추정에서 기본 가정을 골라 주세요.'
  return ''
}
const anchors = [
  1, 1.07, 1.09, 1.19, 1.17, 1.31, 1.4, 1.33, 1.47, 1.59, 1.65, 1.85, 1.95,
  1.82, 2.08, 2.21, 2.36, 2.49, 2.29, 2.52, 2.68,
]
function noise(i: number) {
  const n = Math.sin(i * 36.61) * 56789
  return n - Math.floor(n) - 0.5
}
function rawLevel(t: number, fund: Ticker) {
  const id = isKorean(fund) ? twins[fund] : fund
  const i = Math.floor(t / 6)
  const sector = Object.keys(assets).indexOf(id)
  const dip = (m: number, width: number) => Math.exp(-(((t - m) / width) ** 2))
  const base =
    anchors[i] + (((anchors[i + 1] ?? anchors[i]) - anchors[i]) * (t % 6)) / 6
  const wiggle =
    0.048 * noise(t) +
    0.032 * noise(t + sector * 41) +
    0.018 * Math.sin(t * 0.9 + sector)
  return Math.pow(
    base *
      (1 +
        wiggle -
        0.24 * dip(51, 1.5) -
        0.175 * dip(81, 4) -
        0.085 * dip(104, 2) -
        0.095 * dip(112, 1.2)),
    exampleAsset(id)[3],
  )
}
// The synthetic history runs from 2015.12 to 2025.12.
const recorded = 120
const monthEnd = (t: number) =>
  new Date(Date.UTC(2015, 12 + t, 0)).toISOString().slice(0, 10)
// Percent a year, before dividends, for every synthetic asset. The S&P 500
// price index compounded at about 7.5% from 1957 to 2025; this is rounded down.
export const longRunGrowth = 7
// Starts of the 10, 5, 3 and 1 year periods, and the end. Swings cancel out
// between them, so each of those periods averages the same annual growth.
const knots = [0, 60, 84, 108, recorded]
function swing(t: number, id: Ticker) {
  if (t <= 0 || knots.includes(t)) return 1
  const next = knots.findIndex((k) => k > t)
  const [a, b] = [knots[next - 1], knots[next]]
  const from = rawLevel(a, id)
  const line = from * (rawLevel(b, id) / from) ** ((t - a) / (b - a))
  return rawLevel(t, id) / line
}
export type Fill = {
  months: number
  from: string
  until: string
  rate: number
}
/** Months before the recorded history, generated at the long-run average. */
export function fillOf(p: Plan): Fill | null {
  const months = p.future ? 0 : 12 * p.years - recorded
  if (months <= 0) return null
  return {
    months,
    from: monthEnd(-months),
    until: monthEnd(0),
    rate: longRunGrowth,
  }
}
export type Row = Balance & {
  month: number
  label: string
  drop: number
  peak: number
  /** Tax of an ISA or pension account; null in a general account. */
  shelter: Shelter | null
}
function observations(p: Plan, tax: LedgerInput['tax']): LedgerInput {
  const weights = Object.fromEntries(
    p.holdings.map(({ id, weight }) => [id, weight]),
  )
  const frames: Frame[] = []
  const detail = detailOf(p)
  // Preserve the ledger's full fractional precision for detailed projections.
  // Rounding per-share amounts early amplifies error when multiplied by shares
  // and FX. Keep the legacy paths' exported decimal strings unchanged.
  const places = detail ? 40 : 24
  const months = 12 * yearsOf(p)
  const monthlyGrowth = (rate: number) =>
    new D(rate).div(100).plus(1).pow(new D(1).div(12))
  const assumptions = p.holdings.map(({ id }) => ({
    id,
    growth: monthlyGrowth(detail ? detail.rates[id].price : p.rate),
    annualYield: new D(detail ? detail.rates[id].dividend : yieldOf(id)).div(
      100,
    ),
  }))
  const trend = monthlyGrowth(longRunGrowth)
  // A single USD/KRW path applies to every position. Pin both endpoints.
  const fxStep =
    detail && new D(detail.endFx).div(detail.startFx).pow(new D(1).div(months))
  for (let m = 0; m <= months; m++) {
    const t = recorded - months + m
    // Hold the first recorded rate before the history starts.
    const known = Math.max(t, 0)
    const date = monthEnd(p.future ? 132 + m : t)
    const fx =
      detail && fxStep
        ? (m === months
            ? new D(detail.endFx)
            : fxStep.pow(m).times(detail.startFx)
          ).toFixed(places)
        : p.future || p.fixed
          ? '1400'
          : (
              1210 +
              1.34 * known +
              42 * Math.sin(known / 10) +
              21 * noise(known)
            ).toFixed(6)
    const prices: Record<string, string> = {}
    const dividends: NonNullable<Frame['dividends']> = []
    for (const { id, growth, annualYield } of assumptions) {
      const price = p.future
        ? growth.pow(m).times(100)
        : trend.pow(t).times(100).times(swing(t, id))
      prices[id] = price.toFixed(places)
      if (m > 0 && annualYield.gt(0))
        dividends.push({
          id,
          payDate: date,
          perShare: price.times(annualYield).div(12).toFixed(places),
        })
    }
    frames.push({
      date,
      fx,
      prices,
      deposit: String(10000 * (m ? p.monthly : p.initial)),
      dividends,
    })
  }
  const local = p.holdings.map((h) => h.id).filter(isKorean)
  return {
    weights,
    frames,
    account: p.account ? 'sheltered' : 'general',
    priceBasis: 'raw',
    tax: p.account ? 'excluded' : tax,
    ...(local.length > 0 && { local }),
  }
}

// Deposits are nonnegative and equally spaced. Terminal value increases
// monotonically with the monthly growth factor, so the positive root is unique.
function annualIRR(plan: Plan, end: number, n: number) {
  const start = plan.initial * 10000
  const monthly = plan.monthly * 10000
  if (end === start + n * monthly) return 0
  // Geometric sum of end-of-month contributions, including the final deposit.
  const terminal = (factor: Decimal) => {
    const scale = factor.pow(n)
    const annuity = factor.eq(1)
      ? new D(n)
      : scale.minus(1).div(factor.minus(1))
    return scale.times(start).plus(annuity.times(monthly))
  }
  let lo = new D(0),
    hi = new D(2)
  while (terminal(hi).lt(end)) hi = hi.times(2)
  for (let i = 0; i < 86; i++) {
    const mid = lo.plus(hi).div(2)
    if (terminal(mid).lt(end)) lo = mid
    else hi = mid
  }
  return lo.plus(hi).div(2).pow(12).minus(1).toNumber()
}
export function simulate(p: Plan) {
  const issue = problem(p)
  if (issue) throw Error(issue)
  const scope = assess(p, 'monthly')
  const input = observations(p, scope.tax)
  const { rows: balances, ledger } = runLedger(input)
  let peak = 0
  const rows: Row[] = balances.map((b, month) => {
    if (b.unit >= balances[peak].unit) peak = month
    const shelter =
      p.account && !scope.issue
        ? settleShelter(p.account, depositsOf(p), { ...b, months: month })
        : null
    return {
      ...b,
      ...(shelter && {
        takeHome: b.value - shelter.tax,
        totalTax: b.withheld + shelter.tax,
        netProfit: b.value - shelter.tax - b.paid,
      }),
      shelter,
      month,
      peak,
      label: p.future
        ? month
          ? month + '개월 차'
          : '시작'
        : b.date.slice(0, 7).replace('-', '.'),
      drop: b.unit / balances[peak].unit - 1,
    }
  })
  const investorAnnual = annualIRR(p, rows.at(-1)!.value, rows.length - 1)
  return {
    input,
    rows,
    ledger,
    investorAnnual,
    filled: fillOf(p),
    assessment: settlement(scope, rows.at(-1)!),
  }
}
/** The same result seen after this many months. Every amount in a row already
 * assumes a sale in that month, so nothing is simulated again. */
export function cutAt(
  result: ReturnType<typeof simulate>,
  p: Plan,
  months: number,
): ReturnType<typeof simulate> {
  const rows = result.rows.slice(0, months + 1)
  const end = rows.at(-1)!
  return {
    ...result,
    rows,
    investorAnnual: annualIRR(p, end.value, months),
    assessment: settlement(assess(p, 'monthly'), end),
  }
}
/** Shift only the assumed price growth; every other condition stays equal. */
export function scenarioPlans(plan: Plan, spread: number) {
  const shift = (step: number): Plan => {
    if (!step) return plan
    const move = (rate: number) =>
      Math.max(-50, Math.min(50, Number((rate + step).toFixed(4))))
    const detail = detailOf(plan)
    if (!detail) return { ...plan, rate: move(plan.rate) }
    const rates = Object.fromEntries(
      Object.entries(detail.rates).map(([id, r]) => [
        id,
        { ...r, price: move(r.price) },
      ]),
    )
    return { ...plan, detail: { ...detail, rates } }
  }
  return [
    { id: 'low', name: '비관', plan: shift(-spread) },
    { id: 'mid', name: '보통', plan },
    { id: 'high', name: '낙관', plan: shift(spread) },
  ] as const
}
export function preview(p: Plan) {
  return simulate(p).rows
}
export function episodes(rows: Row[]) {
  const events: { start: Row; low: Row; recovered?: Row }[] = []
  for (const r of rows) {
    const last = events.at(-1)
    if (last && !last.recovered) {
      if (r.unit >= last.start.unit) last.recovered = r
      else if (r.unit < last.low.unit) last.low = r
    } else if (r.drop < -1e-10) events.push({ start: rows[r.peak], low: r })
  }
  return events.sort((a, b) => a.low.drop - b.low.drop)
}
