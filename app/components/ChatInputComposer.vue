<script setup lang="ts">
import type { ChatStatus } from 'ai'
import {
  applyChatCommand,
  detectChatCommandTrigger,
  filterChatCommands,
  type ChatCommand,
  type ChatCommandTriggerState
} from '~/utils/chatCommands'

const props = defineProps<{
  modelValue: string
  status: ChatStatus
  placeholder?: string
  disabled?: boolean
  approveAll: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:approveAll': [value: boolean]
  'submit': []
  'stop': []
  'reload': []
}>()

const textareaRef = ref<HTMLTextAreaElement | null>(null)
const paletteOpen = ref(false)
const triggerState = ref<ChatCommandTriggerState | null>(null)
const highlightedIndex = ref(0)

const filteredCommands = computed(() => {
  if (!triggerState.value) return []
  return filterChatCommands(triggerState.value.trigger, triggerState.value.query)
})

watch(filteredCommands, (items) => {
  if (highlightedIndex.value >= items.length) {
    highlightedIndex.value = Math.max(0, items.length - 1)
  }
})

function syncTriggerState() {
  const el = textareaRef.value
  if (!el) {
    triggerState.value = null
    paletteOpen.value = false
    return
  }
  const next = detectChatCommandTrigger(props.modelValue, el.selectionStart ?? props.modelValue.length)
  triggerState.value = next
  paletteOpen.value = Boolean(next && filterChatCommands(next.trigger, next.query).length)
  highlightedIndex.value = 0
}

function updateValue(value: string) {
  emit('update:modelValue', value)
  nextTick(syncTriggerState)
}

function focusTextarea() {
  textareaRef.value?.focus()
}

function insertTrigger(trigger: '@' | '/') {
  const el = textareaRef.value
  const prefix = props.modelValue.length && !props.modelValue.endsWith(' ') ? ' ' : ''
  const next = `${props.modelValue}${prefix}${trigger}`
  updateValue(next)
  nextTick(() => {
    const pos = next.length
    el?.setSelectionRange(pos, pos)
    focusTextarea()
    syncTriggerState()
  })
}

function selectCommand(command: ChatCommand) {
  if (!triggerState.value) return
  const { nextValue, nextCursor } = applyChatCommand(props.modelValue, triggerState.value, command)
  emit('update:modelValue', nextValue)
  paletteOpen.value = false
  triggerState.value = null
  nextTick(() => {
    textareaRef.value?.setSelectionRange(nextCursor, nextCursor)
    focusTextarea()
  })
}

function closePalette() {
  paletteOpen.value = false
  triggerState.value = null
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Tab' && event.shiftKey) {
    event.preventDefault()
    emit('update:approveAll', !props.approveAll)
    return
  }

  if (paletteOpen.value && filteredCommands.value.length) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      highlightedIndex.value = (highlightedIndex.value + 1) % filteredCommands.value.length
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      highlightedIndex.value
        = (highlightedIndex.value - 1 + filteredCommands.value.length) % filteredCommands.value.length
      return
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      const cmd = filteredCommands.value[highlightedIndex.value]
      if (cmd) selectCommand(cmd)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      closePalette()
      return
    }
  }

  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    emit('submit')
  }
}

function onInput(event: Event) {
  updateValue((event.target as HTMLTextAreaElement).value)
}

function onClick() {
  syncTriggerState()
}

defineExpose({
  focus: focusTextarea,
  insertTrigger
})
</script>

<template>
  <div class="flex flex-col">
    <ChatInputToolbar
      :approve-all="approveAll"
      @update:approve-all="emit('update:approveAll', $event)"
      @insert-trigger="insertTrigger"
    />

    <div class="relative">
      <ChatCommandPalette
        v-if="paletteOpen && filteredCommands.length"
        :commands="filteredCommands"
        :highlighted-index="highlightedIndex"
        @select="selectCommand"
        @highlight="highlightedIndex = $event"
      />

      <div
        class="flex items-end gap-2 rounded-lg border border-default bg-default/50 p-2 focus-within:ring-2 focus-within:ring-primary/30"
      >
        <textarea
          ref="textareaRef"
          :value="modelValue"
          :placeholder="placeholder"
          :disabled="disabled"
          rows="2"
          class="min-h-11 max-h-40 flex-1 resize-none bg-transparent px-1 py-1 text-sm leading-6 outline-none placeholder:text-muted disabled:opacity-60"
          @input="onInput"
          @keydown="onKeydown"
          @click="onClick"
          @keyup="syncTriggerState"
        />

        <UChatPromptSubmit
          :status="status"
          @stop="emit('stop')"
          @reload="emit('reload')"
        />
      </div>
    </div>
  </div>
</template>
