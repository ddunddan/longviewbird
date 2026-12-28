import { policy } from './tax.ts'

export const gainsTax = Number(policy.incomeRate) + Number(policy.localRate)
export const monthlyFactor = (rate: number) => (1 + rate / 100) ** (1 / 12)

export const mostMonthly = 10_000 // 만원
/** Smallest whole 만원 a month that is enough, or null when none is. */
export function leastMonthly(enough: (monthly: number) => boolean) {
  if (!enough(mostMonthly)) return null
  let low = 0
  let high = mostMonthly
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (enough(middle)) high = middle
    else low = middle + 1
  }
  return high
}

/** One general account in won, with an average cost and a yearly gains tax. */
export function wallet(start: number) {
  let value = start
  let cost = start
  let realized = 0
  const sell = (amount: number) => {
    if (amount <= 0) return
    realized += amount * (1 - cost / value)
    cost -= (cost * amount) / value
    value -= amount
  }
  return {
    get value() {
      return value
    },
    get cost() {
      return cost
    },
    grow(factor: number) {
      value *= factor
    },
    add(amount: number) {
      value += amount
      cost += amount
    },
    /** Sell up to the amount and return the part that is missing. */
    take(amount: number) {
      const paid = Math.min(amount, value)
      sell(paid)
      return amount - paid
    },
    /** Sell and buy back up to the yearly exemption, which is free of tax. */
    harvest() {
      cost += Math.max(0, Math.min(value - cost, policy.exemption))
    },
    /** Pay the tax on this year's gains and return the part that is missing. */
    settle() {
      const tax = gainsTax * Math.max(0, realized - policy.exemption)
      realized = 0
      const paid = Math.min(tax, value)
      sell(paid)
      return tax - paid
    },
  }
}
