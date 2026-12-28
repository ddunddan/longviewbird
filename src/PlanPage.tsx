import { useRef, useState, type ReactNode } from 'react'
import { ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { AccountTabs, type Tab } from './AccountTabs'
import { policy } from './tax'
import './accounts.css'
import './pension.css'
import './fire.css'
import './portfolio.css'

/** The answer, and a way back up to it after a button below changed the plan. */
export function useAnswer() {
  const top = useRef<HTMLElement>(null)
  const show = () => {
    top.current!.focus({ preventScroll: true })
    top.current!.scrollIntoView({ block: 'start' })
  }
  return [top, show] as const
}

/** Title, conditions on the left and the answer on the right. */
export function PlanPage({
  current,
  go,
  title,
  lead,
  note,
  bar,
  fields,
  reset,
  issue,
  children,
  basis,
}: {
  current: Tab
  go: (hash: string) => void
  title: string
  lead: string
  note?: string
  bar: ReactNode
  fields: ReactNode
  reset: () => void
  issue: string
  children: ReactNode
  basis: ReactNode
}) {
  const [editing, expand] = useState(
    () => window.matchMedia('(min-width: 901px)').matches,
  )
  return (
    <main id="main" className="accountView pensionView">
      <AccountTabs current={current} go={go} />
      <div className="accountTitle">
        <h1>{title}</h1>
        <p>{lead}</p>
        <span>{policy.year}년 세법 · 직접 정한 수익률</span>
      </div>
      {note && (
        <div className="periodNotice" role="status">
          {note}
        </div>
      )}
      {bar}
      <div className="accountLayout">
        <details
          className="accountInputs surface"
          open={editing}
          onToggle={(e) => expand(e.currentTarget.open)}
        >
          <summary>
            <SlidersHorizontal size={17} />내 조건
            <ChevronDown size={17} />
          </summary>
          <div className="accountFields">
            {fields}
            <button onClick={reset}>
              <RotateCcw size={15} />
              예시로 초기화
            </button>
          </div>
        </details>
        <div className="accountResults">
          {issue ? (
            <section className="accountPanel surface">
              <h2>조건을 확인해 주세요</h2>
              <p role="alert">{issue}</p>
              {!editing && (
                <button onClick={() => expand(true)}>내 조건 열기</button>
              )}
            </section>
          ) : (
            children
          )}
          <details className="surface accountNotes">
            <summary>
              계산 가정과 근거
              <ChevronDown size={16} />
            </summary>
            <div>{basis}</div>
          </details>
        </div>
      </div>
    </main>
  )
}
