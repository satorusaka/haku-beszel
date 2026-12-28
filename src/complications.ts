import { concat, defineComplication, fmt, iconWhen, input, setting, textSetting } from 'haku-sdk/widgets'
import { containers as containersCapability, server as serverCapability, servers as serversCapability } from './capabilities.ts'

const fleet = input('servers', serversCapability.name)
const anyDown = [{ field: fleet.field('down'), above: 0 }]
// "All up" or "2 down", and only the name when one server is down.
const fleetText = concat(fleet.field('headline'), fmt.when([{ field: fleet.field('down'), equals: 1 }], ' is down'))

const servers = defineComplication({
  key: 'satorusaka.beszel.servers-reading', release: '1.0.0', title: 'Servers', shape: 'inline', inputs: [fleet],
  content: { icon: iconWhen(anyDown, 'error', 'dns'), text: fleetText, label: 'Servers', spoken: concat('Servers: ', ...fleetText), short: 'Servers' },
  preview: { reports: { servers: { up: 6, down: 0, total: 6, headline: 'All up', detail: '6 servers', servers: [] } } },
})

const one = input('server', serverCapability.name)
const serverSettings = { label: textSetting('Name', 'Server') }
const serverName = setting(serverSettings, 'label')
const status = one.field('status'), uptime = one.field('uptime')
const isDown = [{ field: status, equals: 'down' }]
const serverText = fmt.when([{ field: status, equals: 'up' }], fmt.when([{ field: uptime, present: true }], concat('Up ', fmt.number(uptime), ' ', one.field('uptimeUnit')), 'Up'),
  fmt.when(isDown, 'Down', fmt.when([{ field: status, equals: 'paused' }], 'Paused', 'Pending')))

const server = defineComplication({
  key: 'satorusaka.beszel.server-reading', release: '1.0.0', title: 'Server', shape: 'inline', inputs: [one], settings: serverSettings,
  content: { icon: iconWhen(isDown, 'error', 'dns'), text: serverText, label: serverName, spoken: concat(serverName, ': ', serverText), short: serverName },
  preview: {
    settings: { label: 'nas' },
    reports: { server: { name: 'nas', status: 'up', cpu: 8, memory: 41, disk: 67, temperature: 44, uptime: 41, uptimeUnit: 'days', since: null, day: [] } },
  },
})

const running = input('containers', containersCapability.name)
const containerSettings = { label: textSetting('Name', 'Containers') }
const host = setting(containerSettings, 'label')
const unhealthy = [{ field: running.field('unhealthy'), above: 0 }]
const containersText = fmt.when(unhealthy, concat(fmt.number(running.field('unhealthy')), ' unhealthy'), concat(fmt.number(running.field('running')), ' running'))

const containers = defineComplication({
  key: 'satorusaka.beszel.containers-reading', release: '1.0.0', title: 'Containers', shape: 'inline', inputs: [running], settings: containerSettings,
  content: { icon: iconWhen(unhealthy, 'error', 'deployed_code'), text: containersText, label: host, spoken: concat('Containers on ', host, ': ', containersText), short: host },
  preview: { settings: { label: 'media' }, reports: { containers: { server: 'media', status: 'up', running: 12, unhealthy: 0, containers: [] } } },
})

export const complications = [servers, server, containers]
