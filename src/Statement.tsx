import { useState } from 'react'
import { ChevronDown, Download, Landmark, ListOrdered } from 'lucide-react'
import {
  accountOf,
  allKorean,
  isKorean,
  label,
  someKorean,
  exampleAsset,
  detailOf,
  fxLabel,
  fillOf,
  fmt,
  signed,
  pct,
  type Plan,
  type simulate,
  type Row,
} from './demo'
import { creditNote, isOverIncome, saleName, saleTax } from './sale'
import { payFrom, payYears, shelterPolicy } from './shelter'
import { download as saveFile } from './download'
import { policy, type Balance } from './engine'

type Result = ReturnType<typeof simulate>
const won = (value: number | null) => (value === null ? '—' : fmt(value) + '원')
const detail = (v: string | number, precision = 8) =>
  Number(v).toLocaleString('ko-KR', { maximumFractionDigits: precision })
// Korean funds trade in won; the ledger keeps every amount in dollars.
const price = (e: { id: string; fx: string }, usd: string) =>
  isKorean(e.id)
    ? detail(Number(usd) * Number(e.fx), 2) + '원'
    : '$' + detail(usd)
const dollars = (v: string | number) => '$' + detail(v, 2)
function Change({ value, usd = false }: { value: number; usd?: boolean }) {
  const n = Math.round(Math.abs(value) * (usd ? 100 : 1)) * Math.sign(value)
  return (
    <b className={n > 0 ? 'positive' : n < 0 ? 'negative' : ''}>
      {signed(n)}
      {usd ? dollars(Math.abs(value)) : won(Math.abs(value))}
    </b>
  )
}
export function Notes({ plan }: { plan: Plan }) {
  const forecast = detailOf(plan)
  const filled = fillOf(plan)
  return (
    <div className="notes">
      <h3>가상 데이터로 체험하는 시뮬레이터</h3>
      <p>
        실제 시세·분배금·환율과 무관한 예시입니다. 과거 성과나 미래 전망으로
        해석할 수 없습니다.
      </p>
      <h3>어떻게 매수하나요?</h3>
      <p>
        시작일과 매월 말 납입금을 지정 비중대로 소수점 매수합니다. 거래일과
        결제일은 같고 수수료와 환전 비용은 0원으로 가정합니다. 보유분 매도나
        리밸런싱은 없습니다.
      </p>
      <p>
        {forecast
          ? '시작 가격은 종목당 100달러입니다. 각 종목에 배당을 제외한 연 가격수익률을 입력하고, 1에 연 수익률을 더한 값의 12제곱근을 매월 곱합니다. 월말 종가에 연 세전 배당률의 1/12을 곱해 주당 배당을 계산합니다. 당월 납입 전 보유분에만 지급하며 원천세 15%를 뺀 뒤 같은 종목에 재투자합니다.'
          : plan.future
            ? '입력한 포트폴리오 연 가격수익률을 월복리로 환산해 모든 종목에 적용합니다. 월 성장배수는 (1 + 연 수익률)의 12제곱근입니다. 배당은 제외합니다.'
            : '가상 종가에 아래 연 세전 배당률의 1/12을 곱해 주당 배당을 만듭니다. 월말 납입 전 보유분에 대해 당일 지급하고, 미국 원천세 15%를 뺀 뒤 같은 종목을 매수합니다. 가격은 배당을 빼고 평균 연 7%로 오르며 종목마다 출렁이는 폭만 다릅니다. 1·3·5·10년은 어느 종목이든 평균이 같습니다.'}
      </p>
      {forecast && (
        <p>
          {forecast.years}년 동안 매달 같은 성장률과 배당률을 가정합니다. 실제
          가격 변동이나 배당 변화를 예측하지 않습니다.{' '}
          {Object.entries(forecast.rates)
            .map(
              ([id, r]) =>
                label(id) +
                ' 가격 ' +
                r.price +
                '% · 세전 배당 ' +
                r.dividend +
                '%',
            )
            .join(' / ')}
        </p>
      )}
      {!plan.future && (
        <p>
          {plan.holdings
            .map(
              (h) =>
                label(h.id) +
                ' ' +
                Number((exampleAsset(h.id)[4] * 100).toFixed(2)) +
                '%',
            )
            .join(' · ')}
        </p>
      )}
      {filled && (
        <>
          <h3>자체 생성한 앞쪽 {filled.months / 12}년</h3>
          <p>
            가상 과거는 2015.12–2025.12 10년치입니다. 더 긴 기간을 고르면 첫
            가격에서 거꾸로 거슬러 올라가며 가격을 만듭니다. 모든 종목에 배당을
            뺀 연 {filled.rate}% 복리 상승률을 매달 같은 비율로 적용합니다.
            S&amp;P 500 가격지수의 1957–2025년 연복리 상승률 약 7.5%를 낮춰 잡은
            가정이며 종목별 실제 과거와 무관합니다. 최근 10년의 평균도 같습니다.
            배당률은 그대로 쓰고{' '}
            {plan.fixed
              ? '환율은 1,400원으로 고정합니다.'
              : '환율은 2015.12 값으로 고정합니다.'}{' '}
            생성 구간에는 하락과 회복이 없으므로 최대 하락률은 최근 10년에서만
            나옵니다.
          </p>
        </>
      )}
      <h3>수익률과 환율 효과</h3>
      <p>
        차트 수익률은 해당 시점까지의 손익을 누적 납입금으로 나눈 값입니다.
        그래프 위의 ‘3년 뒤’ 같은 버튼을 누르면 시작하고 그만큼 지난 때의
        금액으로 그래프, 수령액, 정산표가 함께 바뀝니다.
      </p>
      <p>
        월 IRR은 매월 같은 간격으로 납입한 돈이 종료 평가액이 되는 월
        수익률입니다. 이를 12개월 복리로 연환산하므로 실제 일수를 쓰는 일별
        분석의 XIRR과 차이가 날 수 있습니다. 시간가중 수익률은 매월 납입 직전
        평가액을 전월 말 잔고로 나눈 배수를 첫 매수 이후부터 곱합니다. 둘 다
        원화 기준이며 매도세 차감 전입니다.
      </p>
      <p>
        {forecast
          ? '원/달러 환율은 ' +
            fxLabel(forecast) +
            '입니다. 매월 시작 환율에 (종료 환율 ÷ 시작 환율)의 (경과 개월 ÷ 전체 개월) 제곱을 곱해 계산합니다.'
          : plan.fixed || plan.future
            ? '환율은 1달러당 1,400원으로 고정합니다.'
            : '시연용 월별 환율을 적용합니다.'}{' '}
        달러 원금은 납입일마다 환전한 금액의 합입니다. 환율 효과는 같은 원화
        납입금을 시작 환율로 매번 환전하고 배당도 다시 계산한 경우와의 평가액
        차이입니다.
      </p>
      <h3>하락과 회복</h3>
      <p>
        시간가중 원화 지수의 월말 고점부터 회복까지를 한 사건으로 묶습니다. 월중
        저점은 반영되지 않습니다.
      </p>
      {(someKorean(plan) || plan.account) && (
        <>
          <h3>국내 상장 ETF와 계좌 · {shelterPolicy}</h3>
          <p>
            일반계좌에서는 분배금과 팔 때의 이익에 배당소득세 15.4%를 뺍니다.
            손실이 난 종목은 다른 종목의 이익을 줄여 주지 않습니다. 이자와
            배당이 한 해 2천만원을 넘으면 다음 해 종합소득세가 달라지는데, 다른
            소득을 알 수 없어 뺀 금액에 넣지 않고 따로 알립니다.
          </p>
          <p>
            ISA는 계좌 전체 이익에서 일반형 200만원, 서민형 400만원을 뺀
            나머지에 9.9%를 적용합니다. 3년이 안 된 시점은 혜택 없이 15.4%로
            계산합니다. 한 계약을 끝까지 유지한다고 봅니다.
          </p>
          <p>
            연금저축은 {payFrom}세부터 {payYears}년 동안 똑같이 나눠 받고, 받는
            동안에는 더 불어나지 않는다고 봅니다. 세금은 5.5%에서 시작해
            70세부터 4.4%이며, 한 해 과세 대상이 1,500만원을 넘으면 16.5%입니다.
            세액공제를 받지 않은 돈에는 세금이 없습니다. 돌려받는 세금은 금액에
            더하지 않습니다. 나이와 공제율까지 정하려면 목표·세금의 연금저축에서
            계산하세요.
          </p>
          <p>
            국내 상장 ETF는 같은 지수를 따르는 미국 ETF와 같은 가상 가격 경로를
            씁니다. 가상 배당률은 미국에서 15%를 먼저 뗀 값입니다. 보수, 환헤지,
            추적 오차와 외국납부세액 공제는 넣지 않습니다. 상품 이름은 예시이며
            추천이 아닙니다.
          </p>
        </>
      )}
      <h3>미국 상장 종목과 일반계좌 · {policy.version}</h3>
      <p>
        {policy.reviewed} 확인 · {policy.year}년 규칙을 전체 경로에 고정한
        추정입니다. 과거 세법을 재현하지 않습니다. 한국에 5년 이상 계속 거주하는
        개인이자 미국 비거주·비시민권자, 국내 증권사 이용, 조약 적용, 다른
        금융소득과 다른 주식 양도손익이 없는 경우를 가정합니다.
      </p>
      <p>
        예시 ETF는 모두 회사형, 분배금은 전액 일반 배당, 국내 추가 원천세는
        0으로 가정합니다. 실제 종목별 세무 분류는 확인되지 않았습니다. 어느 해든
        세전 배당이 2천만원을 넘으면 종합과세에 필요한 정보가 부족해 최종 세후
        금액을 표시하지 않습니다.
      </p>
      <p>
        세전 평가액은 원천세 없이 배당 전액을 재투자한 별도 경로입니다. 지급일에
        소득이 귀속되고 거래일에 결제된다고 가정합니다. 취득원가는 납입금과
        재투자 순배당의 합입니다. 전량 매도 시 종목별 원화 양도손익을 합쳐
        250만원까지 한 번 공제한 뒤 초과분에 국세 20%와 지방세 2%를 적용합니다.
        예상 세액을 미리 뺀 수령액이며 실제 결제액이나 신고세액은 다를 수
        있습니다. 각 금액을 표시할 때 반올림해 합계에 차이가 날 수 있습니다.
      </p>
      <p className="sources">
        <a
          href="https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=13452&nttSn=1350977"
          target="_blank"
          rel="noreferrer"
        >
          국세청 해외주식과 세금
        </a>
        <a
          href="https://www.irs.gov/pub/irs-trty/korea.pdf#page=17"
          target="_blank"
          rel="noreferrer"
        >
          한미 조세조약 제12조
        </a>
        <a
          href="https://www.law.go.kr/법령/지방세법/제103조의3"
          target="_blank"
          rel="noreferrer"
        >
          지방세법 제103조의3
        </a>
      </p>
    </div>
  )
}
export function Settlement({
  last,
  reason,
  noDividends = false,
  unverified = false,
  plan,
  when = '종료일에',
}: {
  /** Missing for daily data, which only holds US funds. */
  plan?: Plan
  when?: string
  last: Balance
  reason: string
  noDividends?: boolean
  unverified?: boolean
}) {
  const end = plan && (last as Row)
  const shelter = end?.shelter
  const funds = !!plan && someKorean(plan)
  const foreign = !plan || !allKorean(plan)
  return (
    <>
      {reason && <p role="status">{reason}</p>}
      <div className="columns">
        <section className="breakdown">
          <h3>
            보유 중 쌓인 손익 <small>매도 전</small>
          </h3>
          <div>
            납입 원금<b>{won(last.paid)}</b>
          </div>
          <div className="grossPath">
            세전 평가액<b>{won(last.grossValue)}</b>
          </div>
          <div>
            세전 배당<b>{won(last.grossDiv)}</b>
          </div>
          <div>
            {unverified
              ? '배당 원천세 가정 · 15%'
              : foreign && !funds
                ? '미국 배당 원천세'
                : '배당에서 뗀 세금'}
            <b>{won(last.withheld)}</b>
          </div>
          <div>
            재투자 순배당<b>{won(last.netDiv)}</b>
          </div>
          <div>
            취득원가<b>{won(last.cost)}</b>
          </div>
          <div>
            실현 매매손익<b>0원</b>
          </div>
          <div>
            미실현 매매손익
            <Change value={last.gain} />
          </div>
          <div className="subtotal">
            계좌 평가액<b>{won(last.value)}</b>
          </div>
          <p>
            세전 평가액은 원천세 없이 배당 전액을 재투자한 비교값입니다.{' '}
            {noDividends
              ? '미래 가정은 배당과 배당 원천세를 제외합니다.'
              : '원천세는 지급할 때 한 번만 차감합니다. 순배당으로 매수한 금액은 취득원가에 포함합니다.'}
          </p>
        </section>
        <section className="breakdown">
          <h3>
            {plan?.account === 'pension'
              ? '연금으로 받으면'
              : when + ' 모두 팔면'}{' '}
            <small>{plan ? accountOf(plan) : '일반계좌'}</small>
          </h3>
          {foreign && last.capitalTax !== null && (
            <div>
              합산 양도손익
              <Change value={last.foreignGain} />
            </div>
          )}
          {unverified && (
            <p>
              파일의 종목명만으로는 상품의 과세 유형과 분배 성격을 알 수
              없습니다. 거래일 환율도 세무상 결제 환율과 다를 수 있습니다.
            </p>
          )}
          {foreign && last.capitalTax !== null && (
            <>
              <div>
                적용한 기본공제<b>{won(last.deduction)}</b>
              </div>
              <div>
                과세표준<b>{won(last.taxBase)}</b>
              </div>
              <div>
                양도소득세 · 20%<b>{won(last.incomeTax)}</b>
              </div>
              <div>
                지방소득세 · 2%<b>{won(last.localTax)}</b>
              </div>
              <div>
                예상 양도세 합계<b>{won(last.capitalTax)}</b>
              </div>
            </>
          )}
          {funds && last.fundTax !== null && (
            <>
              <div>
                국내 상장 ETF의 이익<b>{won(last.fundGain)}</b>
              </div>
              <div>
                배당소득세 · 15.4%<b>{won(last.fundTax)}</b>
              </div>
            </>
          )}
          {shelter && (
            <>
              <div>
                {plan?.account === 'pension'
                  ? '공제받지 않아 세금 없는 원금'
                  : '비과세 이익'}
                <b>{won(shelter.free)}</b>
              </div>
              <div>
                과세 대상<b>{won(shelter.base)}</b>
              </div>
              <div>
                {plan?.account === 'pension'
                  ? shelter.over
                    ? '연금소득세 · 최고 16.5%'
                    : '연금소득세 · 5.5~4.4%'
                  : shelter.early
                    ? '배당소득세 · 15.4%'
                    : 'ISA 세금 · 9.9%'}
                <b>{won(shelter.tax)}</b>
              </div>
            </>
          )}
          {last.takeHome !== null && (
            <>
              <div>
                세후 순손익
                <Change value={last.netProfit!} />
              </div>
              <div className="subtotal">
                예상 수령액<b>{won(last.takeHome)}</b>
              </div>
            </>
          )}
          <p>
            {end && plan && shelter && plan.account === 'pension' && (
              <>{creditNote(plan, end)}입니다. </>
            )}
            {shelter?.early && '3년 전에 해지하면 ISA의 세금 혜택이 없습니다. '}
            {end && funds && last.fundTax !== null && isOverIncome(end) && (
              <>
                이자와 배당이 한 해 2천만원을 넘어 다음 해 종합소득세를 더 낼 수
                있습니다. 다른 소득에 따라 달라 이 금액에서 빼지
                않았습니다.{' '}
              </>
            )}
            {last.totalTax !== null && (
              <>
                배당 원천세를 포함한 총 예상 세금은 <b>{won(last.totalTax)}</b>
                입니다.{' '}
              </>
            )}
            {last.takeHome === null && last.capitalTax === null
              ? '매도세와 최종 수령액은 추정하지 않습니다.'
              : (plan ? '가상 ' + accountOf(plan) : '가상 일반계좌') +
                ' · 2027년 규칙을 전 기간에 적용합니다. 다른 계좌 손익과 추가 과세, 신고용 절사는 반영하지 않습니다.'}
          </p>
        </section>
      </div>
      <p className="taxFootnote">
        원화 기준 · 배당 지급일 귀속 · 거래일 결제 가정 ·{' '}
        {foreign && policy.version + ' · '}
        {funds && shelterPolicy + ' · '}
        {policy.reviewed} 확인
      </p>
    </>
  )
}

export function Report({
  result,
  plan,
  help,
  openLedger,
  when = '',
}: {
  /** The moment shown, when it is not the end. */
  when?: string
  result: Result
  plan: Plan
  help: () => void
  openLedger: () => void
}) {
  const { rows, investorAnnual } = result
  const last = rows.at(-1)!
  return (
    <details className="receipt">
      <summary>
        <span>
          <Landmark size={19} />
          {plan.account ? saleName(plan) : '매도 후 수령액'}{' '}
          <small>
            {when || '종료일'} · {policy.year}년 가정
          </small>
        </span>
        <strong>
          {last.takeHome === null ? '추정 제외' : won(last.takeHome)}{' '}
          <ChevronDown size={18} />
        </strong>
      </summary>
      <div className="report">
        <Settlement
          last={last}
          plan={plan}
          when={when || '종료일에'}
          reason={result.assessment.reason}
          noDividends={plan.future && !detailOf(plan)}
        />
        <section className="breakdown returns">
          <h3>
            수익률과 환율 효과 <small>매도 전</small>
          </h3>
          <div>
            투자자 연환산 수익률 · 월 IRR 기준<b>{pct(investorAnnual)}</b>
          </div>
          <div>
            입출금 효과를 뺀 누적 수익률 · TWR<b>{pct(last.unit - 1)}</b>
          </div>
          <div>
            달러 원금 대비 손익
            <Change value={last.usdProfit} usd />
          </div>
          <div>
            원화 원금 대비 손익
            <Change value={last.profit} />
          </div>
          <div>
            시작 환율 유지 시 평가액<b>{won(last.fixedValue)}</b>
          </div>
          <div>
            환율 효과
            <Change value={last.fxEffect} />
          </div>
        </section>
        <div className="reportActions">
          <button onClick={openLedger}>
            <ListOrdered size={17} />
            거래 원장
          </button>
          <button className="link" onClick={help}>
            계산 기준과 출처
          </button>
        </div>
      </div>
    </details>
  )
}

export function Ledger({ result, plan }: { result: Result; plan: Plan }) {
  const { rows, ledger } = result
  const [month, select] = useState(rows.length - 1)
  const row = rows[month]
  const entries = ledger.filter((e) => e.date === row.date)
  function download() {
    const payload = {
      source: 'Longviewbird synthetic data · v0.2',
      policy,
      plan,
      ...result,
    }
    saveFile(
      'longviewbird-simulation.json',
      new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      }),
    )
  }
  return (
    <>
      <div className="ledgerNav">
        <select
          aria-label="거래 월"
          value={month}
          onChange={(e) => select(Number(e.target.value))}
        >
          {[...rows].reverse().map((r) => (
            <option key={r.month} value={r.month}>
              {r.label}
            </option>
          ))}
        </select>
        <button onClick={download}>
          <Download size={16} />
          전체 JSON
        </button>
      </div>
      <div className="notes ledger" key={month}>
        <p>
          가상 거래 · 1달러당 {detail(row.fx)}원
          {month < (result.filled?.months ?? 0) && ' · 자체 생성 구간'}
        </p>
        <p>
          세전 평가액 {won(row.grossValue)} · 계좌 평가액 {won(row.value)}
        </p>
        <p>
          {row.takeHome !== null
            ? '전량 매도 시 예상 수령액 ' + won(row.takeHome)
            : result.assessment.reason}
        </p>
        <h3>월말 보유 내역</h3>
        {Object.entries(row.positions).map(([id, pos]) => (
          <div key={id} className="position">
            <b>
              {label(id)} · {detail(pos.shares)}주
            </b>
            <p>
              취득원가 {won(pos.cost)} · 평가액 {won(pos.value)}
            </p>
            <p>
              미실현 손익 <Change value={pos.gain} />
            </p>
          </div>
        ))}
        <h3>
          이번 달 거래 <small>{entries.length}건</small>
        </h3>
        {!entries.length && <p>이달에는 거래가 없습니다.</p>}
        {entries.map((e, i) => (
          <details key={i} className="trade">
            <summary>
              {label(e.id)} ·{' '}
              {e.kind === 'buy'
                ? '납입 매수'
                : e.kind === 'reinvest'
                  ? '배당 재투자'
                  : '주식 분할'}
              <b>{won(Number(e.amount))}</b>
              <ChevronDown size={16} />
            </summary>
            <div className="breakdown">
              {e.kind === 'reinvest' && (
                <>
                  <div>
                    배당 대상 수량<b>{detail(e.eligible!)}주</b>
                  </div>
                  <div>
                    주당 세전 배당<b>{price(e, e.perShare!)}</b>
                  </div>
                  <div>
                    세전 배당<b>{price(e, e.grossUsd!)}</b>
                  </div>
                  <div>
                    {isKorean(e.id) ? '배당소득세' : '미국 원천세'}
                    <b>{price(e, e.withheldUsd!)}</b>
                  </div>
                </>
              )}
              <div>
                {isKorean(e.id) ? '매수액' : '달러 매수액'}
                <b>{price(e, e.amountUsd)}</b>
              </div>
              <div>
                종가<b>{price(e, e.price)}</b>
              </div>
              <div>
                수량 변동<b>{detail(e.change)}주</b>
              </div>
              <div>
                거래 후 보유 수량<b>{detail(e.shares)}주</b>
              </div>
              <div>
                거래 후 종목 취득원가<b>{won(Number(e.cost))}</b>
              </div>
            </div>
          </details>
        ))}
        <p>
          표시 금액과 수량은 반올림합니다. 전체 JSON에는 투자 조건과 가상 입력
          자료, 거래별 계산값, 월별 잔액이 포함됩니다.
        </p>
      </div>
    </>
  )
}
