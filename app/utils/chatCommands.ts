export type ChatCommandTrigger = '@' | '/'

export interface ChatCommand {
  id: string
  trigger: ChatCommandTrigger
  label: string
  insert: string
  description: string
  icon: string
}

export const CHAT_COMMANDS: ChatCommand[] = [
  {
    id: 'selected-at',
    trigger: '@',
    label: 'selected',
    insert: '@selected',
    description: 'Insert the current canvas selection',
    icon: 'i-lucide-mouse-pointer-click'
  },
  {
    id: 'selected-slash',
    trigger: '/',
    label: 'selected',
    insert: '/selected',
    description: 'Insert the current canvas selection',
    icon: 'i-lucide-mouse-pointer-click'
  }
]

export interface ChatCommandTriggerState {
  trigger: ChatCommandTrigger
  query: string
  replaceStart: number
  replaceEnd: number
}

/** Detect an active @ or / command token immediately before the caret. */
export function detectChatCommandTrigger(
  value: string,
  cursor: number
): ChatCommandTriggerState | null {
  const before = value.slice(0, cursor)
  const match = before.match(/(?:^|\s)([@/])([\w-]*)$/)
  if (!match) return null

  const token = match[0]
  const leadingSpace = token.startsWith(' ') ? 1 : 0
  const replaceStart = cursor - token.length + leadingSpace

  return {
    trigger: match[1] as ChatCommandTrigger,
    query: match[2] ?? '',
    replaceStart,
    replaceEnd: cursor
  }
}

export function filterChatCommands(
  trigger: ChatCommandTrigger,
  query: string
): ChatCommand[] {
  const q = query.toLowerCase()
  return CHAT_COMMANDS.filter(
    cmd => cmd.trigger === trigger && cmd.label.toLowerCase().startsWith(q)
  )
}

export function applyChatCommand(
  value: string,
  state: ChatCommandTriggerState,
  command: ChatCommand
): { nextValue: string, nextCursor: number } {
  const nextValue
    = value.slice(0, state.replaceStart)
      + command.insert
      + ' '
      + value.slice(state.replaceEnd)
  const nextCursor = state.replaceStart + command.insert.length + 1
  return { nextValue, nextCursor }
}
