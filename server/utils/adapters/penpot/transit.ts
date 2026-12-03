/**
 * transit+json (subset) encoder/decoder for Penpot's RPC API. Penpot
 * speaks transit on the wire — JSON-shaped, but with `~:` keyword keys,
 * `~u<uuid>` / `~m<millis>` tagged scalars, `^N` cache references,
 * and `["~#tag", body]` tagged values.
 *
 * We hand-roll the slice we use rather than pulling in `transit-js`
 * (no maintained ESM build).
 */

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function camelToKebab(s: string): string {
  return s.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)
}

export function toTransit(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(toTransit)
  }
  if (isPlainObject(value)) {
    // transit map is encoded as ["^ ", k1, v1, k2, v2, ...]
    const flat: unknown[] = ['^ ']
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue
      const transitKey = k.startsWith('~:') ? k : `~:${camelToKebab(k)}`
      flat.push(transitKey, toTransit(v))
    }
    return flat
  }
  return value
}

function kebabToCamel(s: string): string {
  return s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
}

function decodeKey(k: string): string {
  if (k.startsWith('~:')) return kebabToCamel(k.slice(2))
  if (k.startsWith('~u')) return k.slice(2)
  if (k.startsWith('~m')) return k.slice(2)
  // Plain string keys (UUIDs, etc.) pass through untouched.
  return k
}

// Transit cache base (https://github.com/cognitect/transit-format#cache-codes).
const TRANSIT_BASE = 44
const TRANSIT_START = 48 // '0' — cache codes we observe start at ASCII '0'

function transitCacheIndex(code: string): number {
  if (code.length === 2) {
    return code.charCodeAt(1) - TRANSIT_START
  }
  if (code.length === 3) {
    const hi = code.charCodeAt(1) - TRANSIT_START
    const lo = code.charCodeAt(2) - TRANSIT_START
    return hi * TRANSIT_BASE + lo
  }
  return -1
}

function decodeValue(v: unknown, cache: string[]): unknown {
  if (typeof v === 'string') {
    if (v.startsWith('~u')) return v.slice(2)
    if (v.startsWith('~m')) return Number(v.slice(2))
    if (v.startsWith('~:')) return v.slice(2)
    if (v.length >= 2 && v[0] === '^' && v !== '^ ') {
      const idx = transitCacheIndex(v)
      return cache[idx] ?? v
    }
    return v
  }
  if (Array.isArray(v)) {
    // Transit map: ["^ ", k1, v1, k2, v2, ...]
    if (v[0] === '^ ') {
      const out: Record<string, unknown> = {}
      for (let i = 1; i < v.length; i += 2) {
        const rawKey = v[i]
        let keyString: string
        if (typeof rawKey === 'string' && rawKey.length >= 2 && rawKey[0] === '^' && rawKey !== '^ ') {
          const idx = transitCacheIndex(rawKey)
          keyString = cache[idx] ?? rawKey
        } else if (typeof rawKey === 'string') {
          keyString = rawKey
          cache.push(rawKey)
        } else {
          keyString = String(rawKey)
        }
        out[decodeKey(keyString)] = decodeValue(v[i + 1], cache)
      }
      return out
    }
    // Tagged value: ["~#tag", body]. Return the decoded body so callers
    // can read fields off it like any object.
    if (typeof v[0] === 'string' && v[0].startsWith('~#') && v.length === 2) {
      return decodeValue(v[1], cache)
    }
    return v.map(item => decodeValue(item, cache))
  }
  return v
}

export function fromTransit<T = unknown>(text: string): T {
  if (!text) return undefined as unknown as T
  const raw = JSON.parse(text)
  const cache: string[] = []
  return decodeValue(raw, cache) as T
}
