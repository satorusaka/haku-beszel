import { defineExtension } from 'haku-sdk/extension'
import { containers, server, servers } from './src/capabilities.ts'
import { complications } from './src/complications.ts'
import containersWidget from './src/containers.ts'
import serverWidget from './src/server.ts'
import serversWidget from './src/servers.ts'

export default defineExtension({
  id: 'satorusaka.beszel',
  title: 'Beszel',
  description: 'Your servers and containers, from your own Beszel hub.',
  icon: 'dns',
  iconFile: 'icon.png',
  repository: 'satorusaka/haku-beszel',
  version: '1.3.0',
  haku: '0.3.0',
  widgets: [serversWidget, serverWidget, containersWidget],
  complications,
  capabilities: [servers, server, containers],
  settings: [
    { key: 'address', label: 'Hub address', type: 'address' },
    // Beszel's keys are about 225 characters.
    { key: 'apiKey', label: 'API key', secret: true, maxLength: 512 },
  ],
  apiKey: { setting: 'apiKey', create: { setting: 'address', path: '/settings/api-keys' } },
  runtime: {
    module: 'src/module.ts',
    // The hub hears from each server once a minute, and marks one down between those.
    refreshSeconds: 30,
    local: [{ setting: 'address', protocols: ['http', 'https'], purpose: 'Reads your servers from Beszel' }],
    sendTo: { apiKey: ['local:address'] },
    history: [{ kind: 'sample', windows: ['6h', '24h', '7d'], resolutions: ['raw'], maxItems: 288 }],
  },
})
