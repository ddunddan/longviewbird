import { fmt, problem, type Plan } from './demo.ts'
import { example as fireExample, fireIssue, type Fire } from './fire.ts'
import {
  example as lifeExample,
  lifeIssue,
  type EventKind,
  type Life,
} from './life.ts'
import {
  example as pensionExample,
  pensionIssue,
  type Pension,
} from './pension.ts'
import {
  itemIssue,
  maxItems,
  nameOf,
  studioIssue,
  type Studio,
} from './portfolio.ts'
import {
  example as harvestExample,
  harvestIssue,
  type Harvest,
} from './harvest.ts'
import { example as goalExample, goalIssue, type Goal } from './goal.ts'
import {
  dividendIssue,
  example as dividendExample,
  taxOf,
  type Dividend,
} from './dividend.ts'
import {
  example as splitExample,
  shareIssue,
  splitIssue,
  splitNames,
  type Split,
} from './split.ts'
import { readChecks } from './tax.ts'

export type Plans = {
  fire: Fire
  life: Life
  portfolio: Studio
  pension: Pension
  split: Split
  harvest: Harvest
  goal: Goal
  dividend: Dividend
}
export type Kind = keyof Plans
export type Keep = {
  id: string
  kind: Kind
  name: string
  at: string // YYYY-MM-DD
  plan: Plans[Kind]
}
export const kindName: Record<Kind, string> = {
  fire: '경제적 자유',
  life: '인생 타임라인',
  portfolio: '포트폴리오',
  pension: '연금저축',
  split: '계좌 나눠 담기',
  harvest: '250만원 공제',
  goal: '1억 모으기',
  dividend: '월 배당 목표',
}
export const maxPlans = 20
export const maxKeeps = 30
export const maxName = 30

type Raw = Record<string, unknown>
/** Known fields only, in one order, so equal plans have equal text. */
const pick = <T extends object>(raw: Raw, like: T) =>
  Object.fromEntries(Object.keys(like).map((k) => [k, raw[k]])) as T

const readers: { [K in Kind]: (raw: Raw) => Plans[K] | null } = {
  fire(raw) {
    const p = pick(raw, fireExample)
    return fireIssue(p) ? null : p
  },
  life(raw) {
    const p = pick(raw, lifeExample)
    const kinds: EventKind[] = ['out', 'in', 'monthly', 'pause', 'income']
    if (
      !Array.isArray(p.events) ||
      p.events.some(
        (e) => typeof e.name !== 'string' || !kinds.includes(e.kind),
      )
    )
      return null
    p.events = p.events.map(({ name, age, kind, amount, years }, i) => ({
      id: i + 1,
      name: name.slice(0, 20),
      age,
      kind,
      amount,
      ...(kind === 'income' && { years }),
    }))
    return lifeIssue(p) ? null : p
  },
  portfolio(raw) {
    const s = raw as Studio
    if (
      !s.items.length ||
      s.items.length > maxItems ||
      s.items.some(
        (p) =>
          typeof p.rebalance !== 'boolean' ||
          p.holdings.some((h) => typeof h.id !== 'string'),
      )
    )
      return null
    const items = s.items.map((p) => ({
      holdings: p.holdings.map(({ id, weight }) => ({ id, weight })),
      rebalance: p.rebalance,
    }))
    if (studioIssue(s) || items.some((p) => itemIssue(p, s.rates))) return null
    // Assumptions of tickers no longer held are left behind.
    const rates = Object.fromEntries(
      items.flatMap((p) =>
        p.holdings.map(({ id }) => {
          const { price, dividend, drop } = s.rates[id]
          return [id, { price, dividend, drop }]
        }),
      ),
    )
    const { initial, monthly, years } = s
    return { initial, monthly, years, items, rates }
  },
  pension(raw) {
    const p = pick(raw, pensionExample)
    return ['low', 'high', 'none'].includes(p.credit) &&
      typeof p.reinvest === 'boolean' &&
      !pensionIssue(p)
      ? p
      : null
  },
  split(raw) {
    const s = pick(raw, splitExample)
    if (
      !['low', 'high', 'none'].includes(s.credit) ||
      !['basic', 'preferred'].includes(s.isa) ||
      typeof s.harvest !== 'boolean' ||
      typeof s.reinvest !== 'boolean' ||
      !s.items.length ||
      s.items.length > splitNames.length ||
      splitIssue(s)
    )
      return null
    s.items = s.items.map((p) => pick(p as Raw, splitExample.items[0]))
    return s.items.some(
      (p) =>
        !['keep', 'renew', 'pension'].includes(p.route) || shareIssue(s, p),
    )
      ? null
      : s
  },
  harvest(raw) {
    const p = pick(raw, harvestExample)
    return harvestIssue(p) ? null : p
  },
  goal(raw) {
    const p = pick(raw, goalExample)
    return goalIssue(p) ? null : p
  },
  dividend(raw) {
    const p = pick(raw, dividendExample)
    return Object.hasOwn(taxOf, p.place) && !dividendIssue(p) ? p : null
  },
}

/** A plan that can be calculated, without anything else that came with it. */
export function readPlan<K extends Kind>(kind: K, raw: unknown) {
  try {
    return readers[kind](raw as Raw)
  } catch {
    return null
  }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export const isSame = (keep: Keep, plan: Plans[Kind]) =>
  same(keep.plan, readPlan(keep.kind, plan))

const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
export function today(now = new Date()) {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}
const cleanName = (name: unknown) =>
  typeof name === 'string' ? name.trim().slice(0, maxName) : ''

function readKeep(raw: unknown): Keep | null {
  if (!raw || typeof raw !== 'object') return null
  const { id, kind, name, at, plan } = raw as Raw
  if (typeof kind !== 'string' || !Object.hasOwn(readers, kind)) return null
  const known = kind as Kind
  const clean = readPlan(known, plan)
  return (
    clean && {
      id: typeof id === 'string' && id ? id.slice(0, 40) : newId(),
      kind: known,
      name: cleanName(name) || kindName[known],
      at: typeof at === 'string' && /^\d{4}-\d\d-\d\d$/.test(at) ? at : today(),
      plan: clean,
    }
  )
}
/** A simulator condition. The first version did not store tax answers. */
function readCondition(raw: unknown, first = false): Plan | null {
  try {
    const item = raw as Plan
    const { initial, monthly, years, fixed, future, rate } = item
    const plan: Plan = {
      holdings: item.holdings.map(({ id, weight }) => ({ id, weight })),
      initial,
      monthly,
      years,
      fixed,
      future,
      rate,
      tax: first ? 'standard' : item.tax,
      detail: first ? undefined : item.detail,
      checks:
        !first && item.tax === 'checked' ? readChecks(item.checks) : undefined,
      account: first ? undefined : item.account,
    }
    return problem(plan) ? null : plan
  } catch {
    return null
  }
}

type Tally = { added: number; known: number; broken: number; full: number }
function merge<T>(
  now: T[],
  raw: unknown,
  read: (item: unknown) => T | null,
  equal: (a: T, b: T) => boolean,
  limit: number,
  tally: Tally,
) {
  const list = [...now]
  for (const item of Array.isArray(raw) ? raw : []) {
    const next = read(item)
    if (!next) tally.broken++
    else if (list.some((v) => equal(v, next))) tally.known++
    else if (list.length >= limit) tally.full++
    else {
      list.push(next)
      tally.added++
    }
  }
  return list
}
const tally = (): Tally => ({ added: 0, known: 0, broken: 0, full: 0 })
const mergeConditions = (now: Plan[], raw: unknown, t: Tally, first = false) =>
  merge(now, raw, (v) => readCondition(v, first), same, maxPlans, t)
function mergeKeeps(now: Keep[], raw: unknown, t: Tally) {
  const list = merge(
    now,
    raw,
    readKeep,
    (a, b) => a.kind === b.kind && a.name === b.name && same(a.plan, b.plan),
    maxKeeps,
    t,
  )
  // A plan changed on another device keeps its own copy.
  const ids = new Set<string>()
  return list.map((k) => {
    const next = ids.has(k.id) ? { ...k, id: newId() } : k
    ids.add(next.id)
    return next
  })
}
export const readConditions = (raw: unknown, first = false) =>
  mergeConditions([], raw, tally(), first)
export const readKeeps = (raw: unknown) => mergeKeeps([], raw, tally())

/** Adds a plan at the top under the next free name of its kind. */
export function addKeep(list: Keep[], kind: Kind, plan: Plans[Kind]) {
  let n = 1
  while (list.some((k) => k.name === `${kindName[kind]} ${n}`)) n++
  const keep = readKeep({ kind, plan, name: `${kindName[kind]} ${n}` })
  if (!keep) throw Error('계산할 수 없는 계획은 저장하지 않습니다.')
  return [keep, ...list]
}
export const renamed = (list: Keep[], id: string, name: string) =>
  list.map((k) => (k.id === id ? { ...k, name: cleanName(name) || k.name } : k))
export const replaced = (list: Keep[], id: string, plan: Plans[Kind]) =>
  list.map((k) =>
    k.id === id
      ? { ...k, at: today(), plan: readPlan(k.kind, plan) ?? k.plan }
      : k,
  )

const app = 'longviewbird'
export const fileText = (plans: Plan[], keeps: Keep[]) =>
  JSON.stringify({ app, version: 1, at: today(), plans, keeps }, null, 2)

/** Adds what a file holds to the current lists and never removes anything. */
export function readFile(text: string, plans: Plan[], keeps: Keep[]) {
  let file: Raw
  try {
    file = JSON.parse(text)
  } catch {
    file = {}
  }
  if (file?.app !== app || typeof file.version !== 'number')
    throw Error('Longviewbird에서 내보낸 저장 파일이 아닙니다.')
  if (file.version !== 1)
    throw Error('더 새로운 버전에서 만든 파일이라 읽을 수 없습니다.')
  const t = tally()
  return {
    plans: mergeConditions(plans, file.plans, t),
    keeps: mergeKeeps(keeps, file.keeps, t),
    tally: t,
  }
}
export const report = (t: Tally) =>
  [
    t.added ? `${t.added}개를 가져왔습니다.` : '새로 가져온 것이 없습니다.',
    t.known && `이미 있는 ${t.known}개는 건너뛰었습니다.`,
    t.broken && `읽을 수 없는 ${t.broken}개는 제외했습니다.`,
    t.full && `보관 한도가 차서 ${t.full}개는 넣지 못했습니다.`,
  ]
    .filter(Boolean)
    .join(' ')

const man = (n: number) => fmt(n) + '만원'
/** One line that tells saved plans of the same kind apart. */
export function describe({ kind, plan }: Keep) {
  switch (kind) {
    case 'fire': {
      const p = plan as Fire
      return `${p.age}세 · 매월 ${man(p.monthly)} · 자유로워진 뒤 월 ${man(p.spend)}`
    }
    case 'life': {
      const p = plan as Life
      return `${p.age}세 · ${p.retire}세 은퇴 · 매월 ${man(p.monthly)} · 사건 ${p.events.length}개`
    }
    case 'pension': {
      const p = plan as Pension
      return `${p.age}세 · 매월 ${man(p.monthly)} · ${p.years}년 납입 · ${p.start}세부터 수령`
    }
    case 'split': {
      const s = plan as Split
      const items = s.items.map(
        (p) =>
          `연금 ${p.pension}·ISA ${p.isa}·일반 ${s.monthly - p.pension - p.isa}`,
      )
      return `${s.age}세 · 매월 ${man(s.monthly)} · ${s.years}년 · ${items.join(' / ')}`
    }
    case 'harvest': {
      const p = plan as Harvest
      return `평가액 ${man(p.value)} · 매월 ${man(p.monthly)} · ${p.years}년`
    }
    case 'goal': {
      const p = plan as Goal
      return `목표 ${man(p.goal)} · ${p.age}세 · 매월 ${man(p.monthly)} · 연 ${p.growth}%`
    }
    case 'dividend': {
      const p = plan as Dividend
      return `월 배당 ${man(p.goal)} · 매월 ${man(p.monthly)} · 배당률 ${p.rate}%`
    }
    case 'portfolio': {
      const s = plan as Studio
      const names = s.items.map((p) =>
        p.holdings.map((h) => `${nameOf(h.id)} ${h.weight}%`).join('+'),
      )
      return `${names.join(' / ')} · ${s.years}년`
    }
  }
}
