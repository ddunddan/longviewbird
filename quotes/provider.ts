// These identifiers have no relationship to a ticker or the daily demo history.
export const source = 'longviewbird-synthetic-v1'
export const minute = 60_000
export const fixtures = [
  { id: 'SIM-1', session: 'regular', price: 101.25, delay: 0, age: 30_000 },
  {
    id: 'SIM-2',
    session: 'after_hours',
    price: 52.5,
    delay: 15,
    age: 15 * minute,
  },
  { id: 'SIM-3', session: 'closed' },
  { id: 'SIM-4', session: 'regular', price: 93, delay: 0, age: 30 * minute },
  { id: 'SIM-5', session: 'regular' },
  { id: 'SIM-6', session: 'unknown' },
] as const

type Fixture = (typeof fixtures)[number]
type Observation = {
  id: string
  session: Fixture['session']
  observedAt: string | null
  priceUsd: number | null
  delayMinutes: number | null
  status: 'closed' | 'missing' | 'error' | 'ok' | 'delayed' | 'stale'
}

function observe(f: Fixture, now: number) {
  if (f.session === 'unknown') throw new Error('synthetic failure')
  if (!('price' in f)) return null
  return { price: f.price, timestamp: now - f.age, delay: f.delay }
}

export function collect(now: number): Observation[] {
  return fixtures.map((f): Observation => {
    const blank = {
      id: f.id,
      session: f.session,
      priceUsd: null,
      observedAt: null,
      delayMinutes: null,
    }
    try {
      const data = observe(f, now)
      if (!data)
        return {
          ...blank,
          status: f.session === 'closed' ? 'closed' : 'missing',
        }
      return {
        id: f.id,
        session: f.session,
        observedAt: new Date(data.timestamp).toISOString(),
        priceUsd: data.price,
        delayMinutes: data.delay,
        status: data.delay ? 'delayed' : 'ok',
      }
    } catch {
      return { ...blank, session: 'unknown', status: 'error' }
    }
  })
}
