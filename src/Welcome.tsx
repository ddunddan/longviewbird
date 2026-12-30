import { ChevronRight } from 'lucide-react'
import { initial, type Plan } from './demo'
import type { Studio } from './portfolio'
import { begin } from './portfolio'
import { Mascot } from './BirdBrand'

/** One plan per question people often type into a search box. */
const plan: Plan = {
  ...initial,
  holdings: [{ id: 'A133690', weight: 100 }],
  initial: 0,
  monthly: 50,
  years: 10,
  future: true,
}
const mix = (...pairs: [string, number][]) => ({
  holdings: pairs.map(([id, weight]) => ({ id, weight })),
  rebalance: false,
})
const studio: Studio = {
  ...begin({ ...plan, years: 20 }),
  items: [
    mix(['VOO', 100]),
    mix(['VOO', 60], ['QQQ', 40]),
    mix(['VOO', 40], ['QQQ', 30], ['SCHD', 30]),
  ],
}
studio.rates = {
  ...begin({ ...plan, holdings: [{ id: 'QQQ', weight: 100 }] }).rates,
  ...studio.rates,
}

export type Answer = { plan: Plan } | { studio: Studio } | { hash: string }
const questions: [string, string, Answer][] = [
  [
    '나스닥100에 매달 50만원씩 넣으면?',
    'TIGER 미국나스닥100을 10년 모으고 세금까지 낸 금액',
    { plan },
  ],
  [
    'QQQ, VOO, SCHD 비율을 바꾸면?',
    '세 가지 비율의 결과와 하락장에서 잃는 돈',
    { studio },
  ],
  [
    '1억 모으기, 몇 년 걸릴까?',
    '1억이 모이는 날과 기한별로 필요한 월 투자금',
    { hash: '#goal' },
  ],
  [
    '월 배당 100만원, 얼마가 있으면 받을까?',
    '세금을 떼고 매달 100만원을 받는 데 필요한 돈',
    { hash: '#dividend' },
  ],
  [
    '경제적 자유, 얼마가 있으면 될까?',
    '일을 그만둘 수 있는 날과 필요한 돈',
    { hash: '#fire' },
  ],
  [
    '연금저축, ISA, 일반계좌에 얼마씩 넣을까?',
    '나눠 담을 때의 세금과 꺼낼 수 있는 나이',
    { hash: '#split' },
  ],
  [
    '해외주식 양도세 250만원 공제, 매년 쓰면?',
    '해마다 팔고 다시 살 때 줄어드는 세금',
    { hash: '#harvest' },
  ],
]

const key = 'longviewbird:welcome:1'
/** Only a new visitor on the first screen; a shared link opens as it is. */
export function isFirstVisit() {
  try {
    return (
      !location.hash.replace('#', '') &&
      !Object.keys(localStorage).some((k) => k.startsWith('longview'))
    )
  } catch {
    return false
  }
}
export function rememberVisit() {
  try {
    localStorage.setItem(key, 'seen')
  } catch {
    // Without storage the guide never opens by itself.
  }
}

export function Welcome({
  answer,
  skip,
}: {
  answer: (a: Answer) => void
  skip: () => void
}) {
  return (
    <div className="notes welcome">
      <Mascot />
      <p>질문을 고르면 예시 금액으로 바로 계산합니다.</p>
      <ul>
        {questions.map(([name, note, to]) => (
          <li key={name}>
            <button onClick={() => answer(to)}>
              <span>
                <b>{name}</b>
                <small>{note}</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button className="link" onClick={skip}>
        바로 둘러보기
      </button>
    </div>
  )
}
