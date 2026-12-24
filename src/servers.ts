import { caption, fitList, frame, icon, input, modify, paint, preview, stack, text, value, when, widget } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetRef } from 'haku-sdk/widgets'
import { apart, bar, cell, column, degrees, dot, mono, offWords, palette, percent, quiet, row, settings, wide } from './parts.ts'
import type { Item } from './parts.ts'

const servers = input('servers', 'satorusaka.beszel.servers.v1')
const down = { field: servers.field('down'), above: 0 }
const temperatureWidth = 40

/** One server a line: its name, then its readings, or why it has none. */
const line = (height: number, readings: (item: Item) => WidgetNode[]) => (item: Item): WidgetNode => modify(
  stack({ axis: 'horizontal', align: 'center', gap: 12 },
    wide(row(8, ...dot(item.status!), wide(text(item.name!, 'body', { size: 13, weight: 'medium', lines: 1 })))),
    when(row(12, ...readings(item)), { field: item.status!, equals: 'up' }), ...offWords(item.status!)),
  frame({ width: 'fill', height }))
const usage = (item: Item) => [item.cpu!, item.memory!, item.disk!]
const numbers = (width: number) => (item: Item) => usage(item).map(reading => cell(width, ...percent(reading, 11)))
const measured = (reading: WidgetRef, width: number) =>
  modify(stack({ axis: 'vertical', align: 'stretch', gap: 3 }, stack({ axis: 'horizontal', justify: 'end', gap: 0 }, ...percent(reading, 11)), bar(reading, 4, width)), frame({ width }))
const bars = (width: number, temperature = false) => (item: Item) =>
  [...usage(item).map(reading => measured(reading, width)), ...(temperature ? [cell(temperatureWidth, degrees(item.temperature!))] : [])]

const tally = (field: string, words: string, ink?: string) => {
  const inked = (node: WidgetNode) => ink ? paint(node, ink) : node
  return when(row(3, inked(value(servers.field(field), { digits: 0, typography: mono(11) })), inked(caption(words))), { field: servers.field(field), above: 0 })
}
const board = (width: number, item: (item: Item) => WidgetNode, temperature = false) => column(6,
  apart(8, row(8, tally('down', 'down', 'down'), tally('up', 'up')),
    row(12, ...['CPU', 'Mem', 'Disk'].map(name => cell(width, caption(name))), ...(temperature ? [cell(temperatureWidth, caption('Temp'))] : []))),
  fitList(servers.field('servers'), { limit: 32, row: item, remainderNoun: { one: 'server', other: 'servers' }, empty: quiet('No servers shared with Haku') }))

const summary = row(12,
  when(paint(icon('error', undefined, 28, true), 'down'), down),
  when(when(paint(icon('check_circle', undefined, 28, true), 'up'), { field: servers.field('up'), above: 0 }), { ...down, not: true }),
  wide(stack({ axis: 'vertical', align: 'stretch', gap: 1 },
    text(servers.field('headline'), 'body', { size: 14, weight: 'medium', lines: 1 }), quiet(servers.field('detail')))))

const base = widget('satorusaka.beszel.servers', '1.1.0', 'Servers', [servers], {
  '2x1': summary,
  '4x2': board(44, line(17, numbers(44))),
  '4x3..4x4': board(44, line(28, bars(44))),
  '6x3': board(72, line(28, bars(72, true)), true),
}, settings, palette)

const sample = (name: string, status: string, cpu: number | null = null, memory: number | null = null, disk: number | null = null, temperature: number | null = null) =>
  ({ name, status, cpu, memory, disk, temperature })
export default preview(base, { reports: { servers: {
  up: 5, down: 1, total: 7, headline: 'backup-pi', detail: 'Down',
  servers: [
    sample('backup-pi', 'down'), sample('media', 'up', 12, 38, 67, 52), sample('nas', 'up', 8, 41, 91, 44), sample('proxmox', 'up', 34, 72, 58, 61),
    sample('router', 'up', 3, 22, 14, 48), sample('vps', 'up', 6, 55, 31), sample('old-laptop', 'paused'),
  ],
} } })
