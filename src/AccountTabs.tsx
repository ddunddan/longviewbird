const tabs = [
  ['#fire', '경제적 자유'],
  ['#life', '인생 타임라인'],
  ['#pension', '연금저축 적립'],
  ['#accounts', '일시납 계좌 비교'],
] as const

/** Switch between the freedom date, the life timeline, the pension plan and the one-off comparison. */
export function AccountTabs({
  current,
  go,
}: {
  current: (typeof tabs)[number][0]
  go: (hash: string) => void
}) {
  return (
    <div
      className="seg accountTabs"
      role="group"
      aria-label="은퇴·연금 계산 종류"
    >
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
  )
}
