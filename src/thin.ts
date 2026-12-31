/** Pixels between two drawn days. Closer ones run together into a thick band. */
const room = 3

/** Trading days between two drawn points on a line this wide. */
export const strideOf = (count: number, width: number) =>
  Math.max(1, Math.ceil((room * (count - 1)) / Math.max(1, width)))

/**
 * Which days a long daily line goes through. Every point is a real day's value,
 * never an average, and the first, last, highest, lowest and `keep` days stay.
 */
export function thin(values: number[], width: number, keep: number[] = []) {
  const last = values.length - 1
  const stride = strideOf(values.length, width)
  if (stride === 1) return values.map((_, i) => i)
  let high = 0
  let low = 0
  values.forEach((v, i) => {
    if (v > values[high]) high = i
    if (v < values[low]) low = i
  })
  const days = new Set([0, high, low, ...keep])
  for (let i = last; i > 0; i -= stride) days.add(i)
  return [...days].filter((i) => i >= 0 && i <= last).sort((a, b) => a - b)
}
