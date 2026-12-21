import { Miniflare } from 'miniflare'
import { readFile } from 'node:fs/promises'
import { transformWithOxc } from 'vite'

export async function runtime(port = 0) {
  const modules = {}
  for (const name of ['worker.ts', 'provider.ts']) {
    const code = await readFile(
      new URL('../quotes/' + name, import.meta.url),
      'utf8',
    )
    modules[name] = {
      type: 'esm',
      contents: (await transformWithOxc(code, name)).code,
    }
  }
  return new Miniflare({
    host: '127.0.0.1',
    port,
    cf: false,
    logRequests: false,
    telemetry: { enabled: false },
    workers: [
      {
        config: {
          name: 'synthetic',
          compatibilityDate: '2026-06-01',
          manifest: { mainModule: 'worker.ts', modules },
          env: {
            MODE: { type: 'text', value: 'synthetic' },
            SNAPSHOT: { type: 'kv', id: 'synthetic' },
            LIMIT: {
              type: 'rate-limit',
              namespace: '1',
              simple: { limit: 30, period: 60 },
            },
          },
        },
        dev: {
          outboundService: {
            type: 'fetcher',
            handler: () => new Response(null, { status: 403 }),
          },
        },
      },
    ],
  })
}

if (import.meta.main) {
  const mf = await runtime(4183)
  const worker = await mf.getWorker()
  let timer
  let stopped = false
  const update = async () => {
    try {
      const event = await worker.scheduled({
        scheduledTime: Date.now(),
        cron: '*/5 * * * *',
      })
      if (event.outcome !== 'ok') throw new Error()
    } catch {
      console.error('Synthetic refresh failed')
    }
    if (!stopped) timer = setTimeout(update, 300000)
  }
  await update()
  console.log(new URL('/api/v1/quotes', await mf.ready).href)
  const stop = async () => {
    stopped = true
    clearTimeout(timer)
    await mf.dispose()
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}
