/**
 * Nuxt UI v4 runtime theme. We mirror Penpot's workspace look:
 *   - emerald primary    (matches Penpot's green accent)
 *   - zinc neutral       (near-black surfaces alongside the iframe)
 *
 * The default color mode is forced to `dark` so Tandem sits next to
 * Penpot's dark editor without a jarring light flash.
 */
export default defineAppConfig({
  ui: {
    colors: {
      primary: 'emerald',
      neutral: 'zinc'
    }
  }
})
