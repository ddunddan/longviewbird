import { useEffect, useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'

// The main action of a result page. A second copy follows the reader once the
// first one has scrolled off the top, so the conditions stay one tap away.
export function SetupButton({ edit }: { edit: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const [passed, setPassed] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) =>
      setPassed(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    )
    watch.observe(button.current!)
    return () => watch.disconnect()
  }, [])
  const label = (
    <>
      <SlidersHorizontal size={18} aria-hidden="true" />
      투자 조건 바꾸기
    </>
  )
  return (
    <>
      <button ref={button} className="setup" onClick={edit}>
        {label}
      </button>
      {passed && (
        <button className="setup floating" onClick={edit}>
          {label}
        </button>
      )}
    </>
  )
}
