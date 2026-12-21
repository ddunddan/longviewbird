import { collect, fixtures, minute, source } from './provider.ts'

const key = 'synthetic:latest:v1'
const interval = 5 * minute
const maxAge = 2 * interval
type Store = {
  get(key: string): Promise<string | null>
  put(
    key: string,
    value: string,
    options: { expirationTtl: number },
  ): Promise<unknown>
}
type Env = {
  MODE?: string
  SNAPSHOT: Store
  LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

export function batch(now: number, scheduled = now) {
  return {
    source,
    synthetic: true,
    scheduledAt: new Date(scheduled).toISOString(),
    collectedAt: new Date(now).toISOString(),
    quotes: collect(now),
  }
}
type Snapshot = ReturnType<typeof batch>

// A cache entry can't expand the list of instruments, add arbitrary fields or
// turn a real quote into a synthetic one by setting a flag.
function decode(text: string, now: number): Snapshot | null {
  try {
    const value: Snapshot = JSON.parse(text)
    const time = Date.parse(value.collectedAt)
    const scheduled = Date.parse(value.scheduledAt)
    if (
      !Number.isFinite(scheduled) ||
      scheduled > time ||
      new Date(scheduled).toISOString() !== value.scheduledAt ||
      !Number.isFinite(time) ||
      time > now ||
      new Date(time).toISOString() !== value.collectedAt ||
      value.source !== source ||
      value.synthetic !== true ||
      Object.keys(value).length !== 5 ||
      !Array.isArray(value.quotes) ||
      value.quotes.length !== fixtures.length
    )
      return null
    const valid = value.quotes.every((q, i) => {
      const f = fixtures[i]
      if (
        Object.keys(q).length !== 6 ||
        q.id !== f.id ||
        q.session !== f.session
      )
        return false
      if ('price' in f)
        return (
          q.priceUsd === f.price &&
          q.delayMinutes === f.delay &&
          q.observedAt === new Date(time - f.age).toISOString() &&
          q.status === (f.delay ? 'delayed' : 'ok')
        )
      const status =
        f.session === 'closed'
          ? 'closed'
          : f.session === 'unknown'
            ? 'error'
            : 'missing'
      return (
        q.status === status &&
        q.priceUsd === null &&
        q.observedAt === null &&
        q.delayMinutes === null
      )
    })
    return valid ? value : null
  } catch {
    return null
  }
}

export function present(snapshot: Snapshot, now: number) {
  const expired = now - Date.parse(snapshot.collectedAt) >= maxAge
  const quotes = snapshot.quotes.map((q) => {
    if (q.status === 'error' || q.status === 'missing') return q
    const old =
      q.observedAt !== null &&
      now - Date.parse(q.observedAt) >= maxAge + (q.delayMinutes ?? 0) * minute
    if (expired || old) return { ...q, status: 'stale', priceUsd: null }
    return q
  })
  return { ...snapshot, expired, quotes }
}

export async function refresh(
  store: Store,
  scheduled: number,
  now = Date.now(),
) {
  if (!Number.isSafeInteger(scheduled) || scheduled > now) return
  const text = await store.get(key)
  const previous = text && decode(text, now)
  if (previous && scheduled - Date.parse(previous.scheduledAt) < interval)
    return
  await store.put(key, JSON.stringify(batch(now, scheduled)), {
    expirationTtl: 3600,
  })
}

function reply(
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  })
}

export default {
  async scheduled(event: { scheduledTime: number }, env: Env) {
    if (env.MODE !== 'synthetic') return
    try {
      await refresh(env.SNAPSHOT, event.scheduledTime)
    } catch {
      throw new Error('refresh_failed')
    }
  },
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    if (url.pathname !== '/api/v1/quotes' || url.search)
      return reply({ error: 'not_found' }, 404)
    if (request.method !== 'GET')
      return reply({ error: 'method' }, 405, { Allow: 'GET' })
    if (env.MODE !== 'synthetic') return reply({ error: 'disabled' }, 503)
    try {
      const { success } = await env.LIMIT.limit({ key: 'synthetic-batch' })
      if (!success)
        return reply({ error: 'rate_limit' }, 429, { 'Retry-After': '60' })
      const text = await env.SNAPSHOT.get(key)
      if (text === null) return reply({ error: 'not_ready' }, 503)
      const now = Date.now()
      const snapshot = decode(text, now)
      if (snapshot) return reply(present(snapshot, now))
    } catch {
      // Never include the provider payload, request or exception in a response or log.
    }
    return reply({ error: 'unavailable' }, 503)
  },
}
