import { keys, questions, readChecks, policy, type TaxChoice } from './tax'

export function TaxFields({
  choice,
  change,
  daily = false,
  account = '일반계좌',
  checkable = true,
}: {
  choice: Partial<TaxChoice>
  change: (next: TaxChoice) => void
  daily?: boolean
  account?: string
  /** The questions fit funds listed in the US only. */
  checkable?: boolean
}) {
  const checks = readChecks(choice.checks)
  return (
    <>
      <label>
        세후 수령액 추정
        <select
          value={choice.tax ?? 'excluded'}
          onChange={(e) => {
            const tax = e.target.value as TaxChoice['tax']
            change({ tax, checks: tax === 'checked' ? checks : undefined })
          }}
        >
          {!daily && (
            <option value="standard">
              {policy.year}년 {account} 기본 가정
            </option>
          )}
          {checkable && (
            <option value="checked">가상 일반계좌 · 조건 직접 확인</option>
          )}
          <option value="excluded">세후 추정 제외</option>
        </select>
      </label>
      {choice.tax === 'checked' && (
        <fieldset className="taxChecks">
          <legend>가상 계좌의 조건</legend>
          <p>
            모든 연도에 아래 조건이 맞을 때만 계산합니다. 모르는 항목이 있어도
            평가액은 볼 수 있어요.
          </p>
          {keys.map((k) => (
            <label key={k}>
              {questions[k][0]}
              <select
                value={checks[k]}
                onChange={(e) =>
                  change({
                    tax: 'checked',
                    checks: { ...checks, [k]: e.target.value },
                  })
                }
              >
                <option value="unknown">모름</option>
                <option value="yes">예</option>
                <option value="no">아니요</option>
              </select>
            </label>
          ))}
          <p>
            거래일 결제·지급일 귀속과 모의 환율을 가정합니다. 실제 세금 신고에
            사용할 수 없습니다. {policy.version} · {policy.reviewed} 확인
          </p>
          <p>
            {daily ? '정산 JSON' : '저장 조건과 원장 JSON'}에는 선택한 답변도
            포함됩니다.
          </p>
        </fieldset>
      )}
    </>
  )
}
