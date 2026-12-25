import { ChevronDown, RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import {
  maxEvents,
  presets,
  type EventKind,
  type Life,
  type LifeEvent,
} from './life'
import { Field } from './Field'
import { RateGuide } from './RateGuide'

const kinds: Record<EventKind, [string, string, string]> = {
  out: ['목돈 쓰기', '쓰는 돈', '만원'],
  in: ['목돈 넣기', '들어오는 돈', '만원'],
  monthly: ['월 투자 바꾸기', '새 월 투자', '만원'],
  pause: ['투자 쉬기', '쉬는 기간', '년'],
  income: ['매달 받기', '매달 받는 돈', '만원'],
}

export function LifeEditor({
  p,
  set,
  reset,
  open,
  expand,
}: {
  p: Life
  set: (p: Life) => void
  reset: () => void
  open: boolean
  expand: (v: boolean) => void
}) {
  const update = (change: Partial<Life>) => set({ ...p, ...change })
  const field = (
    key: Exclude<keyof Life, 'events'>,
    name: string,
    unit: string,
  ) => (
    <Field
      name={name}
      unit={unit}
      value={p[key]}
      update={(n) => update({ [key]: n })}
    />
  )
  const change = (id: number, next: Partial<LifeEvent>) =>
    update({
      events: p.events.map((e) => (e.id === id ? { ...e, ...next } : e)),
    })
  const add = (index: number) => {
    const id = Math.max(0, ...p.events.map((e) => e.id)) + 1
    const last = p.events.at(-1)?.age
    const age = Number.isFinite(last) ? last! : p.age
    const next = presets[index] ?? {
      name: '새 사건',
      kind: 'out' as const,
      amount: 1000,
    }
    update({ events: [...p.events, { ...next, id, age }] })
  }
  return (
    <details
      className="accountInputs surface"
      open={open}
      onToggle={(e) => expand(e.currentTarget.open)}
    >
      <summary>
        <SlidersHorizontal size={17} />내 계획
        <ChevronDown size={17} />
      </summary>
      <div className="accountFields">
        <h2>일하는 동안</h2>
        <div className="accountPair">
          {field('age', '지금 나이', '세')}
          {field('retire', '은퇴 나이', '세')}
        </div>
        <div className="accountPair">
          {field('initial', '모아 둔 투자금', '만원')}
          {field('monthly', '매월 투자', '만원')}
        </div>
        <div className="accountPair">
          {field('raise', '매년 늘리기', '%')}
          {field('growth', '연 수익률', '%')}
        </div>
        <RateGuide dividends={false} pension />
        <h2>인생 사건</h2>
        {p.events.map((e) => {
          const name = e.name.trim() || '이름 없는 사건'
          return (
            <fieldset key={e.id} className="lifeEvent">
              <legend className="sr">{name}</legend>
              <div>
                <input
                  type="text"
                  aria-label="사건 이름"
                  maxLength={20}
                  value={e.name}
                  onChange={(v) => change(e.id, { name: v.target.value })}
                />
                <button
                  type="button"
                  className="bare"
                  aria-label={`${name} 지우기`}
                  onClick={() =>
                    update({ events: p.events.filter((o) => o.id !== e.id) })
                  }
                >
                  <X size={17} />
                </button>
              </div>
              <select
                aria-label={`${name} 종류`}
                value={e.kind}
                onChange={(v) => {
                  const kind = v.target.value as EventKind
                  // Years, lump sums and monthly money are not interchangeable.
                  const start = { pause: 1, out: 1000, in: 1000 }
                  const unit = (k: EventKind) =>
                    k === 'pause' ? 'years' : k in start ? 'once' : 'monthly'
                  change(e.id, {
                    kind,
                    amount:
                      unit(kind) === unit(e.kind)
                        ? e.amount
                        : ((start as Record<string, number>)[kind] ?? 100),
                    years: kind === 'income' ? 20 : undefined,
                  })
                }}
              >
                {Object.entries(kinds).map(([kind, [label]]) => (
                  <option key={kind} value={kind}>
                    {label}
                  </option>
                ))}
              </select>
              <div className="lifeWhen">
                <Field
                  bare
                  name={`${name} 나이`}
                  unit="세"
                  value={e.age}
                  update={(age) => change(e.id, { age })}
                />
                <Field
                  bare
                  name={`${name} ${kinds[e.kind][1]}`}
                  unit={kinds[e.kind][2]}
                  value={e.amount}
                  update={(amount) => change(e.id, { amount })}
                />
                {e.kind === 'income' && (
                  <Field
                    bare
                    name={`${name} 받는 기간`}
                    unit="년 동안"
                    value={e.years ?? NaN}
                    update={(years) => change(e.id, { years })}
                  />
                )}
              </div>
            </fieldset>
          )
        })}
        {p.events.length < maxEvents && (
          <select
            aria-label="인생 사건 추가"
            value=""
            onChange={(e) => add(Number(e.target.value))}
          >
            <option value="">인생 사건 추가</option>
            {presets.map((e, i) => (
              <option key={e.name} value={i}>
                {e.name}
              </option>
            ))}
            <option value={presets.length}>직접 쓰기</option>
          </select>
        )}
        <h2>은퇴한 뒤</h2>
        {field('spend', '매달 쓸 돈', '만원')}
        <div className="accountPair">
          {field('income', '연금 등 월 수입', '만원')}
          {field('incomeAge', '받는 나이', '세')}
        </div>
        {field('after', '이후 연 수익률', '%')}
        <p>
          쓸 돈과 사건의 금액은 지금 물가가 아니라 그때의 금액으로, 세금을 뺀
          돈으로 넣으세요.
        </p>
        <button type="button" onClick={reset}>
          <RotateCcw size={15} />
          예시로 초기화
        </button>
      </div>
    </details>
  )
}
