import { loadTandemEnv } from './load-env'

loadTandemEnv()

export async function llmReachable(
  baseUrl = process.env.TANDEM_E2E_BASE_URL ?? 'http://localhost:3000'
): Promise<boolean> {
  try {
    const healthRes = await fetch(`${baseUrl.replace(/\/$/, '')}/api/health`, {
      signal: AbortSignal.timeout(5_000)
    })
    if (!healthRes.ok) return false
    const health = await healthRes.json() as { llm?: { baseUrl?: string | null, configured?: boolean } }
    if (!health.llm?.configured || !health.llm.baseUrl) return false

    const modelsUrl = `${health.llm.baseUrl.replace(/\/$/, '')}/models`
    const modelsRes = await fetch(modelsUrl, { signal: AbortSignal.timeout(5_000) })
    return modelsRes.ok
  } catch {
    return false
  }
}

export function llmSkipReason(baseUrl?: string): string {
  const url = process.env.OPENAI_BASE_URL ?? '(unset)'
  return `LLM not reachable at ${url}. Start your model server and set OPENAI_BASE_URL in .env (dev: ${baseUrl ?? 'http://localhost:3000'}).`
}
