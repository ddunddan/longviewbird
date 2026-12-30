import { exampleMarket } from './example.ts'
import { assess, settlement, type TaxChoice } from './tax.ts'
import { Decimal } from 'decimal.js'
import { runLedger, type Frame } from './engine.ts'
import type { Row } from './demo.ts'

type Series = Record<string, string>
type Instrument = {
  priceBasis?: 'raw'
  prices: Series
  adjusted: Series
  splits: Series
  dividends: { date: string; payDate: string | null; perShare: string }[]
}
export type Market = {
  priceBasis?: 'raw'
  version: 1
  asOf: string
  source: string
  fx: Series
  instruments: Record<string, Instrument>
  sessions?: string[]
}
export type Strategy = Partial<TaxChoice> & {
  weights: Record<string, number>
  initial: number
  monthly: number
  fixed: boolean
  start: string
  end: string
}
const DAY = 86400000
const day = (d: string) => Date.parse(d) / DAY
const iso = (d: number) => new Date(d * DAY).toISOString().slice(0, 10)
function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message)
}
function validDate(d: string) {
  ensure(
    typeof d === 'string' &&
      /^\d{4}-\d\d-\d\d$/.test(d) &&
      Number.isFinite(day(d)) &&
      iso(day(d)) === d,
    '유효하지 않은 일자입니다.',
  )
}
function checkSeries(series: Series, name: string) {
  ensure(
    series && typeof series === 'object' && !Array.isArray(series),
    name + ' 항목이 없습니다.',
  )
  for (const [d, n] of Object.entries(series)) {
    validDate(d)
    ensure(
      typeof n === 'string' &&
        /^\d{1,16}(\.\d{1,40})?$/.test(n) &&
        Number(n) > 0,
      name + '의 ' + d + ' 값이 잘못되었습니다.',
    )
  }
}
// Older v1 files rely on the schema's raw-close convention. A declared
// adjustment is never safe, even if there are no events in this window.
function checkBasis(m: Market, id: string) {
  const a = m.instruments[id]
  ensure(
    [m.priceBasis, a.priceBasis].every((v) => v === undefined || v === 'raw'),
    id + ' 분할·배당 조정 전 원종가만 사용할 수 있습니다.',
  )
  if (m.priceBasis || a.priceBasis || !a.dividends.length) return
  const dates = Object.keys(a.prices)
  const first = dates.reduce((x, y) => (x < y ? x : y))
  if (a.dividends.some((e) => e.date > first))
    ensure(
      dates.some(
        (d) => !a.adjusted[d] || !new Decimal(a.prices[d]).eq(a.adjusted[d]),
      ),
      id +
        ' 배당이 있지만 원종가와 수정종가가 모두 같습니다. 원종가를 확인한 뒤 priceBasis를 "raw"로 지정해 주세요.',
    )
}
function checkDividends(id: string, asset: Instrument) {
  const payments = new Map<string, Set<string | null>>()
  for (const event of asset.dividends) {
    ensure(
      event && typeof event === 'object',
      id + ' 배당 내역을 확인해 주세요.',
    )
    const { date, payDate, perShare } = event
    checkSeries({ [date]: perShare }, id + ' 주당 배당')
    if (payDate !== null) validDate(payDate)
    ensure(
      asset.prices[date] && (payDate === null || payDate >= date),
      id + ' 배당 날짜 오류입니다.',
    )
    // Separate payments on one ex-date require distinct, known pay dates.
    const seen = payments.get(date)
    if (!seen) payments.set(date, new Set([payDate]))
    else {
      ensure(
        payDate !== null && !seen.has(null) && !seen.has(payDate),
        id + ' ' + date + ' 배당 중복 여부와 지급일을 확인해 주세요.',
      )
      seen.add(payDate)
    }
  }
}
export function parseMarket(raw: unknown): Market {
  const m = raw as Market
  ensure(
    m?.version === 1 &&
      typeof m.source === 'string' &&
      m.source.trim() &&
      m.source.length <= 140 &&
      m.instruments,
    'Longviewbird 일별 자료 v1 형식이 필요합니다.',
  )
  validDate(m.asOf)
  ensure(
    m.asOf <= new Date().toISOString().slice(0, 10),
    '미래 기준일은 사용할 수 없습니다.',
  )
  checkSeries(m.fx, '환율')
  const ids = Object.keys(m.instruments)
  ensure(ids.length > 0 && ids.length <= 60, '1~60개 종목을 지원합니다.')
  if (m.sessions !== undefined) {
    ensure(
      Array.isArray(m.sessions) && m.sessions.length > 0,
      '거래일 목록을 확인해 주세요.',
    )
    m.sessions.forEach((d, i) => {
      validDate(d)
      ensure(!i || m.sessions![i - 1] < d, '거래일 순서가 잘못되었습니다.')
    })
  }
  const calendar = m.sessions ? new Set(m.sessions) : null
  for (const id of ids) {
    ensure(/^[A-Z][A-Z0-9.-]{0,14}$/.test(id), '종목 기호를 확인해 주세요.')
    const a = m.instruments[id]
    ensure(a && typeof a === 'object', id + '의 시세 자료가 올바르지 않습니다.')
    checkSeries(a.prices, id + ' 원종가')
    checkSeries(a.adjusted, id + ' 수정종가')
    checkSeries(a.splits, id + ' 분할')
    const dates = Object.keys(a.prices)
    ensure(
      dates.length &&
        dates.every(
          (d) =>
            d <= m.asOf &&
            (!calendar || calendar.has(d)) &&
            a.adjusted[d] &&
            ![0, 6].includes(new Date(d).getUTCDay()),
        ) &&
        dates.length === Object.keys(a.adjusted).length,
      id + ' 종가·수정종가의 거래일 또는 기준일이 맞지 않습니다.',
    )
    ensure(
      Array.isArray(a.dividends) &&
        Object.keys(a.splits).every((d) => a.prices[d]),
      id + ' 기업행사 자료가 올바르지 않습니다.',
    )
    checkDividends(id, a)
    checkBasis(m, id)
  }
  return m
}
export const monthNumber = (ym: string) =>
  Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5)) - 1
export function shift(ym: string, months: number) {
  const n = monthNumber(ym) + months
  return Math.floor(n / 12) + '-' + String((n % 12) + 1).padStart(2, '0')
}
export function coverage(m: Market, ids: string[]) {
  const periods = ids.map((id) => {
    const item = m.instruments[id]
    ensure(item, id + ' 자료가 없습니다.')
    const dates = Object.keys(item.prices).sort()
    return { id, first: dates[0], last: dates.at(-1)! }
  })
  ensure(periods.length && periods.length <= 5, '종목을 1~5개 선택해 주세요.')
  const first = periods
    .map((p) => p.first)
    .sort()
    .at(-1)!
  const last = periods.map((p) => p.last).sort()[0]
  // Only finalized calendar months. A mid-month snapshot cannot certify month-end.
  const final = last.slice(0, 7)
  const incomplete =
    (final === m.asOf.slice(0, 7) &&
      iso(day(m.asOf) + 1).slice(0, 7) === final) ||
    day(shift(final, 1) + '-01') - day(last) > 5
  const end = incomplete ? shift(final, -1) : final
  return { periods, first, last, start: first.slice(0, 7), end }
}

// ACT/365, all cash flows are deposits, one positive liquidation value.
function investorRate(frames: Frame[], value: number) {
  const finish = day(frames.at(-1)!.date)
  const flows = frames
    .filter((f) => Number(f.deposit))
    .map((f) => ({
      years: (finish - day(f.date)) / 365,
      amount: Number(f.deposit),
    }))
  if (!flows.some((f) => f.years > 0))
    return { investorAnnual: null, rateIssue: 'duration' as const }
  const unavailable = { investorAnnual: null, rateIssue: 'precision' as const }
  const total = (logRate: number) =>
    flows.reduce((s, f) => s + f.amount * Math.exp(logRate * f.years), 0)
  if (total(0) === value) return { investorAnnual: 0, rateIssue: null }
  let low = -40,
    high = Math.log(Number.MAX_VALUE / 100)
  if (total(low) >= value || total(high) <= value) return unavailable
  for (let i = 0; i < 80; i++) {
    const mid = (low + high) / 2
    if (total(mid) < value) low = mid
    else high = mid
  }
  const rate = Math.expm1((low + high) / 2)
  // Near -100%, rounding a valid log root to a JS rate can destroy it.
  if (
    rate <= -1 ||
    Math.abs(total(Math.log1p(rate)) - value) > Math.max(0.01, value * 1e-12)
  )
    return unavailable
  return { investorAnnual: rate, rateIssue: null }
}

export function backtest(market: Market, plan: Strategy) {
  return evaluate(market, plan, 'file')
}

export function backtestExample(
  fx: Market['fx'],
  asOf: string,
  plan: Strategy,
) {
  return evaluate(exampleMarket(fx, asOf), plan, 'example')
}

function evaluate(market: Market, plan: Strategy, source: 'file' | 'example') {
  const { weights, start, end, initial, monthly, fixed } = plan
  const ids = Object.keys(weights)
  ensure(
    [initial, monthly].every(
      (v) => Number.isSafeInteger(v) && v >= 0 && v <= 1e9,
    ) &&
      initial + monthly > 0 &&
      typeof fixed === 'boolean',
    '투자금과 환율 설정을 확인해 주세요.',
  )
  const window = coverage(market, ids)
  ensure(
    [start, end].every((v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v)) &&
      start < end &&
      start >= window.start &&
      end <= window.end &&
      monthNumber(end) - monthNumber(start) <= 360,
    '공통 관측 기간 안에서 최대 30년을 선택해 주세요.',
  )
  const assets = market.instruments
  const byMonth = new Map<string, string[]>()
  const days = new Set<string>(market.sessions ?? [])
  // Same-exchange peers expose gaps even for a one-symbol simulation.
  for (const id of Object.keys(assets))
    for (const d of Object.keys(assets[id].prices)) days.add(d)
  const dates = [...days]
    .filter(
      (d) =>
        d >= window.first && d.slice(0, 7) >= start && d.slice(0, 7) <= end,
    )
    .sort()
  for (const date of dates) {
    const ym = date.slice(0, 7)
    if (!byMonth.has(ym)) byMonth.set(ym, [])
    byMonth.get(ym)!.push(date)
  }
  const payments = new Set<string>()
  for (let ym = start; ym <= end; ym = shift(ym, 1)) {
    const month = byMonth.get(ym)
    ensure(
      month?.length && (ym === start || month.length >= 15),
      ym + ' 거래일이 부족합니다.',
    )
    const close = month.at(-1)!
    ensure(
      day(shift(ym, 1) + '-01') - day(close) <= 5,
      ym + ' 월말 자료가 부족합니다.',
    )
    payments.add(close)
  }
  const first = byMonth.get(start)!.at(-1)!
  // The first observation may precede ownership by a full month.
  const firstBuy = initial ? first : byMonth.get(shift(start, 1))!.at(-1)!
  const last = dates.at(-1)!
  const sessions = dates.filter((d) => d >= first)
  const events = new Map<string, NonNullable<Frame['dividends']>>()
  let firstPending: string | undefined
  let assumed = 0,
    pending = 0
  for (const id of ids) {
    checkDividends(id, assets[id])
    checkBasis(market, id)
    for (const e of assets[id].dividends) {
      if (e.date <= firstBuy || e.date > last) continue
      if (e.payDate && e.payDate > last) {
        if (!firstPending || e.date < firstPending) firstPending = e.date
        pending++
        continue
      }
      const payDate = e.payDate ?? e.date
      ensure(
        assets[id].prices[payDate],
        id + ' ' + payDate + ' 배당 지급일 종가가 없습니다.',
      )
      if (!e.payDate) assumed++
      const list = events.get(e.date) ?? []
      list.push({ id, perShare: e.perShare, payDate })
      events.set(e.date, list)
    }
  }
  const carried: Record<string, string> = {}
  const frames: Frame[] = sessions.map((date, i) => {
    if (i)
      ensure(
        day(date) - day(sessions[i - 1]) <= 7,
        date + ' 전후 거래일 공백이 깁니다.',
      )
    const prices: Series = {},
      splits: Series = {}
    for (const id of ids) {
      ensure(
        assets[id].prices[date] && assets[id].adjusted[date],
        id + ' ' + date + ' 종가가 누락되었습니다.',
      )
      prices[id] = assets[id].prices[date]
      if (assets[id].splits[date]) splits[id] = assets[id].splits[date]
    }
    let fx = '1400'
    if (!fixed) {
      let observed = date
      for (let age = 1; !market.fx[observed] && age <= 4; age++)
        observed = iso(day(date) - age)
      ensure(
        market.fx[observed],
        date + ' 환율이 없습니다. 4일보다 오래된 환율은 적용하지 않습니다.',
      )
      if (observed !== date) carried[date] = observed
      fx = market.fx[observed]
    }
    return {
      date,
      prices,
      splits,
      fx,
      unpaidBeyondEnd: !!firstPending && date >= firstPending,
      dividends: events.get(date),
      deposit: String(i === 0 ? initial : payments.has(date) ? monthly : 0),
    }
  })
  const scope = assess(plan, source, assumed)
  const { rows: balances, ledger } = runLedger({
    frames,
    weights,
    priceBasis: 'raw',
    account: 'general',
    tax: scope.tax,
  })
  let peak = 0
  const rows: Row[] = balances.map((b, i) => {
    if (b.unit >= balances[peak].unit) peak = i
    return {
      ...b,
      month: i,
      shelter: null,
      label: b.date.replaceAll('-', '.'),
      peak,
      drop: b.unit / balances[peak].unit - 1,
    }
  })
  return {
    rows,
    ledger,
    assessment: settlement(scope, rows.at(-1)!),
    ...investorRate(frames, rows.at(-1)!.value),
    carried,
    assumed,
    pending,
    window,
    first,
    last,
  }
}
