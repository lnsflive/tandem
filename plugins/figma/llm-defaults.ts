import { readFileSync } from 'node:fs'

/** Only an explicitly selected, non-secret deployment file can set shipped defaults. */
export function loadLlmDefaults(path?: string) {
  const defaults = { baseUrl: '', model: '', apiKey: '' }
  if (!path) return defaults

  const config: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (!config || typeof config !== 'object' || Array.isArray(config)
    || Object.keys(config).some(key => key !== 'baseUrl' && key !== 'model')) {
    throw new Error('Plugin defaults must contain only baseUrl and model; never include credentials.')
  }
  if ('baseUrl' in config) {
    if (typeof config.baseUrl !== 'string') throw new Error('baseUrl must be a string.')
    if (config.baseUrl) {
      const url = new URL(config.baseUrl)
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        throw new Error('baseUrl must be HTTP(S), without credentials, query parameters, or a fragment.')
      }
      defaults.baseUrl = url.href.replace(/\/$/, '')
    }
  }
  if ('model' in config) {
    if (typeof config.model !== 'string') throw new Error('model must be a string.')
    defaults.model = config.model
  }
  return defaults
}
