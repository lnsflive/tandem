// Same-origin reverse proxy for the embedded Penpot canvas.
// Matches `/penpot/<subpath>`; the bare `/penpot/` is handled by ./index.ts.
// Shared logic lives in server/utils/penpotProxy.ts.
export default defineEventHandler((event) => {
  const subpath = (event.context.params?.path as string | undefined) ?? ''
  return handlePenpotProxy(event, subpath)
})
