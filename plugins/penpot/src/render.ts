import type { ContextSnapshot } from './ui'

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system' | 'error'
  content: string
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function renderMessage(message: ChatMessage): string {
  const role = message.role === 'user' ? 'You' : message.role === 'assistant' ? 'Tandem' : message.role
  return `<div class="role">${role}</div>${escapeHtml(message.content)}`
}

export function renderContext(ctx: ContextSnapshot): string {
  if (!ctx.fileId) return '<span>No file open.</span>'
  const sel = ctx.selection.length
    ? `${ctx.selection.length} selected — ${ctx.selection.map(s => s.name ?? s.type ?? 'shape').join(', ')}`
    : 'nothing selected'
  return `
    <strong>${escapeHtml(ctx.fileName ?? '(unnamed)')}</strong>
    · ${escapeHtml(ctx.pageName ?? '(no page)')}
    · ${escapeHtml(sel)}
  `
}
