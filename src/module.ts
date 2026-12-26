import { defineRuntimeModule } from 'haku-sdk/runtime'
import type { RuntimeContext, RuntimeReport, RuntimeResource } from 'haku-sdk/runtime'
import { containers as containersCapability, hours, rows, server as serverCapability, servers as serversCapability } from './capabilities.ts'

type Settings = { address: string }
type Context = RuntimeContext<Settings>
type Status = 'up' | 'down' | 'paused' | 'pending'
/** A server as Beszel lists it. While it is down, `info` keeps its last readings and `updated` is when it went down. */
type System = { id: string; name: string; status: Status; updated: string; info: { cpu?: number; mp?: number; dp?: number; dt?: number; u?: number } | null }
type Container = { system: string; name: string; status: string; health: number; cpu: number; memory: number }
type Stats = { created: string; stats: { cpu?: number; mp?: number; dp?: number; t?: Record<string, number> } }

const allServers = 'servers'
const minute = 60_000
const hour = 60 * minute
/** A day's bars move slowly, so they are read again this often. */
const dayAge = 10 * minute
/** Haku lets a module make 4 requests at once. */
const together = 4
/** Beszel's number for a container whose own health check fails. */
const unhealthy = 3

const parts = {
  cpu: { label: 'CPU', icon: 'memory', unit: '%', now: (info: NonNullable<System['info']>) => info.cpu, then: (stats: Stats['stats']) => stats.cpu, field: 'stats.cpu' },
  memory: { label: 'Memory', icon: 'memory_alt', unit: '%', now: (info: NonNullable<System['info']>) => info.mp, then: (stats: Stats['stats']) => stats.mp, field: 'stats.mp' },
  disk: { label: 'Disk', icon: 'hard_drive', unit: '%', now: (info: NonNullable<System['info']>) => info.dp, then: (stats: Stats['stats']) => stats.dp, field: 'stats.dp' },
  // Beszel shows a server's hottest sensor, so its history is the hottest one too.
  temperature: {
    label: 'Temperature', icon: 'device_thermostat', unit: '°C', now: (info: NonNullable<System['info']>) => info.dt || undefined,
    then: (stats: Stats['stats']) => stats.t && Object.keys(stats.t).length ? Math.max(...Object.values(stats.t)) : undefined, field: 'stats.t',
  },
}
type Part = keyof typeof parts
/** The averages Beszel keeps long enough for each window, and the time between them. */
const averages: Record<string, { type: string; step: number }> = {
  '6h': { type: '10m', step: 10 * minute }, '24h': { type: '20m', step: 20 * minute }, '7d': { type: '120m', step: 120 * minute },
}

/** Which servers Haku was told about, to notice a new, renamed or deleted one. */
let listed: string | undefined
const days = new Map<string, { at: number; day: { cpu: number | null }[] }>()

const server = (ctx: Context) => ctx.settings.address.includes('://') ? ctx.settings.address : `http://${ctx.settings.address}`
/** Beszel writes times as `2026-12-24 01:00:00.000Z`. */
const instant = (time: string) => new Date(time.replace(' ', 'T')).toISOString()
const beszelTime = (at: number) => new Date(at).toISOString().replace('T', ' ')
const nameOf = (name: string) => name.trim().slice(0, 64) || 'Server'

async function list<T>(ctx: Context, collection: string, query: Record<string, string>): Promise<T[]> {
  const url = new URL(`/api/collections/${collection}/records`, server(ctx))
  url.search = new URLSearchParams({ skipTotal: '1', ...query }).toString()
  const response = await ctx.fetch(url, { headers: { Authorization: ctx.secret('apiKey') } })
  if (response.status === 401) throw ctx.keyRejected('Beszel doesn’t know this key.')
  const location = response.headers.location
  if (response.status >= 300 && response.status < 400 && location) {
    throw new Error(`This address forwards to another. Use ${new URL(location, server(ctx)).origin} instead.`)
  }
  const answer = response.ok ? await response.json<{ items?: T[] }>().catch(() => undefined) : undefined
  if (answer?.items) return answer.items
  if (response.ok || response.status === 404) throw new Error('There’s no Beszel hub at this address.')
  throw new Error(`Beszel answered ${response.status}.`)
}

const readSystems = (ctx: Context) => list<System>(ctx, 'systems', { perPage: '200', sort: 'name', fields: 'id,name,status,info,updated' })
const readContainers = (ctx: Context) => list<Container>(ctx, 'containers', { perPage: '1000', sort: 'name', fields: 'system,name,status,health,cpu,memory' })
const readStats = (ctx: Context, system: string, type: string, since: string, field: string) =>
  list<Stats>(ctx, 'system_stats', { perPage: '288', sort: 'created', fields: `created,${field}`, filter: `system='${system}' && type='${type}' && created>='${since}'` })

const signature = (systems: System[]) => JSON.stringify(systems.map(({ id, name, info }) => [id, name, Boolean(info?.dt)]))
const has = (system: System, part: Part) => part !== 'temperature' || Boolean(system.info?.dt)

const usage = (system: System) => {
  const read = (part: Part) => system.status === 'up' && system.info ? parts[part].now(system.info) ?? null : null
  return { name: nameOf(system.name), status: system.status, cpu: read('cpu'), memory: read('memory'), disk: read('disk'), temperature: read('temperature') }
}

/** Down first, then the rest by name, and paused last. */
const place: Record<Status, number> = { down: 0, up: 1, pending: 1, paused: 2 }
function serversReport(systems: System[]) {
  const of = (status: Status) => systems.filter(system => system.status === status)
  const [up, down, paused] = [of('up'), of('down'), of('paused')]
  const total = systems.length
  const noun = total === 1 ? 'server' : 'servers'
  const [headline, detail] = !total ? ['No servers', 'None shared with Haku']
    : down.length === 1 ? [nameOf(down[0]!.name), 'Down']
    : down.length ? [`${down.length} down`, down.map(({ name }) => name).join(', ')]
    : up.length === total ? ['All up', `${total} ${noun}`]
    : [`${up.length} up`, paused.length ? `${paused.length} paused` : `${total} ${noun}`]
  return {
    up: up.length, down: down.length, total, headline, detail: detail!.slice(0, 64),
    servers: systems.toSorted((a, b) => place[a.status] - place[b.status]).slice(0, rows).map(usage),
  }
}

function uptime(seconds: number | undefined): [number | null, string | null] {
  if (!seconds) return [null, null]
  const [value, unit] = seconds >= 86_400 ? [seconds / 86_400, 'day'] : seconds >= 3600 ? [seconds / 3600, 'hour'] : [seconds / 60, 'min']
  const whole = Math.floor(value as number)
  return [whole, whole === 1 || unit === 'min' ? unit as string : `${unit}s`]
}

/** The average CPU of each of the last 24 hours, or null for an hour without readings. */
async function cpuDay(ctx: Context, id: string) {
  const now = ctx.now()
  const kept = days.get(id)
  if (kept && now - kept.at < dayAge) return kept.day
  const start = now - hours * hour
  const sums = Array.from({ length: hours }, () => ({ sum: 0, count: 0 }))
  for (const { created, stats } of await readStats(ctx, id, averages['24h']!.type, beszelTime(start), parts.cpu.field)) {
    const slot = sums[Math.min(hours - 1, Math.floor((Date.parse(instant(created)) - start) / hour))]
    if (slot && typeof stats.cpu === 'number') { slot.sum += stats.cpu; slot.count++ }
  }
  const day = sums.map(({ sum, count }) => ({ cpu: count ? Math.round(sum / count * 10) / 10 : null }))
  days.set(id, { at: now, day })
  return day
}

async function serverReport(ctx: Context, system: System) {
  const up = system.status === 'up'
  const [value, unit] = uptime(up ? system.info?.u : undefined)
  return { ...usage(system), uptime: value, uptimeUnit: unit, since: system.status === 'down' ? instant(system.updated) : null, day: up ? await cpuDay(ctx, system.id) : [] }
}

function containersReport(system: System, all: Container[]) {
  // From 0.22 Beszel lists stopped containers too. An older agent sends no status for a running one.
  const running = system.status === 'up' ? all.filter(({ system: id, status }) => id === system.id && (!status || status.startsWith('Up'))) : []
  const failing = (container: Container) => container.health === unhealthy
  return {
    server: nameOf(system.name), status: system.status, running: running.length, unhealthy: running.filter(failing).length,
    containers: running.toSorted((a, b) => Number(failing(b)) - Number(failing(a)) || b.memory - a.memory).slice(0, rows)
      .map(container => ({ name: container.name.slice(0, 64), cpu: container.cpu, memory: Math.round(container.memory), unhealthy: failing(container) })),
  }
}

const split = (key: string) => key.split('#') as [string, Part | undefined]

export const { identify, catalog, refresh, history } = defineRuntimeModule<Settings>({
  async identify(ctx) {
    const { firstRun } = await (await ctx.fetch(new URL('/api/beszel/first-run', server(ctx)))).json<{ firstRun?: boolean }>()
    return typeof firstRun === 'boolean' ? 'Beszel' : null
  },

  async catalog(ctx) {
    const systems = await readSystems(ctx)
    listed = signature(systems)
    return [
      { key: allServers, label: 'All servers', icon: 'dns', order: 0, capabilities: [serversCapability.name] },
      ...systems.flatMap((system, index): RuntimeResource[] => [
        { key: system.id, label: nameOf(system.name), icon: 'dns', order: index + 1, capabilities: [serverCapability.name, containersCapability.name] },
        ...(Object.keys(parts) as Part[]).filter(part => has(system, part)).map(part => ({
          key: `${system.id}#${part}`, label: `${nameOf(system.name)} · ${parts[part].label}`, icon: parts[part].icon, order: index + 1,
          capabilities: ['sensor.number.v1'], partOf: system.id, ...(part === 'temperature' ? { deviceClass: 'temperature' } : {}),
        })),
      ]),
    ]
  },

  async refresh(ctx, keys) {
    const systems = await readSystems(ctx)
    if (listed !== undefined && listed !== signature(systems)) await ctx.resources.reload()
    const byId = new Map(systems.map(system => [system.id, system]))
    for (const id of days.keys()) if (!byId.has(id)) days.delete(id)
    const whole = keys.filter(key => byId.has(key))
    const boxes = whole.length ? await readContainers(ctx) : []

    const reports: RuntimeReport[] = []
    for (let from = 0; from < whole.length; from += together) {
      reports.push(...(await Promise.all(whole.slice(from, from + together).map(async key => {
        const system = byId.get(key)!
        return [
          { key, capability: serverCapability.name, value: await serverReport(ctx, system) },
          { key, capability: containersCapability.name, value: containersReport(system, boxes) },
        ]
      }))).flat())
    }
    for (const key of keys) {
      if (byId.has(key)) continue
      const [id, part] = split(key)
      if (key === allServers) reports.push({ key, capability: serversCapability.name, value: serversReport(systems) })
      else if (part) {
        const system = byId.get(id)
        const value = system && usage(system)[part]
        reports.push({ key, capability: 'sensor.number.v1', value: typeof value === 'number' ? { value, unit: parts[part].unit, digits: part === 'temperature' ? 0 : 1 } : null })
      } else reports.push(...[serverCapability, containersCapability].map(({ name }) => ({ key, capability: name, value: null })))
    }
    return reports
  },

  async history(ctx, { key, window, windowName, maxItems }) {
    const [id, name] = split(key)
    const average = averages[windowName]
    if (!name || !average) return null
    const { type, step } = average
    const part = parts[name]
    const [start, end] = [Date.parse(window.start), Date.parse(window.end)]
    const samples = (await readStats(ctx, id, type, beszelTime(start), part.field))
      .map(({ created, stats }) => ({ at: instant(created), value: part.then(stats) ?? null }))
      .filter(({ at }) => Date.parse(at) < end).slice(-maxItems)
    if (!samples.length) return null

    // Each average stands for the time before it. A longer wait between two is a time the server didn't report.
    const spans: { start: number; end: number }[] = []
    for (const { at, value } of samples) {
      if (value === null) continue
      const time = Date.parse(at)
      const last = spans.at(-1)
      if (last && time - last.end <= step * 1.5) last.end = time
      else spans.push({ start: Math.max(start, time - step), end: time })
    }
    // The next average isn't due yet, so the newest one still stands.
    const newest = spans.at(-1)
    if (newest && end - newest.end <= step * 1.5) newest.end = end
    const coverage = spans.filter(span => span.end > span.start).slice(-48)
      .map(span => ({ start: new Date(span.start).toISOString(), end: new Date(span.end).toISOString() }))
    return { unit: part.unit, samples, coverage }
  },
})
