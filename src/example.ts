import type { Market } from './market.ts'

// Generate the only daily instruments with known model assumptions in code.
// A user file, even a copy of the example, always takes the unverified path.
export function exampleMarket(fx: Market['fx'], asOf: string): Market {
  const m: Market = {
    source: '가상 주가 · 미국 연준 H.10 환율',
    asOf,
    version: 1,
    fx,
    instruments: {},
  }
  const dates = Object.keys(m.fx)
    .filter((d) => d >= '2015-01-01')
    .sort()
  for (const [k, id] of ['LVA', 'LVB', 'LVC'].entries()) {
    const prices: Record<string, string> = {}
    const dividends: Market['instruments'][string]['dividends'] = []
    dates.forEach((date, i) => {
      if (k === 2 && date < '2021-01-01') return
      const price =
        (80 + 20 * k) *
        Math.exp(
          (0.00032 + k * 0.00006) * i +
            0.12 * Math.sin(i / 88 + k) +
            0.04 * Math.sin(i / 16 + k) +
            0.014 * Math.sin(i * 3.54) +
            0.009 * Math.sin(i * 1.45) -
            0.27 * Math.exp(-(((i - 1310) / 41) ** 2)),
        )
      prices[date] = price.toFixed(6)
      if (i % 63 === 0 && dates[i + 3])
        dividends.push({
          date,
          perShare: (price * 0.003).toFixed(6),
          payDate: dates[i + 3],
        })
    })
    // Independent price field for sample imports. The ledger consumes only raw prices.
    const adjusted: Record<string, string> = {}
    const payouts = new Map(dividends.map((d) => [d.date, Number(d.perShare)]))
    let adjustment = 1
    const sessions = Object.keys(prices)
    for (let i = sessions.length - 1; i >= 0; i--) {
      const d = sessions[i]
      adjusted[d] = (Number(prices[d]) * adjustment).toFixed(8)
      if (i && payouts.has(d))
        adjustment *= 1 - payouts.get(d)! / Number(prices[sessions[i - 1]])
    }
    m.instruments[id] = { prices, adjusted, splits: {}, dividends }
  }
  return m
}
