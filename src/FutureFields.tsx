import { RateGuide } from './RateGuide'
import { label, maxYears, yieldOf, type FutureDetail, type Plan } from './demo'

// Keep inputs attached to their ticker through additions, removals and reordering.
export function alignDetail(p: Plan, previous?: FutureDetail): FutureDetail {
  return {
    basis: 'price',
    years: previous?.years ?? p.years,
    startFx: previous?.startFx ?? 1400,
    endFx: previous?.endFx ?? 1400,
    rates: Object.fromEntries(
      p.holdings.map(({ id }) => [
        id,
        previous?.rates[id] ?? { price: p.rate, dividend: yieldOf(id) },
      ]),
    ),
  }
}

function NumberBox({
  name,
  value,
  unit,
  update,
  signed = false,
}: {
  signed?: boolean
  name: string
  value: number
  unit: string
  update: (n: number) => void
}) {
  return (
    <span className="number">
      {signed && (
        <button
          className="bare flipSign"
          type="button"
          aria-label={name + ' 부호 전환'}
          disabled={!value}
          onClick={() => update(-value)}
        >
          ±
        </button>
      )}
      <input
        type="number"
        required
        aria-label={name}
        step={unit === '년' ? 1 : 'any'}
        inputMode={unit === '년' ? 'numeric' : 'decimal'}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => update(e.target.valueAsNumber)}
      />
      {unit}
    </span>
  )
}

export function YearField({
  name,
  value,
  update,
}: {
  name: string
  value: number
  update: (n: number) => void
}) {
  return (
    <>
      <label className="yearField">
        투자 기간 <small>1~{maxYears}년</small>
        <NumberBox name={name} value={value} unit="년" update={update} />
      </label>
      <div className="seg yearChoices">
        {[1, 3, 5, 10, 20, 30, 40].map((y) => (
          <button
            key={y}
            type="button"
            aria-pressed={y === value}
            onClick={() => update(y)}
          >
            {y}년
          </button>
        ))}
      </div>
    </>
  )
}

export function FutureFields({
  detail,
  update,
}: {
  detail: FutureDetail
  update: (v: FutureDetail) => void
}) {
  const { rates } = detail
  return (
    <section className="futureFields" aria-label="미래 상세 조건">
      <h3>종목별 연간 가정</h3>
      <p className="hint">
        배당을 뺀 가격수익률을 입력하세요. 배당 포함 총수익률은 사용할 수
        없습니다.
      </p>
      <div className="rateGrid rateLabels" aria-hidden="true">
        <span>종목</span>
        <span>가격수익률</span>
        <span>세전 배당률</span>
      </div>
      {Object.entries(rates).map(([id, r]) => (
        <div key={id} className="rateGrid">
          <b>{label(id)}</b>
          {(['price', 'dividend'] as const).map((key) => (
            <NumberBox
              key={key}
              signed={key === 'price'}
              name={
                label(id) +
                (key === 'price' ? ' 연 가격수익률' : ' 연 세전 배당률')
              }
              unit="%"
              value={r[key]}
              update={(v) =>
                update({
                  ...detail,
                  rates: { ...rates, [id]: { ...r, [key]: v } },
                })
              }
            />
          ))}
        </div>
      ))}
      <p className="hint">
        가격 −50~50% · 배당 0~100%. 세전 배당률의 1/12을 매월 말 종가에
        적용합니다.
      </p>
      <RateGuide dividends />
      <h3>투자 기간과 환율</h3>
      <YearField
        name="상세 투자 기간"
        value={detail.years}
        update={(years) => update({ ...detail, years })}
      />
      <div className="pair">
        {(['startFx', 'endFx'] as const).map((key) => {
          const name = key === 'startFx' ? '시작 환율' : '종료 환율'
          return (
            <label key={key}>
              {name}
              <NumberBox
                name={name}
                unit="원"
                value={detail[key]}
                update={(v) => update({ ...detail, [key]: v })}
              />
            </label>
          )
        })}
      </div>
      <p className="hint">
        1달러당 원화 금액입니다. 두 값이 같으면 환율이 고정되고, 다르면 매월
        같은 비율로 변합니다.
      </p>
    </section>
  )
}
