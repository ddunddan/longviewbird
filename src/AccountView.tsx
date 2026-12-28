import { useState } from 'react'
import { Decimal } from 'decimal.js'
import {
  ArrowRight,
  ChevronDown,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import { accountPolicy, compareAccounts, type Comparison } from './accounts'
import { fmt } from './demo'
import { policy } from './tax'
import { AccountTabs } from './AccountTabs'
import './accounts.css'
import './pension.css'

const example = {
  product: 'kr',
  eligible: true,
  deposit: '1000',
  years: '5',
  weight: '70',
  change: '60',
  basis: 'same',
  taxGain: '',
  isa: 'basic',
  salary: '5500',
  transfer: '1000',
  days: '30',
}
type Draft = typeof example
type Amount =
  | 'deposit'
  | 'weight'
  | 'years'
  | 'change'
  | 'taxGain'
  | 'salary'
  | 'transfer'
  | 'days'
const money = (n: number) => fmt(n) + '원'
const amount = (value: string, scale = 1) => {
  if (!/^-?\d+(\.\d+)?$/.test(value)) return NaN
  const n = new Decimal(value).times(scale)
  return n.isInteger() ? n.toNumber() : NaN
}
function read(d: Draft): Comparison {
  const deposit = amount(d.deposit, 10000)
  const weight = amount(d.weight)
  const rate = amount(d.change, 100)
  // Percent allocation × cumulative ETF return in basis points.
  const gain =
    rate >= -10000 && rate <= 1000000
      ? new Decimal(deposit)
          .times(weight)
          .times(rate)
          .div(1e6)
          .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
          .toNumber()
      : NaN
  return {
    product: d.product === 'kr' ? 'kr' : 'us',
    eligible: d.eligible,
    deposit,
    weight,
    years: amount(d.years),
    gain,
    taxGain:
      d.basis === 'same'
        ? gain
        : d.basis === 'custom'
          ? amount(d.taxGain, 10000)
          : null,
    isa: d.isa === 'basic' || d.isa === 'preferred' ? d.isa : 'unknown',
    salary: d.salary === '' ? null : amount(d.salary, 10000),
    transfer: amount(d.transfer, 10000),
    days: amount(d.days),
  }
}

type Result = ReturnType<typeof compareAccounts>
function Cash({
  title,
  row,
  reason,
  isa = false,
}: {
  title: string
  row: Result['general']
  reason?: string
  isa?: boolean
}) {
  return (
    <div className="cashRow">
      <div>
        <h3>{title}</h3>
        <strong>{row?.net != null ? money(row.net) : '계산 보류'}</strong>
      </div>
      {row?.net != null && row.tax !== null ? (
        <>
          {row.balance > 0 && (
            <div className="cashTrack" aria-hidden="true">
              <div style={{ width: (row.net / row.balance) * 100 + '%' }} />
            </div>
          )}
          <div className="cashNote">
            <span>과세 대상 {money(row.taxable!)}</span>
            <span>
              {isa ? '만기' : '매도'} 세금 {money(row.tax)}
            </span>
          </div>
        </>
      ) : (
        <p>{row?.reason || reason}</p>
      )}
    </div>
  )
}

export function Accounts({
  home,
  go,
}: {
  home: () => void
  go: (hash: string) => void
}) {
  const [d, set] = useState(example)
  const [editing, expand] = useState(
    () => window.matchMedia('(min-width: 901px)').matches,
  )
  const p = read(d)
  const r = compareAccounts(p)
  const diff =
    r.isa?.net != null && r.general?.net != null
      ? r.isa.net - r.general.net
      : null
  const salaryKnown =
    Number.isSafeInteger(p.salary) && p.salary! > 0 && p.salary! <= 1e9
  const update = (patch: Partial<Draft>) => set({ ...d, ...patch })
  function number(key: Amount, label: string, unit: string) {
    return (
      <label>
        {label}
        <span className="number">
          <input
            type="number"
            aria-label={label}
            step="any"
            value={d[key]}
            onChange={(e) => update({ [key]: e.target.value })}
          />
          {unit}
        </span>
      </label>
    )
  }
  return (
    <main id="main" className="accountView">
      <AccountTabs current="#accounts" go={go} />
      <div className="accountTitle">
        <h1>계좌 비교</h1>
        <p>국내 상장 해외주식형 ETF 한 종목을 같은 조건으로 비교합니다.</p>
        <span>{policy.year}년 세법 · 가상 일시납</span>
      </div>
      <div className="accountLayout">
        <details
          className="accountInputs surface"
          open={editing}
          onToggle={(e) => expand(e.currentTarget.open)}
        >
          <summary>
            <SlidersHorizontal size={17} />
            비교 조건
            <ChevronDown size={17} />
          </summary>
          <div className="accountFields">
            <label>
              비교 상품
              <select
                value={d.product}
                onChange={(e) => update({ product: e.target.value })}
              >
                <option value="kr">국내 상장 해외주식형 ETF</option>
                <option value="us">미국 직상장 ETF·주식</option>
              </select>
            </label>
            <p>
              국내 대체 상품을 별도로 가정합니다. 미국 종목의 수익률은 가져오지
              않습니다. 입력값은 저장하지 않습니다.
            </p>
            <div className="accountPair">
              {number('deposit', '일시납 원금', '만원')}
              {number('years', '투자 기간', '년')}
            </div>
            <div className="accountPair">
              {number('weight', 'ETF 매수 비중', '%')}
              {number('change', 'ETF 누적 수익률', '%')}
            </div>
            <p>
              전체 기간의 원화 가격 변화율을 입력하세요. 남는 돈은 무이자
              현금으로 둡니다.
            </p>
            <label>
              과표증분 방식
              <select
                value={d.basis}
                onChange={(e) => update({ basis: e.target.value })}
              >
                <option value="same">매매차익과 같다고 가정</option>
                <option value="custom">보유 수량 전체 금액 입력</option>
                <option value="unknown">미확인 · 세후 계산 보류</option>
              </select>
            </label>
            {d.basis === 'custom' && number('taxGain', '과표증분 합계', '만원')}
            <label>
              ISA 유형
              <select
                value={d.isa}
                onChange={(e) => update({ isa: e.target.value })}
              >
                <option value="basic">일반형 · 200만원 비과세</option>
                <option value="preferred">
                  서민형·농어민형 · 400만원 비과세
                </option>
                <option value="unknown">유형 미확인</option>
              </select>
            </label>
            {number('salary', '총급여', '만원')}
            <p>
              근로소득만 있는 경우의 연간 총급여입니다. 모르면 비워 두세요. ISA
              유형은 가입 시점 기준으로 따로 선택합니다.
            </p>
            <label className="accountCheck">
              <input
                aria-label="비교 조건 확인"
                type="checkbox"
                checked={d.eligible}
                onChange={(e) => update({ eligible: e.target.checked })}
              />
              가입 자격을 갖춘 거주자, 다른 금융소득·연금 납입 없는 예시
            </label>
            <button onClick={() => set(example)}>
              <RotateCcw size={15} />
              예시로 초기화
            </button>
          </div>
        </details>
        <div className="accountResults">
          {!r.general ? (
            <section className="accountPanel surface">
              <h2>계산 보류</h2>
              <p role="alert">
                {p.eligible &&
                p.product === 'kr' &&
                !Number.isFinite(p.gain) &&
                Number.isFinite(p.deposit) &&
                Number.isFinite(p.weight)
                  ? 'ETF 누적 수익률은 −100~10,000% 사이에서 소수 둘째 자리까지 입력하세요.'
                  : r.error}
              </p>
              {d.product === 'us' ? (
                <button onClick={home}>
                  미국 일반계좌 시뮬레이터로 <ArrowRight size={16} />
                </button>
              ) : (
                <button onClick={() => expand(true)}>비교 조건 열기</button>
              )}
            </section>
          ) : (
            <>
              <section className="accountPanel surface">
                <div className="cashHeading">
                  <div>
                    <h2>매도 전 평가액</h2>
                    <b className="accountBalance">{money(r.general.balance)}</b>
                  </div>
                  <p>
                    <span>
                      {p.years}년 · ETF {p.weight}% · 누적 {d.change}%
                    </span>
                    <span>원금 {money(p.deposit)}</span>
                    <span>
                      매매손익 {p.gain > 0 ? '+' : ''}
                      {money(p.gain)}
                    </span>
                  </p>
                </div>
                <div className="cashLegend">
                  <span>세후 수령액</span>
                  <span>세금</span>
                </div>
                <Cash title="일반계좌 매도" row={r.general} />
                <Cash
                  title={
                    p.isa === 'basic'
                      ? '일반형 ISA 만기 해지'
                      : p.isa === 'preferred'
                        ? '서민형·농어민형 ISA 만기 해지'
                        : 'ISA 만기 해지'
                  }
                  row={r.isa}
                  reason={r.isaReason}
                  isa
                />
                <div className="accountDiff" role="status">
                  {diff === null ? (
                    '두 수령액이 모두 계산되면 차이를 보여 드립니다.'
                  ) : diff === 0 ? (
                    '두 계좌의 예상 수령액이 같습니다.'
                  ) : (
                    <>
                      {diff > 0 ? 'ISA' : '일반계좌'}에서{' '}
                      <strong>{money(Math.abs(diff))}</strong> 더 받을 것으로
                      추정합니다.
                    </>
                  )}
                </div>
                <p>
                  ISA는 매도 후 {r.isa ? money(r.isa.balance) : '매도대금'}을
                  계좌에 두고 만기 해지 때 정산합니다.{' '}
                  {p.taxGain !== null && (
                    <>과표증분은 {money(p.taxGain)}입니다. </>
                  )}
                  분배금·비용·외국납부세액은 모두 0원으로 가정합니다.
                </p>
              </section>
              <section className="accountPanel surface">
                <h2>연금계좌에 남는 돈</h2>
                <p>
                  매도한 돈은 계좌에 남고, 인출할 때 세금을 냅니다. 매달 넣고
                  55세 이후 연금으로 받는 금액은{' '}
                  <button className="link" onClick={() => go('#pension')}>
                    연금저축 적립
                  </button>
                  에서 계산합니다.
                </p>
                {(['pension', 'irp'] as const).map((k) => {
                  const row = r[k]
                  return (
                    <div className="pensionRow" key={k}>
                      <h3>{k === 'pension' ? '연금저축펀드' : '개인형 IRP'}</h3>
                      {row ? (
                        <>
                          <div>
                            매도 후 잔액<b>{money(row.balance)}</b>
                          </div>
                          <div>
                            공제 대상<b>{money(row.base)}</b>
                          </div>
                          <div>
                            국세 공제 한도액
                            <b>
                              {row.credit === null
                                ? '급여 확인 필요'
                                : money(row.credit)}
                            </b>
                          </div>
                        </>
                      ) : (
                        <p>{k === 'pension' ? r.pensionReason : r.irpReason}</p>
                      )}
                    </div>
                  )
                })}
                <p>
                  {salaryKnown
                    ? '총급여 ' +
                      money(p.salary!) +
                      ', 산출세액이 충분할 때의 납입 연도 국세 공제 추정입니다.'
                    : '총급여가 없거나 입력 범위를 벗어나 공제액을 계산하지 않습니다.'}{' '}
                  서로 다른 선택지이므로 공제액을 합치거나 잔액에 더하지
                  않습니다.
                </p>
              </section>
              <section className="accountPanel surface">
                <h2>ISA 만기 자금을 연금저축으로 옮기면</h2>
                <p>
                  만기 정산액 일부 또는 전부를 한 번에 이전하는 별도 예시입니다.
                  자금을 옮기는 해에도 급여는 같고 다른 연금 납입은 없다고
                  가정합니다.
                </p>
                <div className="accountPair">
                  {number('transfer', '연금 이전액', '만원')}
                  {number('days', '만기 후 경과일', '일')}
                </div>
                {r.transfer ? (
                  <dl className="conversionList">
                    <div>
                      <dt>이전 후 남는 현금</dt>
                      <dd>{money(r.transfer.remaining)}</dd>
                    </div>
                    <div>
                      <dt>추가 공제 한도</dt>
                      <dd>{money(r.transfer.extra)}</dd>
                    </div>
                    <div>
                      <dt>기본 한도 포함 공제 대상</dt>
                      <dd>{money(r.transfer.base)}</dd>
                    </div>
                    <div>
                      <dt>이전한 해 국세 공제 한도액</dt>
                      <dd>
                        {r.transfer.credit === null
                          ? '급여 확인 필요'
                          : money(r.transfer.credit)}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p role="status">{r.transferReason}</p>
                )}
              </section>
            </>
          )}
          <details className="surface accountNotes">
            <summary>
              계산 가정과 공식 근거
              <ChevronDown size={16} />
            </summary>
            <div>
              <p>
                {accountPolicy} · {policy.reviewed} 확인. 전 기간에{' '}
                {policy.year}년 제도를 적용합니다. 과거 세법이나 그 뒤의 개정은
                반영하지 않습니다.
              </p>
              <h3>동일한 가상 상품 한 종목</h3>
              <p>
                금융회사가 각 계좌에 허용한 국내 상장 일반 해외주식형 ETF를
                가정합니다. 신규 계좌에 한 번 납입하고 소수점 매수 후 만기까지
                보유합니다. 추가 납입·리밸런싱·다른 손익·과세 유보액·외국세액
                이월은 없습니다. 비용과 추적 오차, 환헤지, 배당 정책 때문에 미국
                상장 상품과 성과가 다를 수 있습니다.
              </p>
              <h3>과표증분과 만기 정산</h3>
              <p>
                매도와 매수 시점의 과표기준가격 차이에 보유 수량을 곱한 금액이
                과표증분입니다. 일반계좌는 매매차익과 과표증분 중 작은 금액에
                15.4%를 적용합니다. 둘 중 하나라도 0 이하이면 과세액은
                0원입니다. 일반 배당 국세 1천원 미만은 징수하지 않는 것으로
                봅니다.
              </p>
              <p>
                중개형 ISA는 3년 이상 정상 만기, 첫해 2천만원 이내입니다. 통산할
                다른 손익 없이 비과세 한도를 뺀 양수에 9.9%를 적용합니다. 직전
                3개 과세기간에 금융소득종합과세 대상이었던 경우 등은 제외합니다.
              </p>
              <h3>2027년에 새로 생긴 것</h3>
              <p>
                2027년에 넣는 돈부터 청년이 IRP에 넣은 돈은 총급여와 관계없이
                15%를 공제합니다. 청년의 나이 기준을 정할 시행령이 아직 나오지
                않아 계산에는 넣지 않았습니다. ISA 자금을 연금으로 옮길 때
                늘어나는 300만원 한도에서는 앞선 두 해에 공제받은 금액을 뺍니다.
                이 화면은 처음 옮기는 경우라 결과가 같습니다.
              </p>
              <p>
                이자와 배당에 세금이 없는 생산적금융 ISA도 생겼습니다. 국내
                주식과 국내 주식형 펀드를 담는 계좌이고 해외 주식에 투자하는
                펀드는 법에서 제외해, 이 비교에는 넣지 않았습니다.
              </p>
              <h3>연금과 이전</h3>
              <p>
                연금계좌 합산 연 1,800만원, 공제 대상은 연금저축 600만원, IRP
                포함 900만원까지입니다. 총급여 5,500만원 이하 15%, 초과 12%의
                국세 기준이며 지방세 공제와 실제 환급은 제외합니다. IRP는
                위험자산 매수 비중 70%까지 가정합니다. 통상 만 55세, 가입 5년,
                연금 개시 신청과 수령 한도를 확인해야 합니다.
              </p>
              <p>
                정상 만기 후 60일 이내 연금저축으로 옮기면 이전액의 10%와
                300만원 중 작은 금액만큼 한도가 늘어납니다. 공제 대상은 실제
                이전액을 넘지 않습니다. 이전금은 일반 납입 한도와 구분합니다. 원
                단위 반올림 추정이며 신고용 절사와 차이가 있습니다.
              </p>
              <div className="accountSources">
                <a href="https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lspttninfSeq=114973">
                  ETF 과세
                </a>
                <a href="https://www.law.go.kr/법령/조세특례제한법/제91조의18">
                  ISA 특례
                </a>
                <a href="https://www.law.go.kr/법령/소득세법/제59조의3">
                  연금계좌 공제
                </a>
                <a href="https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1016104259">
                  연금 수령
                </a>
                <a href="https://www.law.go.kr/LSW/lsInfoP.do?lsId=010043">
                  IRP 한도
                </a>
              </div>
            </div>
          </details>
        </div>
      </div>
    </main>
  )
}
