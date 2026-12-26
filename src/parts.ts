// What the three widgets share: their colours, the warning level and the small pieces they are made of.
import { circle, compare, frame, glide, group, joined, level, mapClamp, modify, numberSetting, paint, rect, scene, sceneSize, select, setting, stack, text, value, when } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetRef } from 'haku-sdk/widgets'

export type Item = Readonly<Record<string, WidgetRef>>

export const palette = {
  rail: { light: '#dbdbd8', dark: '#313236' }, fill: { light: '#5b7fa8', dark: '#8fb6e3' },
  up: { light: '#1f9d55', dark: '#4cd97b' }, down: { light: '#d1372c', dark: '#ff5c6c' },
  warn: { light: '#b97700', dark: '#ffb63d' }, idle: { light: '#a3a3a0', dark: '#6c6e74' },
}
/** Above this much CPU, memory or disk, a reading turns amber. */
export const settings = { warn: numberSetting('Warn above', 85, 1, 100, 1) }
const warn = setting(settings, 'warn')

export const mono = (size: number) => ({ family: 'mono' as const, size, numerals: 'tabular' as const })
export const row = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', gap }, ...nodes)
export const apart = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', justify: 'between', gap }, ...nodes)
export const column = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', justify: 'start', gap, fill: true }, ...nodes)
export const wide = (node: WidgetNode) => modify(node, frame({ width: 'fill' }))
/** A column of a table, its text against the right edge. */
export const cell = (width: number, ...nodes: WidgetNode[]) => modify(stack({ axis: 'horizontal', justify: 'end', gap: 0, fill: true }, ...nodes), frame({ width }))
export const quiet = (words: string | WidgetRef, size = 13) => level(text(words, 'body', { size, lines: 1 }), 'secondary')

const states = [['up', 'up', 'Up'], ['down', 'down', 'Down'], ['paused', 'idle', 'Paused'], ['pending', 'idle', 'Waiting']] as const
export const dot = (status: WidgetRef, size = 8): WidgetNode[] => states.map(([is, ink, words]) =>
  when(modify(scene([size, size], [circle([size / 2, size / 2], size / 2, ink)], { equivalent: words }), frame({ width: size, height: size })), { field: status, equals: is }))
/** What a server that isn't up says in place of its readings. */
export const offWords = (status: WidgetRef, size = 13): WidgetNode[] => [
  when(paint(text('Down', 'body', { size, weight: 'medium' }), 'down'), { field: status, equals: 'down' }),
  when(quiet('Paused', size), { field: status, equals: 'paused' }),
  when(quiet('Waiting', size), { field: status, equals: 'pending' }),
]

/** `width` as a number keeps the bar still in a column that is only framed: Haku before 0.2.0 slowly narrows a filling one there. */
export const bar = (reading: WidgetRef, thick = 5, width: number | 'fill' = 'fill'): WidgetNode => {
  const length = mapClamp(reading, 0, 100, 0, sceneSize.width)
  const line = (ink: string) => glide(rect(0, 0, length, thick, ink, thick / 2))
  return modify(scene('fill', [
    rect(0, 0, sceneSize.width, thick, 'rail', thick / 2), line('fill'),
    group([line('warn')], { opacity: select(compare('lte', reading, warn), 0, 1) }),
  ], { equivalent: reading, fallback: 'No reading' }), frame({ width, height: thick }))
}
export const percent = (reading: WidgetRef, size: number): WidgetNode[] => {
  const shown = (ink?: string) => value(reading, { unit: '%', unitStyle: 'compact', digits: 0, fallback: '—', ...(ink ? { paint: ink } : {}), typography: mono(size), unitTypography: mono(size) })
  return [when(shown(), { field: reading, above: warn, not: true }), when(shown('warn'), { field: reading, above: warn })]
}
export const degrees = (reading: WidgetRef) => value(reading, { unit: '°', unitStyle: 'compact', digits: 0, fallback: '—', typography: { size: 13 }, unitTypography: { size: 13 } })

/** "2 more servers": the line for the rows that don't fit. Haku can't always tell how many. */
export const more = (one: string, other: string) => ({ text: words, count }: Readonly<Record<'text' | 'count', WidgetRef>>) => {
  const line = (noun?: string) => text(noun ? joined(' ', words, noun) : words, 'label', { size: 11, leading: 'tight', numerals: 'proportional' })
  return stack({ axis: 'horizontal', align: 'center', justify: 'start', gap: 0 },
    when(line(one), { field: count, equals: 1 }), when(line(other), { field: count, above: 1 }), when(line(), { field: count, present: false }))
}
