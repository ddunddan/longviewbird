import { funds, findFund } from './themeCatalog'
import { TaxFields } from './TaxFields'
import { RateGuide } from './RateGuide'
import { alignDetail, FutureFields, YearField } from './FutureFields'
import { useState } from 'react'
import { Plus, RotateCcw, Search, X, ArrowRight } from 'lucide-react'
import {
  assets,
  hasPast,
  isExample,
  capWeight,
  detailOf,
  fillOf,
  fittingMonthly,
  isKorean,
  koreanPlan,
  allKorean,
  someKorean,
  label,
  starter,
  yieldText,
  type FutureDetail,
  initial,
  problem,
  type Plan,
  type Ticker,
} from './demo'
import { accountName, isAccount, payFrom, payYears } from './shelter'
/**
 * Validation stays in problem(); this only turns its answer into a message
 * that names the field and the fix.
 */
export function explain(p: Plan) {
  const base = problem(p)
  if (!base) return ''
  const items = p.holdings
  if (!items.length) return base
  const blank = items.find((h) => !Number.isFinite(h.weight))
  if (blank)
    return `${label(blank.id)} 비중이 비어 있습니다. 숫자를 넣거나 종목을 빼 주세요.`
  const odd = items.find((h) => !Number.isInteger(h.weight) || h.weight <= 0)
  if (odd)
    return `${label(odd.id)} 비중을 1 이상의 정수로 입력하거나 종목을 빼 주세요.`
  const total = items.reduce((n, h) => n + h.weight, 0)
  if (total !== 100)
    return `비중 합계가 ${total}%입니다. ${100 - total}%를 더 배분하거나 ‘균등 배분’을 눌러 주세요.`
  const money = [
    ['초기 투자금', p.initial],
    ['월 적립금', p.monthly],
  ] as const
  const wrong = money.find(
    ([, v]) => !Number.isInteger(v) || v < 0 || v > 100000,
  )
  if (wrong) return `${wrong[0]}을 0~100,000만원의 정수로 입력해 주세요.`
  if (!(p.initial + p.monthly))
    return '초기 투자금과 월 적립금이 모두 0원입니다. 한 곳 이상에 금액을 넣어 주세요.'
  if (!Number.isFinite(p.rate) || p.rate < -50 || p.rate > 50)
    return '연 가격수익률은 −50~50% 사이로 입력해 주세요.'
  return base
}
function badge(id: Ticker) {
  return isExample(id)
    ? assets[id]
    : ([findFund(id)!.theme.name, 'ETF', '#365b91'] as const)
}
export function SymbolIcon({ id }: { id: Ticker }) {
  return (
    <i
      aria-hidden="true"
      className={'symbol ' + id}
      style={{ background: badge(id)[2] }}
    >
      {label(id)[0]}
    </i>
  )
}
export function Editor({
  plan,
  apply,
}: {
  plan: Plan
  apply: (v: Plan) => void
}) {
  const [draft, setDraft] = useState(plan)
  const [paused, remember] = useState<FutureDetail>()
  const [query, search] = useState('')
  const [capped, note] = useState('')
  // Any other edit makes an earlier capping note stale.
  const patch = (p: Partial<Plan>) => {
    note('')
    const next = { ...draft, ...p }
    if (p.holdings && next.detail) next.detail = alignDetail(next, next.detail)
    // Those questions are about funds listed in the US.
    if (next.tax === 'checked' && someKorean(next))
      Object.assign(next, { tax: 'standard', checks: undefined })
    setDraft(next)
  }
  const detail = detailOf(draft)
  function changeDetail(enabled: boolean) {
    if (!enabled) {
      remember(draft.detail)
      patch({ detail: undefined })
      return
    }
    const rate =
      Number.isFinite(draft.rate) && Math.abs(draft.rate) <= 50
        ? draft.rate
        : initial.rate
    patch({ rate, detail: alignDetail({ ...draft, rate }, paused) })
  }
  const items = draft.holdings
  const total = items.reduce((a, b) => a + b.weight, 0)
  const message = explain(draft)
  const filled = message ? null : fillOf(draft)
  const korean = allKorean(draft)
  const swapped = korean ? null : koreanPlan(draft)
  const fitting = fittingMonthly(draft)
  const examples = Object.keys(assets) as Ticker[]
  const options = [
    ...examples.filter(isKorean),
    ...examples.filter((id) => !isKorean(id)),
  ] as Ticker[]
  if (draft.future)
    options.push(...funds.map((f) => f.ticker).filter((id) => !isExample(id)))
  const candidates = options.filter(
    (id) =>
      !items.some((h) => h.id === id) &&
      (id + badge(id)[0]).toLowerCase().includes(query.trim().toLowerCase()),
  )
  function field(
    key: 'initial' | 'monthly' | 'rate',
    title: string,
    unit: string,
  ) {
    return (
      <label>
        {title}
        <span className="number">
          <input
            type="number"
            required
            step={unit === '%' ? 'any' : 1}
            inputMode={unit === '%' ? 'decimal' : 'numeric'}
            value={Number.isFinite(draft[key]) ? draft[key] : ''}
            onChange={(e) => patch({ [key]: e.target.valueAsNumber })}
          />
          {unit}
        </span>
      </label>
    )
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!message) apply(draft)
      }}
    >
      <div className="editor">
        <div className="seg">
          {['가상 과거 재현', '미래 가정'].map((t, i) => (
            <button
              key={t}
              type="button"
              aria-pressed={draft.future === !!i}
              disabled={!i && !hasPast(draft)}
              onClick={() => {
                if (!i && message) {
                  if (draft.detail) remember(draft.detail)
                  patch({
                    future: false,
                    detail: undefined,
                    rate:
                      Number.isFinite(draft.rate) && Math.abs(draft.rate) <= 50
                        ? draft.rate
                        : plan.rate,
                  })
                } else patch({ future: !!i })
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {!hasPast(draft) && (
          <p className="hint">
            가상 과거가 없는 종목입니다. 과거 분석은 일별 파일을 사용하세요.
          </p>
        )}
        {draft.future && (
          <div
            className="seg futureModes"
            role="group"
            aria-label="미래 가정 방식"
          >
            <button
              type="button"
              aria-pressed={!detail}
              onClick={() => detail && changeDetail(false)}
            >
              간편 가정
            </button>
            <button
              type="button"
              aria-pressed={!!detail}
              onClick={() => !detail && changeDetail(true)}
            >
              종목별 상세
            </button>
          </div>
        )}
        <p className="hint">
          {detail
            ? '종목별 가격과 배당, 공통 환율을 직접 정합니다. 결과는 예측이나 수익 보장이 아닙니다.'
            : draft.future
              ? '직접 정한 가격수익률을 전체에 적용하고, 배당은 종목별 예시 배당률로 받아 매월 재투자합니다. 환율은 1,400원으로 고정합니다.'
              : '2015.12 – 2025.12 가상 월별 자료입니다. 모든 종목이 평균 연 7%(배당 제외)로 오르고 출렁임만 다릅니다. 실제 수익률과 무관합니다.'}
        </p>
        <h3>
          투자 종목 <small>{items.length} / 5</small>
        </h3>
        {items.map((h, i) => (
          <div key={h.id} className="holding">
            <SymbolIcon id={h.id} />
            <div>
              <b>{label(h.id)}</b>
              <small>
                {isKorean(h.id) ? h.id.slice(1) : badge(h.id)[0]} ·{' '}
                {badge(h.id)[1]}
              </small>
            </div>
            <span className="number">
              <input
                type="number"
                aria-label={label(h.id) + ' 비중'}
                required
                inputMode="numeric"
                min={0}
                max={capWeight(
                  100,
                  items.filter((_, j) => j !== i).map((v) => v.weight),
                )}
                step={1}
                value={Number.isFinite(h.weight) ? h.weight : ''}
                onChange={(e) => {
                  const typed = e.target.valueAsNumber
                  const weight = capWeight(
                    typed,
                    items.filter((_, j) => j !== i).map((v) => v.weight),
                  )
                  patch({
                    holdings: items.map((v, j) =>
                      i === j ? { ...v, weight } : v,
                    ),
                  })
                  if (weight < typed)
                    note(
                      `합계가 100%를 넘지 않도록 ${label(h.id)} 비중을 ${weight}%로 맞췄습니다.`,
                    )
                }}
              />
              %
            </span>
            <button
              className="bare"
              type="button"
              aria-label={label(h.id) + ' 제거'}
              onClick={() =>
                patch({ holdings: items.filter((v) => v.id !== h.id) })
              }
            >
              <X size={17} />
            </button>
          </div>
        ))}
        {items.length < 5 && (
          <details className="add">
            <summary>
              <Plus size={16} />
              종목 추가
            </summary>
            <label className="search">
              <Search size={16} />
              <input
                type="search"
                value={query}
                placeholder="티커, 종목명 검색"
                aria-label="종목 검색"
                onChange={(e) => search(e.target.value)}
              />
            </label>
            {candidates.map((id) => (
              <button
                key={id}
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')!.open = false
                  search('')
                  patch({
                    holdings: [
                      ...items,
                      {
                        id,
                        weight: Number.isFinite(total)
                          ? Math.max(0, 100 - total)
                          : 0,
                      },
                    ],
                  })
                }}
              >
                <SymbolIcon id={id} />
                {label(id)}{' '}
                <small>{isKorean(id) ? '국내 상장' : badge(id)[0]}</small>
                <Plus size={16} />
              </button>
            ))}
            {!candidates.length && (
              <p className="hint">
                일치하는 예시 종목이 없습니다. 다른 티커를 입력해 주세요.
              </p>
            )}
          </details>
        )}
        <div className="total">
          <button
            className="bare"
            type="button"
            disabled={!items.length}
            onClick={() =>
              patch({
                holdings: items.map((h, i) => ({
                  ...h,
                  weight:
                    Math.floor(100 / items.length) +
                    (i < 100 % items.length ? 1 : 0),
                })),
              })
            }
          >
            균등 배분
          </button>
          <b>합계 {Number.isFinite(total) ? total : '—'}%</b>
        </div>
        <p className="hint capNote" aria-live="polite">
          {capped}
        </p>
        <label>
          계좌
          <select
            value={draft.account ?? ''}
            onChange={(e) =>
              patch({
                account: isAccount(e.target.value) ? e.target.value : undefined,
              })
            }
          >
            <option value="">일반계좌</option>
            {Object.entries(accountName).map(([id, name]) => (
              <option
                key={id}
                value={id}
                disabled={!korean && draft.account !== id}
              >
                {name}
                {!korean && ' · 국내 상장 ETF만'}
              </option>
            ))}
          </select>
        </label>
        {swapped ? (
          <div className="accountSwap">
            <p className="hint">
              ISA와 연금저축에는 국내 상장 ETF만 담을 수 있습니다.
            </p>
            <button
              type="button"
              onClick={() => {
                note('')
                setDraft(swapped)
              }}
            >
              같은 지수의 국내 상장 ETF로 바꾸기
            </button>
          </div>
        ) : (
          <p className="hint">
            {draft.account === 'pension'
              ? `한 해 1,800만원까지 넣고, ${payFrom}세부터 ${payYears}년 동안 똑같이 나눠 받는다고 가정합니다.`
              : draft.account
                ? '한 해 2,000만원, 모두 1억원까지 넣습니다. 3년을 채워야 세금 혜택을 받습니다.'
                : korean
                  ? '번 돈과 분배금에서 배당소득세 15.4%를 뺍니다. ISA나 연금저축으로 바꿔 비교해 보세요.'
                  : 'ISA와 연금저축은 국내 상장 ETF만 담았을 때 고를 수 있습니다.'}
          </p>
        )}
        <div className="pair">
          {field('initial', '초기 투자금', '만원')}
          {field('monthly', '월 적립금', '만원')}
        </div>
        {detail ? (
          <FutureFields
            detail={detail}
            update={(detail) => patch({ detail })}
          />
        ) : (
          <>
            <YearField
              name="투자 기간"
              value={draft.years}
              update={(years) => patch({ years })}
            />
            {filled && (
              <p className="hint fillHint">
                가상 과거는 최근 10년치만 있어요. 그보다 앞선{' '}
                {filled.months / 12}년은 장기 평균을 참고한 연 {filled.rate}%로
                자체 생성합니다.
              </p>
            )}
            {draft.future ? (
              <>
                {field('rate', '연 가격수익률 가정', '%')}
                <p className="hint">
                  처음 값 {initial.rate}%는 S&amp;P 500 가격지수의 1957–2025년
                  평균 약 7.5%를 낮춰 잡은 가정입니다. 여기에 더하는 예시
                  배당률은 {yieldText(draft)}입니다.
                </p>
                <RateGuide dividends={false} />
              </>
            ) : (
              <label>
                환율
                <select
                  value={Number(draft.fixed)}
                  onChange={(e) => patch({ fixed: e.target.value === '1' })}
                >
                  <option value="0">가상 월별 환율</option>
                  <option value="1">1달러당 1,400원 고정</option>
                </select>
              </label>
            )}
          </>
        )}
        <TaxFields
          choice={draft}
          change={patch}
          account={draft.account ? accountName[draft.account] : undefined}
          checkable={!someKorean(draft)}
        />
        <p className="hint">
          {draft.account
            ? '분배금은 계좌 안에서 세금 없이 재투자합니다.'
            : korean
              ? '분배금에서 15.4%를 뺀 뒤 재투자합니다.'
              : '일반 배당에서 미국 원천세 15%를 뺀 뒤 재투자합니다.'}
          {draft.account && draft.tax === 'standard'
            ? ' 2027년 규칙을 전 기간에 적용하며 다른 연금이나 ISA는 없다고 가정합니다.'
            : draft.tax === 'standard'
              ? ' 한국 5년 이상 거주, 다른 금융소득·주식 양도손익 없음, 조약 적용, 회사형 ETF를 가정합니다. 연간 세전 배당이 2천만원을 초과하면 세후 추정을 중단합니다.'
              : draft.tax === 'excluded'
                ? ' 매도 후 수령액과 양도세 추정을 생략합니다.'
                : ' 연간 세전 배당이 2천만원을 초과하면 최종 수령액은 표시하지 않습니다.'}
        </p>
      </div>
      <div className="actions">
        {message && <p role="alert">{message}</p>}
        {message && fitting !== null && (
          <button
            type="button"
            className="fitting"
            onClick={() => patch({ monthly: fitting })}
          >
            월 적립금 {fitting}만원으로 맞추기
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setDraft(starter)
            remember(undefined)
            search('')
          }}
        >
          <RotateCcw size={16} />
          초기화
        </button>
        <button className="primary" disabled={!!message}>
          조건 적용
          <ArrowRight size={17} />
        </button>
      </div>
    </form>
  )
}
