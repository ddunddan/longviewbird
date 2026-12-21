import type { ReactNode } from 'react'
import { ArrowRight, Coins, Landmark, Wallet } from 'lucide-react'

export type Mode = 'past' | 'daily' | 'future'
const modes: [Mode, string, string][] = [
  ['past', '가상 과거 재현', '월별 예시 자료'],
  ['daily', '일별 자료로 재현', '예시 또는 내 파일'],
  ['future', '미래 가정', '직접 정한 수익률'],
]

/**
 * The three ways to calculate, shown on the first screen with the origin of
 * the prices and the exchange rate kept apart.
 */
export function ModeBar({
  mode,
  pastEnabled = true,
  choose,
  sources,
}: {
  pastEnabled?: boolean
  mode: Mode
  choose: (m: Mode) => void
  sources: [string, string][]
}) {
  return (
    <section className="modeBar" aria-label="계산 방식과 자료 출처">
      <div className="modes" role="group" aria-label="계산 방식">
        {modes.map(([id, title, sub]) => (
          <button
            key={id}
            disabled={id === 'past' && !pastEnabled}
            type="button"
            aria-pressed={mode === id}
            onClick={() => mode !== id && choose(id)}
          >
            <b>{title}</b>
            <small>
              {id === 'past' && !pastEnabled ? '일별 파일 필요' : sub}
            </small>
          </button>
        ))}
      </div>
      <dl className="dataSources">
        {sources.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export type Final =
  | { amount: string; note: ReactNode }
  | { reason: ReactNode; fix: ReactNode; action?: [string, () => void] }

/**
 * Principal → value before selling → amount after selling everything, read
 * left to right. Values come from the existing ledgers; nothing is computed
 * here.
 */
export function Outcome({
  paid,
  value,
  valueNote,
  final,
  stack = false,
  children,
}: {
  paid: string
  value: string
  valueNote: ReactNode
  final: Final
  stack?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={'stats flow' + (stack ? ' stack' : '')}
      aria-label="종료일 기준 원금, 평가액, 매도 후 수령액"
      role="group"
    >
      <div>
        <span>
          <Wallet />
          납입 원금
        </span>
        <b>{paid}</b>
        <small>직접 넣은 돈</small>
        <ArrowRight className="step" aria-hidden="true" />
      </div>
      <div>
        <span>
          <Coins />
          매도 전 평가액
        </span>
        <b>{value}</b>
        <small>{valueNote}</small>
        <ArrowRight className="step" aria-hidden="true" />
      </div>
      <div className={'amount' in final ? '' : 'unavailable'}>
        <span>
          <Landmark />
          모두 팔면 받는 돈
        </span>
        {'amount' in final ? (
          <>
            <b>{final.amount}</b>
            <small>{final.note}</small>
          </>
        ) : (
          <>
            <b>계산 안 함</b>
            <small>
              {final.reason} {final.fix}
            </small>
            {final.action && (
              <button className="link" type="button" onClick={final.action[1]}>
                {final.action[0]}
              </button>
            )}
          </>
        )}
      </div>
      {children}
    </div>
  )
}
