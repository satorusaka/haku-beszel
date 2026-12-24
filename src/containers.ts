import { caption, fitList, frame, icon, input, modify, paint, preview, text, value, when, widget } from 'haku-sdk/widgets'
import { apart, cell, column, mono, offWords, palette, quiet, row, wide } from './parts.ts'

const containers = input('containers', 'satorusaka.beszel.containers.v1')
const f = (name: string) => containers.field(name)
const up = { field: f('status'), equals: 'up' }
const count = (field: string) => value(f(field), { digits: 0, typography: mono(11) })

const base = widget('satorusaka.beszel.containers', '1.1.0', 'Containers', [containers], {
  '4x2..4x4': column(6,
    apart(8, wide(text(f('server'), 'caption', { lines: 1 })),
      when(row(8,
        when(row(3, paint(count('unhealthy'), 'down'), paint(caption('unhealthy'), 'down')), { field: f('unhealthy'), above: 0 }),
        row(3, count('running'), caption('running'))), up)),
    ...offWords(f('status'), 14),
    when(fitList(f('containers'), {
      limit: 32, overflow: 'scroll', pin: item => [{ field: item.unhealthy!, equals: true }], remainderNoun: { one: 'container', other: 'containers' }, empty: quiet('No containers'),
      row: item => modify(row(8,
        when(paint(icon('error', 'Unhealthy', 14, true), 'down'), { field: item.unhealthy!, equals: true }),
        wide(text(item.name!, 'body', { size: 13, lines: 1 })),
        cell(52, value(item.cpu!, { unit: '%', unitStyle: 'compact', digits: 1, fallback: '—', typography: mono(11), unitTypography: mono(11) })),
        cell(76, value(item.memory!, { unit: 'MB', digits: 0, fallback: '—', typography: mono(11), unitTypography: mono(11) }))), frame({ width: 'fill', height: 19 })),
    }), up)),
}, {}, palette)

const sample = (name: string, cpu: number, memory: number, unhealthy = false) => ({ name, cpu, memory, unhealthy })
export default preview(base, { reports: { containers: {
  server: 'media', status: 'up', running: 10, unhealthy: 1,
  containers: [
    sample('paperless', 0.4, 512, true), sample('immich-server', 6.2, 1840), sample('jellyfin', 3.1, 960), sample('postgres', 1.2, 420), sample('haku', 0.9, 310),
    sample('homepage', 0.1, 120), sample('adguard', 0.3, 92), sample('caddy', 0.1, 48), sample('beszel', 0.1, 36), sample('valkey', 0.2, 14),
  ],
} } })
