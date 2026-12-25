import { Bookmark, Check } from 'lucide-react'
import { isSame, readPlan, type Kind, type Plans } from './keep'
import type { SavedStore } from './useSaved'

/** Saves the plan on screen and shows whether the saved copy is up to date. */
export function KeepBar({
  kind,
  plan,
  store,
  linked,
  link,
  list,
}: {
  kind: Kind
  plan: Plans[Kind]
  store: SavedStore
  linked?: string
  link: (id: string) => void
  list: () => void
}) {
  const keep = store.keeps.find((k) => k.id === linked)
  const ready = !!readPlan(kind, plan)
  const done = !!keep && isSame(keep, plan)
  const add = () => {
    const id = store.add(kind, plan)
    if (id) link(id)
  }
  return (
    <div className="keepBar">
      <p role="status">
        {keep && <b>{keep.name}</b>}{' '}
        {!ready
          ? '조건을 고치면 저장할 수 있습니다'
          : done
            ? '저장했습니다'
            : keep
              ? '저장한 뒤 바뀐 내용이 있습니다'
              : '저장하지 않은 계획은 새로고침하면 사라집니다'}
      </p>
      {done ? (
        <button onClick={list}>
          <Check size={16} />
          저장한 조건 보기
        </button>
      ) : (
        <>
          {keep && (
            <button
              disabled={!ready}
              onClick={() => store.replace(keep.id, plan)}
            >
              덮어쓰기
            </button>
          )}
          <button disabled={!ready} onClick={add}>
            <Bookmark size={16} />
            {keep ? '새로 저장' : '계획 저장'}
          </button>
        </>
      )}
      {store.error && <p role="alert">{store.error}</p>}
    </div>
  )
}
