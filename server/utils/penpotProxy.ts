import type { H3Event } from 'h3'

/**
 * Same-origin reverse proxy for the embedded Penpot canvas.
 *
 * Penpot's frontend hardcodes its backend in `/js/config.js`:
 *
 *   var penpotPublicURI = "https://penpot.jaimegonzalezjr.com";
 *
 * When the SPA is served from `localhost:3000/penpot`, that absolute URI makes
 * every `/api`, auth, and asset call go cross-origin → CORS-blocked (status 0)
 * → Penpot can't authenticate → the canvas never renders. We fix this by:
 *
 *   1. Rewriting `config.js` so `penpotPublicURI` points at the proxy origin
 *      (`http://localhost:3000/penpot`). Penpot joins paths onto that URI, so
 *      all calls become `localhost:3000/penpot/...` — same-origin.
 *   2. Proxying every `/penpot/**` request to the real host server-side (no
 *      CORS, no third-party cookies).
 *   3. Rewriting Set-Cookie `Domain` so Penpot's session cookie binds to the
 *      Tandem origin, and rewriting redirect `Location` headers back onto the
 *      proxy path.
 *
 * The iframe loads `/penpot/#/workspace?...`; the browser strips the hash and
 * requests the bare `/penpot/`. The catch-all route only matches
 * `/penpot/<subpath>`, so `server/routes/penpot/index.ts` covers the bare path
 * (subpath = '') and delegates here too.
 *
 * WebSocket upgrades (`/mcp/ws`, `/ws/notifications`) are bridged in the dev
 * `listen` hook via `vite/penpot-ws-proxy.ts` (Nuxt 4 clears Vite upgrade hooks).
 */
export function handlePenpotProxy(event: H3Event, subpath: string) {
  const base = (process.env.DESIGN_TOOL_BASE_URL ?? process.env.PENPOT_BASE_URL ?? '').replace(/\/$/, '')
  if (!base) {
    throw createError({ statusCode: 503, statusMessage: 'Penpot proxy not configured (DESIGN_TOOL_BASE_URL).' })
  }

  const reqUrl = getRequestURL(event)
  const target = `${base}/${subpath}${reqUrl.search}`
  const proxyOrigin = `${reqUrl.origin}/penpot`

  // 1. Rewrite the frontend config so the SPA stays same-origin.
  if (subpath === 'js/config.js') {
    return rewriteConfig(event, target, proxyOrigin)
  }

  // 2 + 3. Transparent proxy with cookie-domain + redirect rewriting.
  return proxyRequest(event, target, {
    cookieDomainRewrite: { '*': '' },
    onResponse(_evt, response) {
      const location = response.headers.get('location')
      if (location && location.startsWith(base)) {
        setResponseHeader(event, 'location', location.replace(base, proxyOrigin))
      }
    }
  })
}

async function rewriteConfig(event: H3Event, target: string, proxyOrigin: string) {
  const upstream = await fetch(target)
  const original = await upstream.text()
  // Penpot's config.js declares `penpotPublicURI` more than once; the LAST
  // declaration wins (var redeclaration). Replace EVERY occurrence (global
  // flag) or a trailing real-host declaration overrides the proxy origin and
  // all /api calls go cross-origin → CORS-blocked.
  const rewritten = original.replace(
    /var\s+penpotPublicURI\s*=\s*"[^"]*";/g,
    `var penpotPublicURI = ${JSON.stringify(proxyOrigin)};`
  )
  setResponseHeader(event, 'content-type', 'application/javascript; charset=utf-8')
  setResponseHeader(event, 'cache-control', 'no-store')
  return rewritten
}
