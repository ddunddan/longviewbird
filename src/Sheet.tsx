import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
/** Sheets that open from every screen, so only the app itself draws them. */
const common = [
  '저장한 조건',
  '공개 베타 안내',
  '무엇이 궁금하세요?',
  '의견 보내기',
] as const
type Common = (typeof common)[number]
export const isCommon = (title: Overlay) =>
  (common as readonly string[]).includes(title)
export type Overlay =
  | '일별 투자 조건'
  | '자료와 계산 기준'
  | '일별 거래 원장'
  | '투자 조건'
  | Common
  | '결과 공유'
  | '가상 데이터 안내'
  | '계산 기준'
  | '월별 내역'
  | '거래 원장'
  | '테마 선정 기준'
/** Safari does not focus a button that is clicked or tapped. */
let pressed: Element | null = null
document.addEventListener(
  'click',
  (e) => {
    pressed = (e.target as Element).closest('button, a')
  },
  true,
)

export function Sheet({
  title,
  children,
  dismiss,
}: {
  title: Overlay
  children: ReactNode
  dismiss: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const active = document.activeElement
    const opener = active === document.body && pressed ? pressed : active
    el.showModal()
    // Opened by the page itself: no button should look already chosen.
    if (opener === document.body) el.focus()
    return () => {
      el.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={title.endsWith('투자 조건') ? 'drawer' : ''}
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        // A closed file picker also sends a cancel event through here.
        if (e.target === e.currentTarget) dismiss()
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss()
      }}
    >
      <div className="inside">
        <div className="sheetTitle">
          <h2 id="sheet-title">{title}</h2>
          <button className="bare icon" aria-label="닫기" onClick={dismiss}>
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
