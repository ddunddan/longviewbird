import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const collected = Date.parse('2026-12-21T15:00:00Z')
const api = '/api/v1/quotes'
const get = () => new Request('http://localhost' + api)
const secret = randomUUID()
const raw = randomUUID()

test('the optional service boots without an account or any external request', async () => {
  const { runtime } = await import('../scripts/quotes.mjs')
  const mf = await runtime()
  try {
    const origin = await mf.ready
    assert.equal(origin.hostname, '127.0.0.1')
    const read = (path = api, options) => fetch(new URL(path, origin), options)
    const empty = await read()
    assert.equal(empty.status, 503)
    assert.equal((await empty.json()).error, 'not_ready')
    const worker = await mf.getWorker()
    const start = Date.now()
    const result = await worker.scheduled({
      scheduledTime: start - 120000,
      cron: '*/5 * * * *',
    })
    assert.equal(result.outcome, 'ok')
    const response = await read()
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const snapshot = await response.json()
    assert.equal(snapshot.source, 'longviewbird-synthetic-v1')
    assert.equal(snapshot.synthetic, true)
    assert.equal(snapshot.scheduledAt, new Date(start - 120000).toISOString())
    assert.ok(Date.parse(snapshot.collectedAt) >= start)
    assert.equal(snapshot.quotes.length, 6)
    assert.deepEqual((await (await read()).json()).quotes, snapshot.quotes)
    assert.equal((await read(api + '?symbol=VOO')).status, 404)
    assert.equal((await read('/refresh')).status, 404)
    assert.equal((await read('/cdn-cgi/handler/scheduled')).status, 404)
    assert.equal((await read('/download')).status, 404)
    assert.equal((await read(api, { method: 'POST' })).status, 405)
    let limited
    for (let n = 0; n < 62; n++) {
      const res = await read()
      await res.arrayBuffer()
      if (res.status === 429) {
        limited = res
        break
      }
      assert.equal(res.status, 200)
    }
    assert.ok(limited)
    assert.equal(limited.headers.get('retry-after'), '60')
  } finally {
    await mf.dispose()
  }
})

test('observation, collection, session, delay and missing values stay distinct', async () => {
  const { batch, present } = await import('../quotes/worker.ts')
  const snapshot = batch(collected)
  const rows = present(snapshot, collected).quotes
  assert.deepEqual(
    rows.map((r) => [
      r.id,
      r.status,
      r.priceUsd,
      r.session,
      r.delayMinutes,
      r.observedAt,
    ]),
    [
      ['SIM-1', 'ok', 101.25, 'regular', 0, '2026-12-21T14:59:30.000Z'],
      ['SIM-2', 'delayed', 52.5, 'after_hours', 15, '2026-12-21T14:45:00.000Z'],
      ['SIM-3', 'closed', null, 'closed', null, null],
      ['SIM-4', 'stale', null, 'regular', 0, '2026-12-21T14:30:00.000Z'],
      ['SIM-5', 'missing', null, 'regular', null, null],
      ['SIM-6', 'error', null, 'unknown', null, null],
    ],
  )
  assert.equal(snapshot.collectedAt, '2026-12-21T15:00:00.000Z')
  const justBefore = present(snapshot, collected + 569999)
  assert.equal(justBefore.quotes[0].status, 'ok')
  const expired = present(snapshot, collected + 570000)
  assert.equal(expired.quotes[0].status, 'stale')
  assert.equal(expired.quotes[0].priceUsd, null)
  assert.equal(expired.quotes[1].status, 'delayed')
  const stopped = present(snapshot, collected + 600000)
  assert.equal(stopped.expired, true)
  assert.ok(stopped.quotes.every((q) => q.priceUsd === null))
  assert.equal(stopped.quotes[1].status, 'stale')
  assert.equal(stopped.quotes[1].delayMinutes, 15)
  assert.equal(stopped.quotes[2].status, 'stale')
  assert.equal(stopped.quotes[5].status, 'error')
})

test('duplicate or out-of-order ticks never replace newer synthetic data', async () => {
  const { refresh } = await import('../quotes/worker.ts')
  const writes = []
  const kv = {
    get: async () => writes.at(-1) ?? null,
    put: async (_, v) => writes.push(v),
  }
  await refresh(kv, collected, collected)
  await refresh(kv, collected + 200000, collected + 200000)
  await refresh(kv, collected - 300000, collected + 250000)
  await refresh(kv, collected + 300000, collected + 300000)
  assert.deepEqual(
    writes.map((v) => JSON.parse(v).collectedAt),
    ['2026-12-21T15:00:00.000Z', '2026-12-21T15:05:00.000Z'],
  )
})

test('fail closed on unauthorized provider, invalid cache and storage faults', async (t) => {
  const { default: worker, batch } = await import('../quotes/worker.ts')
  const logs = []
  for (const key of ['log', 'warn', 'error', 'info', 'debug'])
    t.mock.method(console, key, (...args) => logs.push(args))
  const stored = []
  const env = {
    MODE: 'synthetic',
    QUOTE_KEY: secret,
    LIMIT: { limit: async () => ({ success: true }) },
    SNAPSHOT: {
      get: async () => stored.at(-1) ?? null,
      put: async (_, v) => stored.push(v),
    },
  }
  const event = { scheduledTime: Date.now() - 1000, cron: '*/5 * * * *' }
  for (const mode of ['external', undefined]) {
    const disabled = { ...env, MODE: mode }
    await worker.scheduled(event, disabled)
    assert.equal((await worker.fetch(get(), disabled)).status, 503)
  }
  assert.equal(stored.length, 0)
  await worker.scheduled(event, env)
  assert.equal(stored.length, 1)
  const good = JSON.parse(stored[0])
  const outputs = [stored[0], await (await worker.fetch(get(), env)).text()]
  for (const bad of [
    'broken',
    { ...good, source: raw },
    { ...good, synthetic: false },
    {
      ...good,
      quotes: [{ ...good.quotes[0], id: 'VOO' }, ...good.quotes.slice(1)],
    },
    {
      ...good,
      quotes: good.quotes.map((r) => ({ ...r, priceUsd: 99999, raw })),
    },
    batch(Date.now() + 3600000),
    { ...good, collectedAt: 'invalid' },
  ]) {
    const response = await worker.fetch(get(), {
      ...env,
      SNAPSHOT: { get: async () => JSON.stringify(bad) },
    })
    assert.equal(response.status, 503)
    outputs.push(await response.text())
  }
  const fail = async () => {
    throw new Error(secret + raw)
  }
  for (const fault of [
    { SNAPSHOT: { get: fail } },
    { LIMIT: { limit: fail } },
  ]) {
    const response = await worker.fetch(get(), { ...env, ...fault })
    assert.equal(response.status, 503)
    outputs.push(await response.text())
  }
  await assert.rejects(
    worker.scheduled(event, {
      ...env,
      SNAPSHOT: { get: async () => null, put: fail },
    }),
    /^Error: refresh_failed$/,
  )
  for (const value of [secret, raw])
    assert.ok(!JSON.stringify([outputs, logs]).includes(value))
})

test('a missed run ages the cache, a later tick restores it without exposing old prices', async () => {
  const {
    default: worker,
    batch,
    refresh,
  } = await import('../quotes/worker.ts')
  const now = Date.now()
  let text = JSON.stringify(batch(now - 700000))
  const store = {
    get: async () => text,
    put: async (_, v) => {
      text = v
    },
  }
  const env = {
    MODE: 'synthetic',
    SNAPSHOT: store,
    LIMIT: { limit: async () => ({ success: true }) },
  }
  const read = async () => (await worker.fetch(get(), env)).json()
  const stopped = await read()
  assert.equal(stopped.expired, true)
  assert.ok(stopped.quotes.every((q) => q.priceUsd === null))
  await refresh(store, now - 1000, now)
  const restarted = await read()
  assert.equal(restarted.expired, false)
  assert.equal(restarted.quotes[0].priceUsd, 101.25)
  assert.equal(restarted.scheduledAt, new Date(now - 1000).toISOString())
  assert.equal(restarted.collectedAt, new Date(now).toISOString())
  text = JSON.stringify(batch(now + 86400000))
  assert.equal((await read()).error, 'unavailable')
  await refresh(store, now, now)
  assert.equal((await read()).quotes[0].priceUsd, 101.25)
})
