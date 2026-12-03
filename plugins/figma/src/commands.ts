export interface LocalCommandResult {
  handled: boolean
  message?: string
  clear?: boolean
  stop?: boolean
}

export const COMMAND_HELP = [
  '/help — show commands',
  '/selection — show the selection sent to the model',
  '/clear or /new — clear this chat',
  '/stop — cancel the active request',
  '/model — show the current endpoint and model'
].join('\n')

export function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/models\/?$/, '').replace(/\/$/, '')
}

export function commandName(input: string): string | null {
  const match = input.trim().match(/^\/([\w-]+)(?:\s|$)/)
  return match?.[1]?.toLowerCase() ?? null
}

export function summarizeSelection(selection: Array<{ name: string | null, type: string | null, id: string }>): string {
  if (!selection.length) return 'Nothing is selected.'
  return selection.map(node => `${node.name ?? node.type ?? 'node'} (${node.id})`).join('\n')
}
