import { Decimal } from 'decimal.js'
import { policy } from './tax.ts'
export { policy }

// Raw USD closes only. Frame dates stand for both execution and settlement.
// All monetary inputs use decimal strings. Numbers are for display only.
export type Frame = {
  date: string
  fx: string
  deposit: string
  prices: Record<string, string>
  // A distribution is due after the available observation window.
  unpaidBeyondEnd?: boolean
  splits?: Record<string, string>
  dividends?: { id: string; perShare: string; payDate: string }[]
}
export type LedgerInput = {
  weights: Record<string, number>
  frames: Frame[]
  // Sheltered accounts are taxed when the money leaves, outside this ledger.
  account?: 'general' | 'sheltered'
  // Funds listed in Korea. Their gains are taxed as dividends.
  local?: string[]
  priceBasis?: 'raw'
  tax?: 'standard' | 'excluded'
}
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN })
const zero = new D(0)
const one = new D(1)
// Remove only arithmetic dust from repeating share ratios at monetary boundaries.
function money(v: Decimal) {
  return v.toDecimalPlaces(20)
}
function read(raw: string, allowZero = false) {
  if (typeof raw !== 'string' || !/^\d{1,16}(\.\d{1,40})?$/.test(raw))
    throw Error('십진수 입력을 확인해 주세요.')
  const n = new D(raw)
  if (!allowZero && n.isZero())
    throw Error('가격·환율·분할비율은 양수여야 합니다.')
  return n
}
function validate(input: LedgerInput) {
  const { weights, frames } = input
  if (
    (input.tax !== undefined &&
      !['standard', 'excluded'].includes(input.tax)) ||
    ![undefined, 'general', 'sheltered'].includes(input.account) ||
    (input.priceBasis !== undefined && input.priceBasis !== 'raw')
  )
    throw Error('일반계좌와 분할·배당 조정 전 종가만 지원합니다.')
  const ids = Object.keys(weights)
  if (
    !ids.length ||
    ids.some(
      (id) =>
        !/^[A-Z][A-Z0-9.\-]{0,14}$/.test(id) ||
        !Number.isInteger(weights[id]) ||
        weights[id] <= 0,
    ) ||
    ids.reduce((n, id) => n + weights[id], 0) !== 100
  )
    throw Error('종목과 투자 비중을 확인해 주세요.')
  const local = input.local ?? []
  if (
    local.some((id) => !ids.includes(id)) ||
    (input.account === 'sheltered' &&
      (input.tax === 'standard' || ids.some((id) => !local.includes(id))))
  )
    throw Error('계좌에 담을 수 있는 종목과 세금 조건을 확인해 주세요.')
  if (!frames.length) throw Error('가격 자료가 없습니다.')
  const dates = new Set(frames.map((f) => f.date))
  let prev = ''
  for (const f of frames) {
    if (
      !/^\d{4}-\d\d-\d\d$/.test(f.date) ||
      f.date <= prev ||
      !Number.isFinite(Date.parse(f.date)) ||
      new Date(f.date).toISOString().slice(0, 10) !== f.date
    )
      throw Error('거래일이 유효하지 않거나 날짜순으로 정렬되지 않았습니다.')
    prev = f.date
    if (
      ids.some((id) => !Object.hasOwn(f.prices, id)) ||
      Object.keys(f.prices).length !== ids.length ||
      Object.keys(f.splits ?? {}).some((id) => !ids.includes(id))
    )
      throw Error('종목별 가격 또는 분할 자료를 확인해 주세요.')
    const seen = new Set<string>()
    for (const div of f.dividends ?? []) {
      const key = div.id + '@' + div.payDate
      if (
        !ids.includes(div.id) ||
        div.payDate < f.date ||
        !dates.has(div.payDate) ||
        seen.has(key)
      )
        throw Error('배당 종목·지급일 누락 또는 중복 배당입니다.')
      seen.add(key)
    }
  }
  return ids
}
export type Entry = {
  date: string
  id: string
  kind: 'split' | 'reinvest' | 'buy'
  price: string
  fx: string
  amount: string
  amountUsd: string
  change: string
  shares: string
  cost: string
  usdCost: string
  exDate?: string
  grossUsd?: string
  withheldUsd?: string
  eligible?: string
  perShare?: string
  ratio?: string
}
type Right = {
  id: string
  exDate: string
  perShare: string
  eligible: Decimal
  gross: Decimal
  untaxedGross: Decimal
  fixedGross: Decimal
}
type Position = {
  shares: number
  cost: number
  usdCost: number
  value: number
  gain: number
}
export function runLedger(input: LedgerInput) {
  const ids = validate(input)
  const positions = Object.fromEntries(
    ids.map((id) => [
      id,
      {
        shares: zero,
        cost: zero,
        usdCost: zero,
        fixedShares: zero,
        untaxedShares: zero,
      },
    ]),
  )
  const sheltered = input.account === 'sheltered'
  const isLocal = (id: string) => !!input.local?.includes(id)
  const withholding = (id: string) =>
    !isLocal(id) ? policy.withholdingRate : sheltered ? '0' : policy.fundRate
  const initialFx = read(input.frames[0].fx)
  const ledger: Entry[] = []
  const pending = new Map<string, Right[]>()
  let paid = zero,
    usdPaid = zero,
    grossDiv = zero,
    withheld = zero,
    usdDiv = zero
  let year = '',
    annualGross = zero,
    limitYear: string | null = null
  let priorValue = zero,
    unit = one
  const rows = input.frames.map((f) => {
    const { date } = f
    const fx = read(f.fx),
      deposit = read(f.deposit, true)
    const prices = Object.fromEntries(ids.map((id) => [id, read(f.prices[id])]))
    if (year !== date.slice(0, 4)) {
      year = date.slice(0, 4)
      annualGross = zero
    }
    function book(
      id: string,
      kind: Entry['kind'],
      amount: Decimal,
      usd: Decimal,
      delta: Decimal,
      fixedDelta: Decimal,
      detail: Partial<Entry> = {},
    ) {
      const pos = positions[id]
      pos.shares = pos.shares.plus(delta)
      pos.fixedShares = pos.fixedShares.plus(fixedDelta)
      pos.cost = pos.cost.plus(amount)
      pos.usdCost = pos.usdCost.plus(usd)
      ledger.push({
        date,
        id,
        kind,
        price: prices[id].toString(),
        fx: f.fx,
        amount: amount.toString(),
        amountUsd: usd.toString(),
        change: delta.toString(),
        shares: pos.shares.toString(),
        cost: pos.cost.toString(),
        usdCost: pos.usdCost.toString(),
        ...detail,
      })
    }

    // Splits change shares but never cost. Entitlements exclude all same-day buys.
    for (const [id, ratio] of Object.entries(f.splits ?? {})) {
      const change = read(ratio).minus(1),
        pos = positions[id]
      pos.untaxedShares = pos.untaxedShares.times(ratio)
      if (!pos.shares.isZero())
        book(
          id,
          'split',
          zero,
          zero,
          pos.shares.times(change),
          pos.fixedShares.times(change),
          { ratio },
        )
    }
    for (const { id, perShare, payDate } of f.dividends ?? []) {
      const price = read(perShare)
      const { shares, fixedShares } = positions[id]
      if (shares.isZero()) continue
      const queue = pending.get(payDate) ?? []
      queue.push({
        id,
        exDate: date,
        eligible: shares,
        perShare,
        gross: shares.times(price),
        fixedGross: fixedShares.times(price),
        untaxedGross: positions[id].untaxedShares.times(price),
      })
      pending.set(payDate, queue)
    }
    for (const div of pending.get(date) ?? []) {
      const { id, gross, exDate, eligible, perShare } = div
      const tax = gross.times(withholding(id)),
        net = gross.minus(tax)
      grossDiv = grossDiv.plus(gross.times(fx))
      withheld = withheld.plus(tax.times(fx))
      annualGross = annualGross.plus(gross.times(fx))
      usdDiv = usdDiv.plus(net)
      // Reinvest gross distributions on their own path. Adding withheld tax
      // to the net account would omit returns on earlier reinvestments.
      positions[id].untaxedShares = positions[id].untaxedShares.plus(
        div.untaxedGross.div(prices[id]),
      )
      const fixedNet = div.fixedGross.times(one.minus(withholding(id)))
      book(
        id,
        'reinvest',
        net.times(fx),
        net,
        net.div(prices[id]),
        fixedNet.div(prices[id]),
        {
          exDate,
          eligible: eligible.toString(),
          perShare,
          grossUsd: gross.toString(),
          withheldUsd: tax.toString(),
        },
      )
    }
    pending.delete(date)
    if (!sheltered && money(annualGross).gt(policy.incomeLimit))
      limitYear ??= year

    // Value held shares directly before the cash flow. Subtracting a very
    // large deposit from the closing balance can erase a small starting position.
    if (priorValue.gt(0)) {
      const before = ids.reduce(
        (sum, id) => sum.plus(positions[id].shares.times(prices[id])),
        zero,
      )
      unit = unit.times(before.times(fx).div(priorValue))
    }
    if (!deposit.isZero()) {
      paid = paid.plus(deposit)
      usdPaid = usdPaid.plus(deposit.div(fx))
      for (const id of ids) {
        const amount = deposit.times(input.weights[id]).div(100)
        const usd = amount.div(fx)
        positions[id].untaxedShares = positions[id].untaxedShares.plus(
          usd.div(prices[id]),
        )
        book(
          id,
          'buy',
          amount,
          usd,
          usd.div(prices[id]),
          amount.div(initialFx).div(prices[id]),
        )
      }
    }
    let usd = zero,
      untaxedUsd = zero,
      fixedUsd = zero,
      cost = zero,
      usdCost = zero,
      foreignUsd = zero,
      foreignCost = zero,
      fundGain = zero
    const snapshot: Record<string, Position> = {}
    for (const id of ids) {
      const p = positions[id],
        mark = p.shares.times(prices[id])
      usd = usd.plus(mark)
      untaxedUsd = untaxedUsd.plus(prices[id].times(p.untaxedShares))
      fixedUsd = fixedUsd.plus(p.fixedShares.times(prices[id]))
      cost = cost.plus(p.cost)
      usdCost = usdCost.plus(p.usdCost)
      // A loss on one Korean fund does not reduce the tax on another.
      if (isLocal(id))
        fundGain = fundGain.plus(D.max(money(mark.times(fx).minus(p.cost)), 0))
      else {
        foreignUsd = foreignUsd.plus(mark)
        foreignCost = foreignCost.plus(p.cost)
      }
      snapshot[id] = {
        shares: p.shares.toNumber(),
        cost: p.cost.toNumber(),
        usdCost: p.usdCost.toNumber(),
        value: mark.times(fx).toNumber(),
        gain: money(mark.times(fx).minus(p.cost)).toNumber(),
      }
    }
    const value = usd.times(fx)
    priorValue = value
    // Liquidation is a hypothetical snapshot, never a transaction in the next frame.
    const gain = money(value.minus(cost))
    const foreignGain = money(foreignUsd.times(fx).minus(foreignCost))
    const deduction = D.min(policy.exemption, D.max(foreignGain, 0))
    const taxBase = D.max(foreignGain.minus(deduction), 0)
    const incomeTax = taxBase.times(policy.incomeRate),
      localTax = taxBase.times(policy.localRate)
    const capitalTax = incomeTax.plus(localTax)
    const fundTax = fundGain.times(policy.fundRate)
    const saleTax = capitalTax.plus(fundTax)
    const estimate = input.tax === 'standard'
    const unpaid = pending.size > 0 || f.unpaidBeyondEnd === true
    const takeHome =
      estimate && !limitYear && !unpaid ? value.minus(saleTax) : null
    const fixedValue = fixedUsd.times(initialFx)
    return {
      date,
      fx: fx.toNumber(),
      paid: paid.toNumber(),
      usdPaid: usdPaid.toNumber(),
      usd: usd.toNumber(),
      value: value.toNumber(),
      unit: unit.toNumber(),
      positions: snapshot,
      grossValue: untaxedUsd.times(fx).toNumber(),
      unpaid,
      grossDiv: grossDiv.toNumber(),
      withheld: withheld.toNumber(),
      netDiv: grossDiv.minus(withheld).toNumber(),
      usdDiv: usdDiv.toNumber(),
      cost: cost.toNumber(),
      usdCost: usdCost.toNumber(),
      annualGross: annualGross.toNumber(),
      limitYear,
      gain: gain.toNumber(),
      deduction: estimate ? deduction.toNumber() : null,
      taxBase: estimate ? taxBase.toNumber() : null,
      incomeTax: estimate ? incomeTax.toNumber() : null,
      localTax: estimate ? localTax.toNumber() : null,
      capitalTax: estimate ? capitalTax.toNumber() : null,
      foreignGain: foreignGain.toNumber(),
      fundGain: fundGain.toNumber(),
      fundTax: estimate ? fundTax.toNumber() : null,
      takeHome: takeHome?.toNumber() ?? null,
      totalTax: takeHome ? withheld.plus(saleTax).toNumber() : null,
      netProfit: takeHome ? money(takeHome.minus(paid)).toNumber() : null,
      profit: money(value.minus(paid)).toNumber(),
      usdProfit: money(usd.minus(usdPaid)).toNumber(),
      fixedValue: fixedValue.toNumber(),
      fxEffect: money(value.minus(fixedValue)).toNumber(),
    }
  })
  for (const row of rows) {
    const finite = (v: unknown) => typeof v !== 'number' || Number.isFinite(v)
    if (
      !Object.values(row).every(finite) ||
      Object.values(row.positions).some((p) => !Object.values(p).every(finite))
    )
      throw Error('표시할 수 있는 계산 범위를 초과했습니다.')
  }
  return { rows, ledger }
}
export type Balance = ReturnType<typeof runLedger>['rows'][number]
