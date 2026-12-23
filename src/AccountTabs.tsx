/** Switch between the one-off comparison and the monthly pension plan. */
export function AccountTabs({
  pension,
  go,
}: {
  pension: boolean
  go: (hash: string) => void
}) {
  return (
    <div className="seg accountTabs" role="group" aria-label="계좌 계산 종류">
      <button aria-pressed={pension} onClick={() => go('#pension')}>
        연금저축 적립
      </button>
      <button aria-pressed={!pension} onClick={() => go('#accounts')}>
        일시납 계좌 비교
      </button>
    </div>
  )
}
