// The inputs describe a hypothetical account. An imported ticker, file flag or
// source label cannot establish the legal classification of an investment.
export const policy = {
  version: 'KR-US-2027.1',
  reviewed: '2026-12-25',
  year: 2027,
  exemption: 2500000,
  incomeLimit: 20000000,
  incomeRate: '0.20',
  localRate: '0.02',
  withholdingRate: '0.15',
  // Distributions and gains of a fund listed in Korea, local tax included.
  fundRate: '0.154',
  assumptions: [
    '전 기간에 2027년 일반계좌 가정 적용 · 연도별 세법 재현 제외',
    '한국에 5년 이상 계속 거주하는 미국 비시민권자·비거주자, 국내 증권사와 조약 적용',
    '다른 합산 금융소득·과세대상 주식거래·특례 없음',
    '적격 미국 보통주·회사형 ETF와 일반 현금배당을 가정한 가상 종목',
    '거래일에 결제하고 지급일에 배당 귀속 · 각 날짜의 모의 환율 사용',
    '수수료 0원 · 전량 매도 · 신고용 끝수 처리 전',
  ],
} as const

export const questions = {
  residence: [
    '양도일까지 한국에 5년 이상 계속 거주하고 미국 시민권자·세법상 미국 거주자가 아닌가요?',
    '거주 요건',
  ],
  broker: [
    '국내 증권사 일반계좌로 국내 원천징수와 한미 조세조약이 적용되나요?',
    '계좌·조약 요건',
  ],
  ordinary: [
    '미국 보통주·회사형 ETF의 일반 매매와 일반 현금배당만 가정하나요?',
    '상품·분배 유형',
  ],
  income: [
    '시작·종료 연도 전체를 포함해 다른 합산 대상 이자와 배당이 없나요?',
    '다른 금융소득',
  ],
  trades: [
    '다른 과세대상 주식 매매, 증여·상속, 특례나 감면이 없나요?',
    '다른 거래·특례',
  ],
} as const
export type Question = keyof typeof questions
export const keys = Object.keys(questions) as Question[]
export type Checks = Partial<Record<Question, 'yes' | 'no' | 'unknown'>>
export type TaxChoice = {
  tax: 'standard' | 'checked' | 'excluded'
  checks?: Checks
}
type Issue =
  | Question
  | 'unverified'
  | 'excluded'
  | 'pending'
  | 'assumed'
  | 'incomeLimit'
  | 'unchecked'
type Source = 'monthly' | 'example' | 'file'

export function readChecks(input?: Checks): Checks {
  return Object.fromEntries(
    keys.map((k) => {
      const answer = input?.[k]
      return [k, answer === 'yes' || answer === 'no' ? answer : 'unknown']
    }),
  )
}

export function assess(
  choice: Partial<TaxChoice>,
  source: Source,
  assumed = 0,
) {
  function issue(): Issue | null {
    if (source === 'file') return 'unverified'
    if (choice.tax === 'excluded') return 'excluded'
    if (assumed) return 'assumed'
    if (choice.tax === 'standard' && source === 'monthly') return null
    if (choice.tax !== 'checked') return 'unchecked'
    return keys.find((k) => choice.checks?.[k] !== 'yes') ?? null
  }
  const reason = issue()
  return {
    source,
    issue: reason,
    mode: choice.tax ?? 'excluded',
    tax: reason === null ? ('standard' as const) : ('excluded' as const),
    checks: choice.tax === 'checked' ? readChecks(choice.checks) : undefined,
  }
}

export function settlement(
  scope: ReturnType<typeof assess>,
  end: { limitYear: string | null; unpaid: boolean },
) {
  const issue: Issue | null =
    scope.issue ??
    (end.limitYear ? 'incomeLimit' : end.unpaid ? 'pending' : null)
  function explain() {
    switch (issue) {
      case null:
        return ''
      case 'excluded':
        return '세후 추정을 끈 조건입니다.'
      case 'unverified':
        return '실제 종목의 세금 분류를 확인할 수 없습니다.'
      case 'unchecked':
        return '일별 예시의 세후 가정을 확인하지 않았습니다.'
      case 'assumed':
        return '배당 지급일을 확인할 수 없습니다.'
      case 'pending':
        return '아직 받지 않은 배당이 있습니다.'
      case 'incomeLimit':
        return (
          end.limitYear +
          '년 세전 배당이 2천만원을 넘어 종합과세 정보가 필요합니다.'
        )
      default:
        return (
          questions[issue][1] +
          (scope.checks?.[issue] === 'no'
            ? ' 조건이 기본 가정과 다릅니다.'
            : ' 확인이 필요합니다.')
        )
    }
  }
  return {
    source: scope.source,
    mode: scope.mode,
    issue,
    reason: explain(),
    limitYear: end.limitYear,
    checks: scope.checks,
  }
}
