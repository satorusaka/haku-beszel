import { caption, frame, icon, input, level, mapClamp, modify, paint, preview, rect, repeatList, scene, sceneSize, stack, sub, text, value, when, widget } from 'haku-sdk/widgets'
import type { WidgetNode } from 'haku-sdk/widgets'
import { apart, bar, column, degrees, dot, palette, percent, quiet, row, settings, wide } from './parts.ts'

const server = input('server', 'satorusaka.beszel.server.v1')
const f = (name: string) => server.field(name)
const up = { field: f('status'), equals: 'up' }
const is = (status: string) => ({ field: f('status'), equals: status })

const name = wide(row(7, ...dot(f('status')), wide(text(f('name'), 'body', { size: 14, weight: 'medium', lines: 1 }))))
const temperature = when(row(2, level(icon('device_thermostat', 'Temperature', 14), 'secondary'), degrees(f('temperature'))), { field: f('temperature'), present: true })
const plain = { typography: { size: 13 }, unitTypography: { size: 13 } }
const uptime = when(row(3, quiet('Up'), value(f('uptime'), { unit: f('uptimeUnit'), digits: 0, ...plain })), { field: f('uptime'), present: true })

const big = (words: string) => text(words, 'body', { size: 24, weight: 'light' })
const off: WidgetNode[] = [
  when(stack({ axis: 'vertical', align: 'start', gap: 4 }, paint(big('Down'), 'down'), row(3, quiet('For'), value(f('since'), { format: 'duration', direction: 'since', style: 'largest', ...plain }))), is('down')),
  when(level(big('Paused'), 'secondary'), is('paused')),
  when(level(big('Waiting'), 'secondary'), is('pending')),
]

const line = (words: string, field: string) => stack({ axis: 'vertical', align: 'stretch', gap: 4 }, apart(6, quiet(words), row(0, ...percent(f(field), 11))), bar(f(field)))
/** CPU over the last 24 hours, a bar an hour. */
const day = (height: number) => stack({ axis: 'vertical', align: 'stretch', justify: 'between', gap: 6, fill: true },
  stack({ axis: 'vertical', align: 'start', gap: 0 }, caption('CPU · 24 h'), value(f('cpu'), { unit: '%', unitStyle: 'compact', digits: 0, fallback: '—', typography: { size: 32, weight: 'thin' } })),
  modify(repeatList(f('day'), {
    limit: 24, axis: 'horizontal', gap: 3, fill: true,
    item: hour => {
      const tall = mapClamp(hour.cpu!, 0, 100, 2, sceneSize.height)
      return scene('fill', [rect(0, sub(sceneSize.height, tall), sceneSize.width, tall, 'fill', 2)], { equivalent: hour.cpu!, fallback: 'No reading' })
    },
  }), frame({ width: 'fill', height })))

const base = widget('satorusaka.beszel.server', '1.0.1', 'Server', [server], {
  '2x2': column(8, apart(6, name, temperature), when(stack({ axis: 'vertical', align: 'stretch', justify: 'end', gap: 9, fill: true }, line('CPU', 'cpu'), line('Memory', 'memory'), line('Disk', 'disk')), up), ...off),
  '4x2': column(8, apart(10, name, row(12, uptime, temperature)),
    when(stack({ axis: 'horizontal', align: 'stretch', gap: 18, fill: true }, wide(day(34)),
      wide(stack({ axis: 'vertical', align: 'stretch', justify: 'end', gap: 14, fill: true }, line('Memory', 'memory'), line('Disk', 'disk')))), up), ...off),
  '4x3': column(10, apart(10, name, row(12, uptime, temperature)), when(day(84), up),
    when(row(16, wide(line('Memory', 'memory')), wide(line('Disk', 'disk'))), up), ...off),
}, settings, palette)

const cpu = [6, 5, 5, 4, 5, 7, 22, 48, 31, 14, 12, 10, 9, 14, 18, 26, 39, 52, 61, 44, 30, 28, 36, 34]
export default preview(base, { reports: { server: {
  name: 'proxmox', status: 'up', cpu: 34, memory: 72, disk: 58, temperature: 61, uptime: 41, uptimeUnit: 'days', since: null, day: cpu.map(cpu => ({ cpu })),
} } })
