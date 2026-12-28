const groups = [
  [
    '목표',
    [
      ['#fire', '경제적 자유'],
      ['#life', '인생 타임라인'],
      ['#goal', '1억 모으기'],
      ['#dividend', '월 배당 목표'],
    ],
  ],
  [
    '계좌·세금',
    [
      ['#split', '계좌 나눠 담기'],
      ['#pension', '연금저축 적립'],
      ['#accounts', '일시납 계좌 비교'],
      ['#harvest', '250만원 공제'],
    ],
  ],
] as const
export const tabNames: Record<string, string> = Object.fromEntries([
  ...groups[0][1],
  ...groups[1][1],
])
export type Tab = (typeof groups)[number][1][number][0]

/** Switch between the goals and the account and tax calculations. */
export function AccountTabs({
  current,
  go,
}: {
  current: Tab
  go: (hash: string) => void
}) {
  return (
    <div className="accountTabs">
      {groups.map(([group, tabs]) => (
        <div key={group} role="group" aria-label={`${group} 계산`}>
          <span aria-hidden="true">{group}</span>
          <div className="seg">
            {tabs.map(([hash, name]) => (
              <button
                key={hash}
                aria-pressed={hash === current}
                onClick={() => go(hash)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
