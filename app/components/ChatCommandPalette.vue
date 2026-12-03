<script setup lang="ts">
import type { ChatCommand } from '~/utils/chatCommands'

defineProps<{
  commands: ChatCommand[]
  highlightedIndex: number
}>()

const emit = defineEmits<{
  select: [command: ChatCommand]
  highlight: [index: number]
}>()
</script>

<template>
  <div
    class="absolute bottom-full left-0 z-20 mb-1 w-full max-w-[20rem] overflow-hidden rounded-lg border border-default bg-elevated shadow-lg"
    role="listbox"
    aria-label="Chat commands"
  >
    <p class="border-b border-default px-3 py-1.5 text-[10px] font-medium uppercase tracking-wide text-muted">
      Commands
    </p>
    <ul class="max-h-48 overflow-y-auto py-1">
      <li
        v-for="(command, index) in commands"
        :key="command.id"
        role="option"
        :aria-selected="index === highlightedIndex"
      >
        <button
          type="button"
          class="flex w-full items-start gap-2 px-3 py-2 text-left text-sm transition"
          :class="index === highlightedIndex ? 'bg-primary/10 text-highlighted' : 'hover:bg-elevated/80'"
          @mouseenter="emit('highlight', index)"
          @mousedown.prevent
          @click="emit('select', command)"
        >
          <UIcon
            :name="command.icon"
            class="mt-0.5 size-4 shrink-0 opacity-70"
          />
          <span class="min-w-0">
            <span class="font-medium">
              <span class="text-muted">{{ command.trigger }}</span>{{ command.label }}
            </span>
            <span class="mt-0.5 block text-xs text-muted">
              {{ command.description }}
            </span>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>
