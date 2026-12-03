import http from 'node:http'
import https from 'node:https'

export interface NodeFetchInit {
  method?: string
  headers?: Record<string, string>
  body?: string
}

export interface NodeFetchResponse {
  status: number
  headers: Record<string, string>
  text: () => Promise<string>
}

/** Outbound HTTP for design-tool adapters, using normal Node TLS validation. */
export async function nodeFetch(url: string, init: NodeFetchInit): Promise<NodeFetchResponse> {
  const u = new URL(url)
  const isHttps = u.protocol === 'https:'
  const lib = isHttps ? https : http

  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        method: init.method ?? 'GET',
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || (isHttps ? 443 : 80),
        path: `${u.pathname}${u.search}`,
        headers: init.headers
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', c => chunks.push(c))
        res.on('end', () => {
          const headers: Record<string, string> = {}
          for (const [k, v] of Object.entries(res.headers)) {
            if (Array.isArray(v)) headers[k] = v.join(', ')
            else if (v != null) headers[k] = String(v)
          }
          const buffer = Buffer.concat(chunks)
          resolve({
            status: res.statusCode ?? 0,
            headers,
            text: async () => buffer.toString('utf8')
          })
        })
        res.on('error', reject)
      }
    )
    req.on('error', reject)
    if (init.body) req.write(init.body)
    req.end()
  })
}
