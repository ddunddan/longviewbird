import { useRef, useState } from 'react'
import { Download, Pencil, Undo2, Upload, X } from 'lucide-react'
import { detailOf, fxLabel, yearsOf, type Plan } from './demo'
import { Mascot } from './BirdBrand'
import { describe, fileText, kindName, maxName, today, type Keep } from './keep'
import type { SavedStore } from './useSaved'

export function Saved({
  store,
  choose,
  open,
}: {
  store: SavedStore
  choose: (p: Plan) => void
  open: (k: Keep) => void
}) {
  const { plans, keeps } = store
  const [naming, rename] = useState<string | null>(null)
  const [gone, lose] = useState<{ name: string; back: () => void } | null>(null)
  const [note, say] = useState('')
  const [wrong, warn] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const drop = (name: string, done: boolean, back: () => void) => {
    say('')
    if (done) lose({ name, back })
  }
  async function take(file?: File) {
    if (!file) return
    say('')
    warn('')
    lose(null)
    try {
      if (file.size > 1_000_000) throw Error('파일이 너무 큽니다.')
      say(store.take(await file.text()))
    } catch (e) {
      warn(e instanceof Error ? e.message : '파일을 읽지 못했습니다.')
    }
  }
  const empty = !plans.length && !keeps.length
  return (
    <div className="saved">
      {empty && (
        <div className="emptyIntro">
          <Mascot empty />
          <h3>저장한 조건이 없습니다</h3>
          <p>
            투자 시뮬레이터의 저장이나
            <br />
            은퇴·연금의 계획 저장을 누르면 여기에 모입니다.
          </p>
        </div>
      )}
      {plans.length > 0 && <h3>투자 시뮬레이터</h3>}
      {plans.map((p, i) => (
        <div key={JSON.stringify(p)} className="savedItem">
          <button className="bare" onClick={() => choose(p)}>
            <b>
              {p.holdings.map((h) => h.id + ' ' + h.weight + '%').join(' · ')}
            </b>
            <small>
              {detailOf(p)
                ? '미래 상세'
                : p.future
                  ? '미래 ' + p.rate + '%'
                  : '가상 과거'}{' '}
              · {yearsOf(p)}년 · 초기 {p.initial}만원 · 월 {p.monthly}만원
            </small>
            {p.future && p.detail && (
              <small>
                가격 / 배당 ·{' '}
                {Object.entries(p.detail.rates)
                  .map(
                    ([id, r]) => id + ' ' + r.price + '% / ' + r.dividend + '%',
                  )
                  .join(' · ')}
              </small>
            )}
            <small>
              {p.future && p.detail
                ? fxLabel(p.detail)
                : (p.fixed || p.future ? '고정' : '변동') + ' 환율'}{' '}
              ·{' '}
              {p.tax === 'standard'
                ? '2026년 기본 가정'
                : p.tax === 'checked'
                  ? '세후 조건 직접 확인'
                  : '세후 추정 제외'}
            </small>
          </button>
          <button
            aria-label={i + 1 + '번 조건 삭제'}
            className="bare"
            onClick={() =>
              drop(
                i + 1 + '번 조건',
                store.save(plans.filter((v) => v !== p)),
                () => store.save(plans),
              )
            }
          >
            <X size={18} />
          </button>
        </div>
      ))}
      {keeps.length > 0 && <h3>은퇴·연금과 포트폴리오</h3>}
      {keeps.map((k, i) => (
        <div key={k.id} className="savedItem">
          {naming === k.id ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const name = new FormData(e.currentTarget).get('name')
                store.rename(k.id, String(name))
                rename(null)
              }}
            >
              <input
                autoFocus
                name="name"
                type="text"
                aria-label="계획 이름"
                maxLength={maxName}
                defaultValue={k.name}
                onFocus={(e) => e.target.select()}
              />
              <button type="submit">이름 저장</button>
            </form>
          ) : (
            <>
              <button className="bare" onClick={() => open(k)}>
                <b>{k.name}</b>
                <small>{describe(k)}</small>
                <small>
                  {kindName[k.kind]} · {k.at.replaceAll('-', '.')} 저장
                </small>
              </button>
              <button
                className="bare savedName"
                aria-label={k.name + ' 이름 바꾸기'}
                onClick={() => rename(k.id)}
              >
                <Pencil size={16} />
              </button>
            </>
          )}
          <button
            aria-label={k.name + ' 삭제'}
            className="bare"
            onClick={() =>
              drop(k.name, store.remove(k.id), () => store.restore(k, i))
            }
          >
            <X size={18} />
          </button>
        </div>
      ))}
      <div className="savedNote" role="status">
        {gone && (
          <>
            <span>
              <b>{gone.name}</b> 삭제했습니다.
            </span>
            <button
              key={gone.name}
              autoFocus
              onClick={() => {
                gone.back()
                lose(null)
              }}
            >
              <Undo2 size={15} />
              되돌리기
            </button>
          </>
        )}
        {note}
      </div>
      {(wrong || store.error) && <p role="alert">{wrong || store.error}</p>}
      <h3>다른 기기로 옮기기</h3>
      <p>
        저장한 조건은 서버로 보내지 않고 이 브라우저에만 남습니다. 브라우저
        기록을 지우면 사라지고, Safari는 오래 열지 않은 사이트의 기록을 스스로
        지울 수 있습니다. 파일로 내보내 두면 다른 기기에서도 이어서 볼 수
        있습니다.
      </p>
      <div className="savedFile">
        <button
          disabled={empty}
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob([fileText(plans, keeps)], { type: 'application/json' }),
            )
            const link = document.createElement('a')
            link.href = url
            link.download = `longviewbird-saved-${today()}.json`
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
          }}
        >
          <Download size={16} />
          파일로 내보내기
        </button>
        <button onClick={() => picker.current!.click()}>
          <Upload size={16} />
          파일 가져오기
        </button>
        <input
          ref={picker}
          type="file"
          hidden
          accept="application/json,.json"
          aria-label="저장 파일"
          onChange={(e) => {
            void take(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      <p>
        파일에는 입력한 나이와 금액이 그대로 들어 있으니 공용 기기에 두거나
        남에게 보낼 때 주의하세요. 가져와도 지금 있는 것은 지워지지 않습니다.
      </p>
    </div>
  )
}
