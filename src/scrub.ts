import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'

/** Four even steps of a round number that reach the peak. */
export function roundStep(peak: number) {
  const unit = 10 ** Math.floor(Math.log10(peak / 4))
  return (
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 10].find((n) => n * unit * 4 >= peak)! *
    unit
  )
}

/** Width of a chart and the point chosen on it by mouse, touch or arrow keys. */
export function useScrub() {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])
  /** Slider behavior for points at the given x positions. */
  const bind = (xs: number[], cursor: number) => {
    const last = xs.length - 1
    const move = (clientX: number) => {
      const x = clientX - box.current!.getBoundingClientRect().left
      const far = xs.map((v) => Math.abs(x - v))
      setAt(far.indexOf(Math.min(...far)))
    }
    return {
      ref: box,
      role: 'slider',
      tabIndex: 0,
      onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e.clientX)
      },
      onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'mouse' || e.buttons) move(e.clientX)
      },
      onPointerLeave: (e: PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'mouse') setAt(null)
      },
      onBlur: () => setAt(null),
      onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
        const keys: Record<string, number | null> = {
          ArrowLeft: cursor - 1,
          ArrowDown: cursor - 1,
          ArrowRight: cursor + 1,
          ArrowUp: cursor + 1,
          Home: 0,
          End: last,
          Escape: null,
        }
        if (!Object.hasOwn(keys, e.key)) return
        e.preventDefault()
        const k = keys[e.key]
        setAt(k === null ? null : Math.max(0, Math.min(last, k)))
      },
    }
  }
  return { width, at, bind }
}
