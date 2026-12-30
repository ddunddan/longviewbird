import { useLayoutEffect, useRef, useState } from 'react'

const duration = 900 // ms

/**
 * A number that runs to its new value, so a changed condition is noticed.
 * It runs only when `stamp` changes; following the pointer on a chart jumps.
 */
export function Rolling({
  value,
  stamp,
  format,
  from,
}: {
  value: number
  stamp: unknown
  format: (n: number) => string
  /** Where to start when the number itself was away while recalculating. */
  from?: number
}) {
  const [shown, show] = useState(from ?? value)
  const [running, run] = useState(false)
  const now = useRef<{ value: number; stamp: unknown }>({
    value: from ?? value,
    stamp: from === undefined ? stamp : null,
  })
  useLayoutEffect(() => {
    const old = now.current.value
    const changed = now.current.stamp !== stamp
    now.current.stamp = stamp
    if (
      !changed ||
      old === value ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      now.current.value = value
      show(value)
      run(false)
      return
    }
    let frame = 0
    let start: number | null = null
    const step = (time: number) => {
      start ??= time
      const t = Math.min(1, (time - start) / duration)
      // Quick at first, then settling on the last digits.
      const next = t < 1 ? old + (value - old) * (1 - (1 - t) ** 4) : value
      now.current.value = next
      show(next)
      if (t < 1) frame = requestAnimationFrame(step)
      else run(false)
    }
    run(true)
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value, stamp])
  // Not a span: labels next to amounts are styled as spans.
  return (
    <bdi className={running ? 'rolling run' : 'rolling'}>{format(shown)}</bdi>
  )
}
