import { ChevronDown } from 'lucide-react'

/** Published figures to compare a typed growth rate with. Not a forecast. */
export function RateGuide({
  dividends,
  pension = false,
}: {
  dividends: boolean
  pension?: boolean
}) {
  return (
    <details className="rateGuide">
      <summary>
        얼마를 넣어야 할까요? 운용사 전망 참고
        <ChevronDown size={16} />
      </summary>
      <p>
        운용사들은 최근 수익률을 그대로 늘리지 않고, 지금 주가 수준과 이익
        성장을 따져 장기 전망을 냅니다. 과거 평균보다 낮게 보는 편입니다.
      </p>
      <dl>
        <div>
          <dt>
            <a
              href="https://am.jpmorgan.com/us/institutional/library/ltcma"
              target="_blank"
              rel="noreferrer"
            >
              J.P. Morgan
            </a>{' '}
            미국 대형주 · 10~15년 · 2026년 9월 기준
          </dt>
          <dd>연 7.5%</dd>
        </div>
        <div>
          <dt>
            <a
              href="https://corporate.vanguard.com/content/corporatesite/us/en/corp/vemo/vemo-return-forecasts.html"
              target="_blank"
              rel="noreferrer"
            >
              Vanguard
            </a>{' '}
            미국 주식 · 10년 · 2025년 12월 기준
          </dt>
          <dd>연 3.9~5.9%</dd>
        </div>
      </dl>
      <p>
        {pension ? (
          '이런 전망은 보통 배당을 포함하고 비용은 빼지 않은 달러 기준 수치입니다. 여기에도 배당을 포함해 넣되, ETF 보수만큼은 낮춰 잡으세요.'
        ) : (
          <>
            이런 전망은 보통 배당을 포함한 수치입니다. 여기에는 <b>배당을 뺀</b>{' '}
            가격수익률을 넣으세요.{' '}
            {dividends
              ? '전망이 연 7%이고 배당률을 1.5%로 넣는다면 가격수익률은 약 5.5%입니다.'
              : '간편 가정은 예시 배당률을 따로 더해 재투자합니다. 전망이 연 7%이고 예시 배당률이 1.5%라면 약 5.5%를 넣어야 같은 기준입니다.'}
          </>
        )}
      </p>
      <p>
        한 가지 값만 믿지 말고 결과 화면의 비관·보통·낙관 결과를 함께 보세요.
        참고 자료일 뿐 수익을 예측하거나 보장하지 않습니다.
      </p>
    </details>
  )
}
