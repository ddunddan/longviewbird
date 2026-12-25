import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export type Overlay =
  | '일별 투자 조건'
  | '자료와 계산 기준'
  | '일별 거래 원장'
  | '투자 조건'
  | '공개 베타 안내'
  | '저장한 조건'
  | '가상 데이터 안내'
  | '계산 기준'
  | '월별 내역'
  | '거래 원장'
  | '테마 선정 기준'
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
    const opener = document.activeElement
    el.showModal()
    return () => {
      el.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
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
