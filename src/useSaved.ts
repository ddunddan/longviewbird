import { useEffect, useState } from 'react'
import type { Plan } from './demo'
import {
  addKeep,
  maxKeeps,
  readConditions,
  readFile,
  readKeeps,
  renamed,
  replaced,
  report,
  type Keep,
  type Kind,
  type Plans,
} from './keep'

const conditionKey = 'longviewbird:demo:2'
const keepKey = 'longviewbird:plans:1'
function stored(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function parse(text: string | null): unknown {
  try {
    return JSON.parse(text ?? '[]')
  } catch {
    return []
  }
}
function loadConditions() {
  const saved = stored(conditionKey) ?? stored('longview:demo:2')
  return saved === null
    ? readConditions(parse(stored('longview:demo:1')), true)
    : readConditions(parse(saved))
}
const loadKeeps = () => readKeeps(parse(stored(keepKey)))

/** Everything the visitor chose to save, kept in this browser only. */
export function useSaved() {
  const [plans, setPlans] = useState(loadConditions)
  const [keeps, setKeeps] = useState(loadKeeps)
  const [error, fail] = useState('')
  useEffect(() => {
    // Another tab may save or delete while this one is open.
    const refresh = (e: StorageEvent) => {
      if (e.key === null || e.key === conditionKey) setPlans(loadConditions())
      if (e.key === null || e.key === keepKey) setKeeps(loadKeeps())
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])
  function write(change: () => void) {
    try {
      change()
      fail('')
      return true
    } catch {
      fail('브라우저 저장소를 사용할 수 없습니다. 저장 권한을 확인해 주세요.')
      return false
    }
  }
  const save = (next: Plan[]) =>
    write(() => {
      localStorage.setItem(conditionKey, JSON.stringify(next))
      localStorage.removeItem('longview:demo:2')
      setPlans(next)
    })
  // Starts from the stored list, so a change in another tab is not undone.
  const edit = (change: (now: Keep[]) => Keep[]) =>
    write(() => {
      const next = change(loadKeeps())
      localStorage.setItem(keepKey, JSON.stringify(next))
      setKeeps(next)
    })
  return {
    plans,
    keeps,
    error,
    fail,
    save,
    /** Returns the id of the new entry, or null when nothing was saved. */
    add(kind: Kind, plan: Plans[Kind]) {
      if (loadKeeps().length >= maxKeeps) {
        fail(
          `계획은 ${maxKeeps}개까지 저장할 수 있습니다. 저장한 조건에서 하나를 삭제해 주세요.`,
        )
        return null
      }
      let id = ''
      const done = edit((now) => {
        const next = addKeep(now, kind, plan)
        id = next[0].id
        return next
      })
      return done ? id : null
    },
    replace: (id: string, plan: Plans[Kind]) =>
      edit((now) => replaced(now, id, plan)),
    rename: (id: string, name: string) => edit((now) => renamed(now, id, name)),
    remove: (id: string) => edit((now) => now.filter((k) => k.id !== id)),
    restore: (keep: Keep, at: number) =>
      edit((now) =>
        now.some((k) => k.id === keep.id)
          ? now
          : [...now.slice(0, at), keep, ...now.slice(at)],
      ),
    /** Reads a file made by this page and tells what happened to it. */
    take(text: string) {
      const next = readFile(text, plans, loadKeeps())
      if (!next.tally.added) return report(next.tally)
      const done = save(next.plans) && edit(() => next.keeps)
      return done ? report(next.tally) : ''
    },
  }
}
export type SavedStore = ReturnType<typeof useSaved>
