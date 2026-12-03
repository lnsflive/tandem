// Handles the bare `/penpot` and `/penpot/` requests.
// The iframe src is `/penpot/#/workspace?...`; the browser strips the hash and
// requests `/penpot/`, which the `[...path]` catch-all does NOT match. Without
// this route the request falls through to the Nuxt SPA and renders a 404
// ("Page not found"). Delegates to the shared proxy with an empty subpath so
// it serves Penpot's index.html.
export default defineEventHandler((event) => {
  return handlePenpotProxy(event, '')
})
