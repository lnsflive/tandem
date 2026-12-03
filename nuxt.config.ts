// https://nuxt.com/docs/api/configuration/nuxt-config
import { attachPenpotWsProxyOnListen } from './vite/penpot-ws-proxy'

const penpotBase = (process.env.DESIGN_TOOL_BASE_URL ?? process.env.PENPOT_BASE_URL ?? '').replace(/\/$/, '')
const penpotProxyEnabled = process.env.TANDEM_PENPOT_PROXY === '1' && Boolean(penpotBase)
const penpotUpstreamOrigin = penpotBase ? new URL(penpotBase).origin : ''

export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxt/ui', '@comark/nuxt'],

  ssr: false,

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  // NOTE: the `/penpot/**` proxy is handled by server/routes/penpot/[...path].ts
  // (not routeRules) so it can rewrite Penpot's hardcoded public URI + cookies.
  // WebSocket upgrades (/penpot/mcp/ws, /penpot/ws/notifications) are bridged in
  // the dev `listen` hook (vite/penpot-ws-proxy.ts) — see Nuxt 4 upgrade notes there.

  // Default to dark so Tandem matches the design tool's editor; the user can
  // still flip via the existing color-mode dropdown in the chat header.
  colorMode: {
    preference: 'dark',
    fallback: 'dark'
  },

  runtimeConfig: {
    public: {
      /** When set (e.g. `/penpot`), iframe loads Penpot same-origin via Nitro proxy. */
      penpotProxyPath: penpotProxyEnabled ? '/penpot' : ''
    }
  },

  compatibilityDate: '2025-01-15',

  hooks: {
    listen(server) {
      if (!penpotProxyEnabled) return
      attachPenpotWsProxyOnListen(server, penpotBase, penpotUpstreamOrigin)
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  }
})
