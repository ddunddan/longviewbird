import { useMemo, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cell, money } from './compare'
import { Field } from './Field'
import {
  harvestIssue,
  harvestPolicy,
  runHarvest,
  type Harvest,
  type HarvestResult,
} from './harvest'
import { PlanPage } from './PlanPage'
import { RateGuide } from './RateGuide'
import { policy } from './tax'

export function HarvestView({
  bar,
  p,
  set,
  reset,
  go,
}: {
  bar: ReactNode
  p: Harvest
  set: (p: Harvest) => void
  reset: () => void
  go: (hash: string) => void
}) {
  const issue = harvestIssue(p)
  const r = useMemo(() => (harvestIssue(p) ? null : runHarvest(p)), [p])
  const field = (key: keyof Harvest, name: string, unit: string) => (
    <Field
      name={name}
      unit={unit}
      value={p[key]}
      update={(n) => set({ ...p, [key]: n })}
    />
  )
  return (
    <PlanPage
      current="#harvest"
      go={go}
      title="250만원 공제 쓰기"
      lead="해외주식을 해마다 이익 250만원어치씩 팔고 바로 다시 사면, 마지막에 한 번 팔 때보다 세금이 얼마나 달라지는지 계산합니다."
      bar={bar}
      reset={reset}
      issue={issue}
      basis={<Basis />}
      fields={
        <>
          <h2>지금 가진 해외주식</h2>
          <div className="accountPair">
            {field('value', '지금 평가액', '만원')}
            {field('cost', '산 금액', '만원')}
          </div>
          <p>원화로 바꾼 금액입니다. 아직 없으면 둘 다 0으로 두세요.</p>
          <h2>앞으로</h2>
          <div className="accountPair">
            {field('monthly', '매월 투자', '만원')}
            {field('years', '투자 기간', '년')}
          </div>
          <div className="accountPair">
            {field('growth', '연 수익률', '%')}
            {field('fee', '다시 사는 비용', '%')}
          </div>
          <p>
            비용은 팔고 다시 살 때 드는 수수료와 가격 차이를 합친 비율입니다.
            0.2%는 예시이니 내 증권사 수수료에 맞춰 바꾸세요.
          </p>
          <RateGuide dividends={false} />
        </>
      }
    >
      {r && <Result p={p} r={r} />}
    </PlanPage>
  )
}

function Result({ p, r }: { p: Harvest; r: HarvestResult }) {
  const { once, each, now } = r
  const more = Math.round(r.more)
  const row = (label: string, a: number, b: number) => (
    <tr>
      <th scope="row">{label}</th>
      <td>{cell(a)}</td>
      <td>{cell(b)}</td>
    </tr>
  )
  return (
    <>
      <section className="accountPanel surface pensionTop">
        <h2>{p.years}년 뒤 해마다 공제를 쓴 쪽이</h2>
        <strong className="pensionMonthly">
          {more ? money(Math.abs(more)) : '같습니다'}
          {more !== 0 && (
            <small> {more > 0 ? '더 남습니다' : '덜 남습니다'}</small>
          )}
        </strong>
        <p>
          {!r.used
            ? p.years === 1
              ? '1년이면 어차피 마지막에 모두 팔기 때문에 차이가 없습니다. 기간을 늘려 보세요.'
              : '이익이 나지 않아 미리 쓸 공제가 없습니다.'
            : more > 0
              ? `${r.used}번 팔고 다시 사서 아낀 세금에서 비용을 뺀 금액입니다.`
              : more < 0
                ? '아끼는 세금보다 팔고 다시 사는 비용이 더 큽니다.'
                : '어느 쪽이든 낼 세금이 없습니다.'}
        </p>
        <dl className="pensionFlow">
          <div>
            <dt>마지막에 한 번 팔면</dt>
            <dd>{money(once.tax)}</dd>
            <small>내는 세금</small>
          </div>
          <div>
            <dt>해마다 공제를 쓰면</dt>
            <dd>{money(each.tax)}</dd>
            <small>내는 세금</small>
          </div>
          <div>
            <dt>팔고 다시 사는 비용</dt>
            <dd>{money(each.fees)}</dd>
            <small>
              {r.used}번 합계 · {p.fee}% 가정
            </small>
          </div>
        </dl>
      </section>
      {p.value > 0 && (
        <section className="accountPanel surface">
          <h2>올해 공제를 쓰려면</h2>
          {now.gain > 0 ? (
            <>
              <p className="pensionGap">
                지금 <b>{money(now.sold)}어치</b>를 팔면 이익 {money(now.gain)}
                이 확정됩니다.
              </p>
              <p>
                {now.gain < policy.exemption
                  ? '가진 주식을 모두 팔아도 이익이 250만원보다 적어, 이 이익에는 세금이 없습니다.'
                  : '이 이익까지는 세금이 없습니다.'}{' '}
                올해 다른 해외주식을 이미 팔았다면 그 이익만큼 덜, 손해만큼 더
                팔아야 합니다. 국내주식은 대주주 거래처럼 세금을 내는 경우만
                함께 계산합니다.
              </p>
            </>
          ) : (
            <p>지금은 산 금액보다 오른 것이 없어 미리 쓸 공제가 없습니다.</p>
          )}
        </section>
      )}
      <section className="accountPanel surface">
        <h2>두 방법 비교</h2>
        <div className="table folioTable">
          <table>
            <thead>
              <tr>
                <td />
                <th scope="col">한 번에 팔기</th>
                <th scope="col">해마다 쓰기</th>
              </tr>
            </thead>
            <tbody>
              {row('팔기 전 평가액', once.value, each.value)}
              {row('세금을 매기는 원금', once.cost, each.cost)}
              {row(
                '마지막 해 이익',
                Math.max(0, once.gain),
                Math.max(0, each.gain),
              )}
              {row('마지막 해 세금', once.tax, each.tax)}
              {row('받는 돈', once.net, each.net)}
            </tbody>
          </table>
        </div>
        <p>
          단위는 원입니다. 다시 산 금액이 새 원금이 되므로 나중에 세금을 매길
          이익이 줄어듭니다. 줄일 수 있는 세금은 한 해에 최대 55만원입니다.
        </p>
        {each.rows.length > 0 && (
          <details className="pensionYears">
            <summary>
              해마다 팔고 다시 산 금액
              <ChevronDown size={16} />
            </summary>
            <div
              className="table"
              tabIndex={0}
              role="region"
              aria-label="해마다 팔고 다시 산 금액"
            >
              <table>
                <thead>
                  <tr>
                    <th>해</th>
                    <th>확정한 이익</th>
                    <th>판 금액</th>
                    <th>비용</th>
                  </tr>
                </thead>
                <tbody>
                  {each.rows.map((y) => (
                    <tr key={y.year}>
                      <td>{y.year}년째</td>
                      <td>{cell(y.gain)}</td>
                      <td>{cell(y.sold)}</td>
                      <td>{cell(y.fee)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </section>
      <section className="accountPanel surface">
        <h2>팔기 전에 알아둘 점</h2>
        <dl className="conversionList splitWhen">
          <div>
            <dt>
              결제일이 그해 안에 들어와야 합니다
              <small>
                주문한 날이 아니라 대금이 결제된 날로 연도를 정합니다. 12월
                말에는 증권사가 알리는 마지막 매도일을 확인하세요.
              </small>
            </dt>
          </div>
          <div>
            <dt>
              세금이 없어도 신고 대상입니다
              <small>
                한 해 이익이 있으면 250만원 이하여도 이듬해 5월에 양도소득세
                신고를 하도록 정해져 있습니다.
              </small>
            </dt>
          </div>
          <div>
            <dt>
              가족의 연말정산에 들어 있다면 300만원을 보세요
              <small>
                2027년부터 다른 소득을 합쳐 한 해 소득금액이 300만원을 넘으면
                부양가족 기본공제를 받을 수 없습니다. 250만원 공제를 빼기 전
                이익으로 셉니다.
              </small>
            </dt>
          </div>
        </dl>
      </section>
    </>
  )
}

function Basis() {
  return (
    <>
      <p>
        {harvestPolicy} · 2026-12-26 확인. {policy.year}년 세법이 끝까지
        그대로라고 가정합니다. 파는 때를 권하는 화면이 아닙니다.
      </p>
      <h3>세금</h3>
      <p>
        국내 증권사 일반계좌의 미국 상장 회사형 ETF와 주식입니다. 한 해 이익에서
        250만원을 뺀 나머지에 22%를 냅니다. 다른 주식 거래의 이익이나 손실은
        없다고 봅니다. 같은 종목을 여러 번 샀다면 평균 가격으로 원금을
        계산합니다. 먼저 산 주식부터 파는 방식을 쓰는 증권사라면 팔 금액이
        달라질 수 있습니다.
      </p>
      <h3>해마다 팔고 다시 사기</h3>
      <p>
        12개월마다 이익이 250만원이 되는 만큼만 팔고 같은 가격에 바로 다시
        삽니다. 이익이 그보다 적으면 전부 팔고 다시 삽니다. 비용은 다시 사는
        금액에서 빼고, 세금 계산에서는 빼지 않아 결과가 조금 불리하게 나옵니다.
        마지막 해에는 두 방법 모두 전부 팔며, 그때 수수료는 똑같아 넣지
        않았습니다.
      </p>
      <h3>계산하지 않는 것</h3>
      <p>
        배당, 환율 변화, 팔고 다시 사는 사이의 가격 변화는 반영하지 않습니다.
        세금은 원화로 계산하므로 실제로는 환율에 따라 이익이 달라집니다.
      </p>
      <div className="accountSources">
        <a href="https://www.law.go.kr/법령/소득세법/제103조">
          양도소득 기본공제
        </a>
        <a href="https://www.law.go.kr/법령/소득세법/제110조">확정신고</a>
        <a href="https://www.law.go.kr/법령/소득세법/제50조">
          부양가족 기본공제
        </a>
        <a href="https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=13452&nttSn=1350977">
          해외주식 세금
        </a>
      </div>
    </>
  )
}
