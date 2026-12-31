import { yearsOf, type Plan } from '../src/demo.ts'

/** The same simple future plan without dividends, for sums done by hand. */
export const plain = (p: Plan): Plan => ({
  ...p,
  detail: {
    basis: 'price',
    years: yearsOf(p),
    startFx: 1400,
    endFx: 1400,
    rates: Object.fromEntries(
      p.holdings.map((h) => [h.id, { price: p.rate, dividend: 0 }]),
    ),
  },
})
