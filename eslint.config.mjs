// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

/**
 * Vendored / external code Tandem doesn't own:
 * - `plugins/**`        — self-contained plugin projects with their own
 *                         lint configs.
 * - `.cursor/**`        — local editor content outside the application.
 * - `tandem.tokens*`    — JSON data files; no JS lint applies.
 */
export default withNuxt({
  ignores: [
    'plugins/**',
    '.cursor/**',
    'tandem.tokens.presets/**',
    'tandem.tokens*.json'
  ]
})
