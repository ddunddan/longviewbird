import { lastAge, type Fire } from './fire.ts'
import { monthlyFactor, wallet } from './wallet.ts'

export type EventKind = 'out' | 'in' | 'monthly' | 'pause' | 'income'
export type LifeEvent = {
  id: number
  name: string
  age: number
  kind: EventKind
  amount: number // 만원, or years for a pause
  years?: number // how long a monthly income lasts
}
/** The saving and spending plan of the freedom date, with a chosen last day. */
export type Life = Omit<Fire, 'rate'> & {
  retire: number
  events: LifeEvent[]
}
export const maxEvents = 12
export const presets: Omit<LifeEvent, 'id' | 'age'>[] = [
  { name: '결혼', kind: 'out', amount: 3000 },
  { name: '집 마련', kind: 'out', amount: 10000 },
  { name: '자동차', kind: 'out', amount: 3000 },
  { name: '자녀 대학', kind: 'out', amount: 4000 },
  { name: '육아휴직', kind: 'pause', amount: 1 },
  { name: '월 투자 바꾸기', kind: 'monthly', amount: 200 },
  { name: '퇴직금', kind: 'in', amount: 10000 },
  { name: '상속·증여', kind: 'in', amount: 5000 },
  { name: '매달 받는 돈', kind: 'income', amount: 100, years: 20 },
]
export const example: Life = {
  age: 30,
  initial: 3000,
  monthly: 100,
  raise: 3,
  growth: 5,
  retire: 60,
  spend: 350,
  income: 100,
  incomeAge: 65,
  after: 4,
  events: [
    { id: 1, name: '결혼', age: 33, kind: 'out', amount: 3000 },
    { id: 2, name: '육아휴직', age: 35, kind: 'pause', amount: 1 },
    { id: 3, name: '집 마련', age: 40, kind: 'out', amount: 10000 },
    { id: 4, name: '자녀 대학', age: 54, kind: 'out', amount: 4000 },
    { id: 5, name: '퇴직금', age: 60, kind: 'in', amount: 10000 },
  ],
}

export function lifeIssue(p: Life) {
  const whole = (n: number, lo: number, hi: number) =>
    Number.isInteger(n) && n >= lo && n <= hi
  const rate = (n: number, lo: number, hi: number) =>
    Number.isFinite(n) && n >= lo && n <= hi
  if (!whole(p.age, 0, 80)) return '지금 나이는 0~80세의 정수로 입력하세요.'
  if (!whole(p.initial, 0, 1_000_000) || !whole(p.monthly, 0, 10_000))
    return '모아 둔 투자금은 0~1,000,000만원, 매월 투자금은 0~10,000만원의 정수로 입력하세요.'
  if (!rate(p.raise, 0, 20)) return '매년 늘리는 비율은 0~20%로 입력하세요.'
  if (!rate(p.growth, -20, 20) || !rate(p.after, -20, 20))
    return '연 수익률은 −20~20% 사이로 입력하세요.'
  if (!whole(p.retire, p.age, lastAge - 1))
    return `은퇴 나이는 지금 나이부터 ${lastAge - 1}세 사이의 정수로 입력하세요.`
  if (!whole(p.spend, 1, 10_000))
    return '은퇴 뒤 매달 쓸 돈은 1~10,000만원의 정수로 입력하세요.'
  if (!whole(p.income, 0, 10_000) || !whole(p.incomeAge, 0, lastAge))
    return '연금 등 월 수입은 0~10,000만원, 받기 시작하는 나이는 0~100세의 정수로 입력하세요.'
  if (p.events.length > maxEvents)
    return `인생 사건은 ${maxEvents}개까지 넣을 수 있습니다.`
  for (const e of p.events) {
    const name = e.name.trim() || '이름 없는 사건'
    if (!whole(e.age, p.age, lastAge - 1))
      return `${name}: 나이는 지금부터 ${lastAge - 1}세 사이의 정수로 입력하세요.`
    if (e.kind === 'pause' && !whole(e.amount, 1, 40))
      return `${name}: 쉬는 기간은 1~40년의 정수로 입력하세요.`
    if (e.kind === 'monthly' && !whole(e.amount, 0, 10_000))
      return `${name}: 월 투자금은 0~10,000만원의 정수로 입력하세요.`
    if (
      e.kind === 'income' &&
      (!whole(e.amount, 1, 10_000) || !whole(e.years!, 1, 100))
    )
      return `${name}: 매달 받는 돈은 1~10,000만원, 받는 기간은 1~100년의 정수로 입력하세요.`
    if ((e.kind === 'out' || e.kind === 'in') && !whole(e.amount, 1, 1_000_000))
      return `${name}: 금액은 1~1,000,000만원의 정수로 입력하세요.`
  }
  return ''
}

/** 만원 that comes in during a month and lowers what is sold after retiring. */
export function incomeAt(p: Life, month: number) {
  const at = (age: number) => 12 * (age - p.age)
  return p.events.reduce(
    (n, e) =>
      e.kind === 'income' &&
      month >= at(e.age) &&
      month < at(e.age + (e.years ?? 0))
        ? n + e.amount
        : n,
    month >= at(p.incomeAge) ? p.income : 0,
  )
}

export type Shortage = { id: number | null; month: number; amount: number }

/** Month by month until 100. Index 0 is today, after anything due that day. */
export function runLife(p: Life) {
  const issue = lifeIssue(p)
  if (issue) throw Error(issue)
  const end = 12 * (lastAge - p.age)
  const at = (age: number) => 12 * (age - p.age)
  const stop = at(p.retire)
  const saving = monthlyFactor(p.growth)
  const spending = monthlyFactor(p.after)
  // Money that comes in on a day can pay for what goes out on the same day.
  const order = { in: 0, monthly: 1, pause: 1, income: 1, out: 2 }
  const events = [...p.events].sort(
    (a, b) => a.age - b.age || order[a.kind] - order[b.kind],
  )
  const account = wallet(10_000 * p.initial)
  const path: number[] = []
  const shortages: Shortage[] = []
  let paid = account.value
  let monthly = p.monthly
  let since = 0 // the raise counts from the last change of the amount
  let resume = 0
  let emptyAt: number | null = null
  let missing = 0
  const lack = (month: number, amount: number) => {
    if (amount <= 0.5) return
    emptyAt ??= month
    missing += amount
  }
  for (let month = 0; ; month++) {
    for (const e of events) {
      if (at(e.age) !== month) continue
      if (e.kind === 'in') {
        account.add(10_000 * e.amount)
        paid += 10_000 * e.amount
      } else if (e.kind === 'out') {
        const amount = account.take(10_000 * e.amount)
        if (amount > 0.5) shortages.push({ id: e.id, month, amount })
      } else if (e.kind === 'pause')
        resume = Math.max(resume, month + 12 * e.amount)
      else if (e.kind === 'monthly') {
        monthly = e.amount
        since = month
      }
    }
    path.push(account.value)
    if (month === end) break
    const retired = month >= stop
    if (retired) {
      const income = incomeAt(p, month)
      lack(month, account.take(10_000 * Math.max(0, p.spend - income)))
      account.grow(spending)
    } else {
      account.grow(saving)
      if (month >= resume) {
        const deposit =
          10_000 *
          monthly *
          (1 + p.raise / 100) ** Math.floor((month - since) / 12)
        account.add(deposit)
        paid += deposit
      }
    }
    if (month % 12 === 11) {
      const amount = account.settle()
      if (retired) lack(month + 1, amount)
      else if (amount > 0.5)
        shortages.push({ id: null, month: month + 1, amount })
    }
  }
  return {
    path,
    paid,
    retireAt: stop,
    atRetire: path[stop],
    left: path[end],
    shortages,
    emptyAt: emptyAt as number | null,
    missing,
  }
}
export type LifeResult = ReturnType<typeof runLife>

/** Everything after the last working day is paid for. */
export const lasts = (r: LifeResult) =>
  r.emptyAt === null && r.shortages.every((s) => s.month < r.retireAt)

/** What each event changes, found by running the plan without it. */
export function effects(p: Life, r: LifeResult) {
  return new Map(
    p.events.map((e) => {
      const without = runLife({
        ...p,
        events: p.events.filter((o) => o !== e),
      })
      // Income only counts after retiring, so it never changes that day.
      const early = e.kind !== 'income' && e.age <= p.retire
      return [
        e.id,
        {
          early,
          emptyWithout: without.emptyAt,
          change: early ? r.atRetire - without.atRetire : r.left - without.left,
        },
      ]
    }),
  )
}

/** Youngest last working day whose money lasts until 100. */
export function earliestRetire(p: Life) {
  for (let retire = p.age; retire < lastAge; retire++)
    if (lasts(runLife({ ...p, retire }))) return retire
  return null
}

/** Largest whole 만원 a month that lasts until 100. */
export function mostSpend(p: Life) {
  const works = (spend: number) => lasts(runLife({ ...p, spend }))
  if (!works(1)) return null
  let low = 1
  let high = 10_000
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (works(middle)) low = middle
    else high = middle - 1
  }
  return low
}

/** Same plan with both growth assumptions moved together. */
export function lifeCases(p: Life, spread = 2) {
  return [
    ['비관', -spread],
    ['보통', 0],
    ['낙관', spread],
  ].map(([name, step]) => {
    const move = (n: number) =>
      Math.max(-20, Math.min(20, Number((n + Number(step)).toFixed(4))))
    const plan = { ...p, growth: move(p.growth), after: move(p.after) }
    return { name: String(name), plan, result: runLife(plan) }
  })
}
