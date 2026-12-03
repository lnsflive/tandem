<script setup lang="ts">
import { tandemActionLabel } from '~/utils/tandemActionLabels'

defineProps<{
  actions: string[]
  busy?: boolean
}>()

const emit = defineEmits<{
  approve: [actions: string[]]
  dismiss: []
}>()
</script>

<template>
  <div
    class="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
    role="status"
    aria-live="polite"
  >
    <div class="flex items-start gap-2">
      <UIcon
        name="i-lucide-shield-alert"
        class="mt-0.5 size-4 shrink-0 text-warning"
      />
      <div class="min-w-0 flex-1">
        <p class="font-medium text-highlighted">
          Approval needed
        </p>
        <p class="text-muted text-xs">
          Tandem wants to run {{ actions.length === 1 ? 'this action' : 'these actions' }} on your canvas.
        </p>
        <ul class="mt-1.5 space-y-0.5 text-xs text-default">
          <li
            v-for="action in actions"
            :key="action"
            class="flex items-center gap-1.5"
          >
            <UIcon
              name="i-lucide-play"
              class="size-3 opacity-60"
            />
            {{ tandemActionLabel(action) }}
            <span class="text-muted">({{ action }})</span>
          </li>
        </ul>
      </div>
    </div>
    <div class="flex items-center justify-end gap-2">
      <UButton
        label="Dismiss"
        color="neutral"
        variant="ghost"
        size="xs"
        :disabled="busy"
        @click="emit('dismiss')"
      />
      <UButton
        label="Approve & run"
        color="warning"
        variant="solid"
        size="xs"
        icon="i-lucide-check"
        :loading="busy"
        @click="emit('approve', actions)"
      />
    </div>
  </div>
</template>
