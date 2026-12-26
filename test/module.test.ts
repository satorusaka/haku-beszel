// Runs the module in Haku's own sandbox against a made-up Beszel hub.
import assert from 'node:assert/strict'
import test from 'node:test'
import { ModuleError, startModule } from 'haku-sdk/testing'
import type { ModuleRequest } from 'haku-sdk/testing'

const now = '2026-12-24T04:00:00.000Z'
const ago = (minutes: number) => new Date(Date.parse(now) - minutes * 60_000).toISOString()
const beszel = (time: string) => time.replace('T', ' ')

const system = (id: string, name: string, status: string, info: object | null, updated = beszel(ago(1))) => ({ id, name, status, info, updated })
const systems = [
  system('sys1', 'nas', 'up', { cpu: 8.24, mp: 41, dp: 91.3, dt: 44, u: 5_500_000 }),
  system('sys2', 'backup-pi', 'down', { cpu: 3, mp: 20, dp: 30, u: 900 }, beszel(ago(12))),
  system('sys3', 'vps', 'up', { cpu: 6, mp: 55, dp: 31, u: 90_000 }),
  system('sys4', 'old-laptop', 'paused', null),
]
const container = (system: string, name: string, change: object = {}) => ({ system, name, status: 'Up 3 days', health: 0, cpu: 0.5, memory: 100, ...change })
const containers = [
  container('sys1', 'caddy', { memory: 48.4 }), container('sys1', 'immich', { memory: 1840 }), container('sys1', 'paperless', { health: 3 }),
  container('sys1', 'old-job', { status: 'Exited (0) 2 days ago' }), container('sys3', 'web', { status: '' }), container('sys2', 'backup'),
]
const stats = (minutes: number, stats: object) => ({ created: beszel(ago(minutes)), stats })

type Hub = { systems?: unknown[]; containers?: unknown[]; stats?: (query: URLSearchParams) => unknown[]; answer?: (request: ModuleRequest) => Response | undefined }
const start = (hub: Hub = {}, address = '192.168.1.20:8090') => startModule({
  settings: { address, apiKey: 'made-up-key' }, now,
  respond: request => {
    const answer = hub.answer?.(request)
    if (answer) return answer
    const collection = /^\/api\/collections\/(\w+)\/records$/.exec(request.url.pathname)?.[1]
    if (collection === 'systems') return Response.json({ items: hub.systems ?? systems })
    if (collection === 'containers') return Response.json({ items: hub.containers ?? containers })
    if (collection === 'system_stats') return Response.json({ items: hub.stats?.(request.url.searchParams) ?? [] })
    return new Response('', { status: 404 })
  },
})
const rejects = (work: Promise<unknown>, check: (error: ModuleError) => boolean) => assert.rejects(work, error => error instanceof ModuleError && check(error))
const value = (reports: { key: string; capability: string; value: unknown }[], key: string, capability: string) =>
  reports.find(report => report.key === key && report.capability.endsWith(capability))!.value as any

test('lists every server with its readings as parts, and signs in with the key', async () => {
  await using module = await start()
  const listed = await module.catalog()
  assert.deepEqual(listed.filter(({ partOf }) => !partOf).map(({ key, label }) => [key, label]), [['servers', 'All servers'], ['sys1', 'nas'], ['sys2', 'backup-pi'], ['sys3', 'vps'], ['sys4', 'old-laptop']])
  assert.deepEqual(listed.filter(({ partOf }) => partOf === 'sys1').map(({ key, label }) => [key, label]),
    [['sys1#cpu', 'nas · CPU'], ['sys1#memory', 'nas · Memory'], ['sys1#disk', 'nas · Disk'], ['sys1#temperature', 'nas · Temperature']])
  assert.equal(listed.some(({ key }) => key === 'sys3#temperature'), false, 'no temperature without a sensor')
  assert.ok(module.requests.every(({ url, headers }) => url.origin === 'http://192.168.1.20:8090' && headers.authorization === 'made-up-key'))
})

test('reports all servers, down first and paused last', async () => {
  await using module = await start()
  await module.catalog()
  const report = value(await module.refresh(['servers']), 'servers', 'servers.v1')
  assert.deepEqual([report.up, report.down, report.total, report.headline, report.detail], [2, 1, 4, 'backup-pi', 'Down'])
  assert.deepEqual(report.servers.map(({ name }: { name: string }) => name), ['backup-pi', 'nas', 'vps', 'old-laptop'])
  assert.deepEqual(report.servers[0], { name: 'backup-pi', status: 'down', cpu: null, memory: null, disk: null, temperature: null }, 'no old readings for a server that is down')
  assert.deepEqual(report.servers[1], { name: 'nas', status: 'up', cpu: 8.24, memory: 41, disk: 91.3, temperature: 44 })
})

test('sums the servers up in two lines', async () => {
  const lines = async (list: unknown[]) => {
    await using module = await start({ systems: list })
    await module.catalog()
    const { headline, detail } = value(await module.refresh(['servers']), 'servers', 'servers.v1')
    return [headline, detail]
  }
  const [nas, pi, vps, laptop] = systems
  assert.deepEqual(await lines([nas, vps]), ['All up', '2 servers'])
  assert.deepEqual(await lines([nas]), ['All up', '1 server'])
  assert.deepEqual(await lines([nas, vps, laptop]), ['2 up', '1 paused'])
  assert.deepEqual(await lines([pi, { ...vps, status: 'down' }, nas]), ['2 down', 'backup-pi, vps'])
  assert.deepEqual(await lines([]), ['No servers', 'None shared with Haku'])
})

test('reports a server with its uptime and a CPU average for each hour', async () => {
  await using module = await start({ stats: () => [stats(1430, { cpu: 10 }), stats(1410, { cpu: 21 }), stats(10, { cpu: 40 })] })
  await module.catalog()
  const report = value(await module.refresh(['sys1']), 'sys1', 'server.v1')
  assert.deepEqual([report.uptime, report.uptimeUnit, report.since], [63, 'days', null])
  assert.equal(report.day.length, 24)
  assert.deepEqual([report.day[0].cpu, report.day[1].cpu, report.day[23].cpu], [15.5, null, 40])
  const query = module.requests.find(({ url }) => url.pathname.includes('system_stats'))!.url.searchParams
  assert.equal(query.get('filter'), "system='sys1' && type='20m' && created>='2026-12-23 04:00:00.000Z'")

  await module.refresh(['sys1'])
  const reads = () => module.requests.filter(({ url }) => url.pathname.includes('system_stats')).length
  assert.equal(reads(), 1, 'the day is kept for ten minutes')
  module.advance(11 * 60_000)
  await module.refresh(['sys1'])
  assert.equal(reads(), 2)
})

test('says since when a server is down', async () => {
  await using module = await start()
  await module.catalog()
  const report = value(await module.refresh(['sys2']), 'sys2', 'server.v1')
  assert.deepEqual([report.status, report.since, report.uptime, report.day], ['down', ago(12), null, []])
})

test('lists running containers, unhealthy first and then by memory', async () => {
  await using module = await start()
  await module.catalog()
  const reports = await module.refresh(['sys1', 'sys2', 'sys3'])
  const nas = value(reports, 'sys1', 'containers.v1')
  assert.deepEqual([nas.running, nas.unhealthy], [3, 1])
  assert.deepEqual(nas.containers.map(({ name, memory }: { name: string; memory: number }) => [name, memory]), [['paperless', 100], ['immich', 1840], ['caddy', 48]])
  assert.equal(value(reports, 'sys3', 'containers.v1').running, 1, 'an older agent sends no status')
  assert.deepEqual(value(reports, 'sys2', 'containers.v1').containers, [], 'none while the server is down')
})

test('lists the servers again when one is renamed, added or removed', async () => {
  const hub = { systems: [...systems] }
  await using module = await start(hub)
  await module.catalog()
  await module.refresh(['servers'])
  assert.equal(module.reloads, 0)
  hub.systems = [{ ...systems[0]!, name: 'storage' }, system('sys5', 'new-box', 'pending', null)]
  const report = value(await module.refresh(['servers']), 'servers', 'servers.v1')
  assert.deepEqual([report.up, report.total, report.headline], [1, 2, '1 up'])
  assert.equal(module.reloads, 1)
  assert.deepEqual((await module.catalog()).filter(({ partOf, key }) => !partOf && key !== 'servers').map(({ label }) => label), ['storage', 'new-box'])
})

test('reports each reading as a sensor, and none for a server that is down or gone', async () => {
  await using module = await start()
  await module.catalog()
  const reports = await module.refresh(['sys1#cpu', 'sys1#temperature', 'sys2#cpu', 'gone#cpu', 'gone'])
  assert.deepEqual(value(reports, 'sys1#cpu', 'number.v1'), { value: 8.24, unit: '%', digits: 1 })
  assert.deepEqual(value(reports, 'sys1#temperature', 'number.v1'), { value: 44, unit: '°C', digits: 0 })
  assert.equal(value(reports, 'sys2#cpu', 'number.v1'), null)
  assert.equal(value(reports, 'gone#cpu', 'number.v1'), null)
  assert.equal(value(reports, 'gone', 'server.v1'), null)
})

const ask = (window: '6h' | '24h' | '7d') => ({ kind: 'sample', window, resolution: 'raw', maxItems: 288 }) as const

test('answers history from the averages Beszel keeps, and leaves a time without readings out', async () => {
  const types: string[] = []
  await using module = await start({ stats: query => {
    types.push(/type='(\w+)'/.exec(query.get('filter')!)![1]!)
    return [60, 50, 40, 10].map(minutes => stats(minutes, { cpu: minutes }))
  } })
  await module.catalog()
  const report = (await module.history('sys1#cpu', ask('6h')))! as any
  assert.deepEqual(report.samples.map(({ value }: { value: number }) => value), [60, 50, 40, 10])
  assert.deepEqual(report.coverage.map(({ start, end }: { start: string; end: string }) => [start, end].map(time => new Date(time).toISOString())), [[ago(70), ago(40)], [ago(20), now]])
  await module.history('sys1#cpu', ask('24h'))
  await module.history('sys1#cpu', ask('7d'))
  assert.deepEqual(types, ['10m', '20m', '120m'])
  assert.equal(await module.history('sys1', ask('6h')), null, 'a whole server has no single line')
})

test('uses the hottest sensor for the history of temperature', async () => {
  await using module = await start({ stats: () => [stats(20, { t: { cpu: 61, disk: 38 } }), stats(10, {})] })
  await module.catalog()
  const report = (await module.history('sys1#temperature', ask('6h')))! as any
  assert.deepEqual(report.samples.map(({ value }: { value: number | null }) => value), [61, null])
})

test('stays inside the limits with 200 servers and 1,000 containers', async () => {
  const many = Array.from({ length: 200 }, (_, index) => system(`s${index}`, `server-${index}`, 'up', { cpu: 5, mp: 5, dp: 5, dt: 40, u: 1000 }))
  const boxes = Array.from({ length: 1000 }, (_, index) => container(`s${index % 20}`, `box-${index}`))
  const day = Array.from({ length: 72 }, (_, index) => stats(1435 - index * 20, { cpu: index }))
  await using module = await start({ systems: many, containers: boxes, stats: () => day })
  assert.equal((await module.catalog()).length, 1001)
  const reports = await module.refresh(many.slice(0, 20).map(({ id }) => id))
  assert.equal(reports.length, 40)
  const slowest = Math.max(...module.calls.filter(({ handler }) => handler === 'refresh').map(({ cpuMs }) => cpuMs))
  assert.ok(slowest < 250, `refresh took ${Math.round(slowest)} ms of CPU`)
})

test('says what is wrong with the key or the address', async () => {
  const failing = async (answer: Response, check: (error: ModuleError) => boolean) => {
    await using module = await start({ answer: () => answer.clone() })
    await rejects(module.catalog(), check)
  }
  await failing(new Response('{}', { status: 401 }), error => error.keyRejected === 'Beszel doesn’t know this key.')
  await failing(new Response('<html>', { status: 200 }), error => !error.keyRejected && /no Beszel hub/.test(error.message))
  await failing(new Response('', { status: 404 }), error => /no Beszel hub/.test(error.message))
  await failing(new Response('', { status: 502 }), error => !error.keyRejected && /answered 502/.test(error.message))
  await failing(new Response('', { status: 308, headers: { location: 'https://beszel.example/' } }), error => /https:\/\/beszel\.example/.test(error.message))
})

test('the Test button names Beszel, and sends nothing of the Owner’s', async () => {
  const answering = (answer: () => Response) => startModule({ settings: { address: '192.168.1.20:8090', apiKey: 'made-up-key' }, now, respond: ({ url }) => url.pathname === '/api/beszel/first-run' ? answer() : new Response('', { status: 404 }) })
  await using module = await answering(() => Response.json({ firstRun: false }))
  assert.equal(await module.identify('address'), 'Beszel')
  assert.ok(module.requests.length === 1 && module.requests.every(({ method, headers }) => method === 'GET' && !headers.authorization && !headers['x-api-key'] && !headers['x-emby-token'] && !headers['x-plex-token']))
  await using other = await answering(() => new Response('<html>'))
  await rejects(other.identify('address'), error => /no Beszel at this address/.test(error.message))
})
