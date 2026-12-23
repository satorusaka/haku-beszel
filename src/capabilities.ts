import { defineCapability } from 'haku-sdk/extension'

const reading = { type: 'number', nullable: true } as const
const count = { type: 'number' } as const
const words = (maxLength: number) => ({ type: 'string', maxLength }) as const
const status = { type: 'string' as const, maxLength: 8, enum: ['up', 'down', 'paused', 'pending'] }

/** The most rows a widget's list takes. */
export const rows = 32
/** One bar an hour. */
export const hours = 24

const usage = { name: words(64), status, cpu: reading, memory: reading, disk: reading, temperature: reading }
const required = Object.keys(usage)

export const servers = defineCapability({
  name: 'satorusaka.beszel.servers.v1',
  report: {
    type: 'object', required: ['up', 'down', 'total', 'headline', 'detail', 'servers'],
    properties: {
      up: count, down: count, total: count,
      // The 2×1's two lines.
      headline: words(64), detail: words(64),
      servers: { type: 'array', maxItems: rows, items: { type: 'object', required, properties: usage } },
    },
  },
  actions: {},
})

export const server = defineCapability({
  name: 'satorusaka.beszel.server.v1',
  report: {
    type: 'object', required: [...required, 'uptime', 'uptimeUnit', 'since', 'day'],
    properties: {
      ...usage,
      uptime: reading, uptimeUnit: { ...words(8), nullable: true },
      // When it went down, or null while it is up.
      since: { ...words(32), nullable: true },
      // CPU over the last 24 hours, oldest first.
      day: { type: 'array', maxItems: hours, items: { type: 'object', required: ['cpu'], properties: { cpu: reading } } },
    },
  },
  actions: {},
})

export const containers = defineCapability({
  name: 'satorusaka.beszel.containers.v1',
  report: {
    type: 'object', required: ['server', 'status', 'running', 'unhealthy', 'containers'],
    properties: {
      server: words(64), status, running: count, unhealthy: count,
      containers: {
        type: 'array', maxItems: rows,
        items: { type: 'object', required: ['name', 'cpu', 'memory', 'unhealthy'], properties: { name: words(64), cpu: reading, memory: reading, unhealthy: { type: 'boolean' } } },
      },
    },
  },
  actions: {},
})
