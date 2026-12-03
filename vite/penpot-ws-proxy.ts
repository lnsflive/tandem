import type { IncomingMessage, Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { proxyUpgrade } from 'httpxy'

type UpgradeListener = (
  req: IncomingMessage,
  socket: Duplex,
  head: Buffer
) => void

/**
 * Bridge Penpot WebSocket upgrades through the /penpot HTTP proxy.
 *
 * Nuxt 4 dev calls `removeAllListeners('upgrade')` then registers its own
 * handler before the `listen` hook. A Vite `configureServer` upgrade hook is
 * wiped and never runs. Wrap the listeners registered so far and intercept
 * `/penpot/mcp/ws` + `/penpot/ws/notifications` before Nitro/Vite see them.
 */
export function attachPenpotWsProxyOnListen(
  server: Server,
  base: string,
  upstreamOrigin: string
) {
  const existing = server.listeners('upgrade') as UpgradeListener[]
  server.removeAllListeners('upgrade')

  server.on('upgrade', (req, socket, head) => {
    const url = req.url ?? ''
    if (!url.startsWith('/penpot/')) {
      for (const listener of existing) {
        listener.call(server, req, socket, head)
      }
      return
    }

    const savedUrl = req.url
    req.url = url.slice('/penpot'.length) || '/'
    req.headers.origin = upstreamOrigin

    proxyUpgrade(base, req, socket, head, {
      changeOrigin: true,
      secure: true
    }).catch(() => {
      try {
        socket.destroy()
      } catch {
        // ignore
      }
    }).finally(() => {
      req.url = savedUrl
    })
  })
}
