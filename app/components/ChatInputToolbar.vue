<script setup lang="ts">
const approveAll = defineModel<boolean>('approveAll', { required: true })

const emit = defineEmits<{
  insertTrigger: [trigger: '@' | '/']
}>()
</script>

<template>
  <div class="flex items-center justify-between gap-2 px-1 pb-1">
    <div class="flex items-center gap-1">
      <UButton
        label="@"
        color="neutral"
        variant="ghost"
        size="xs"
        aria-label="Insert mention menu"
        @click="emit('insertTrigger', '@')"
      />
      <UButton
        label="/"
        color="neutral"
        variant="ghost"
        size="xs"
        aria-label="Insert slash command menu"
        @click="emit('insertTrigger', '/')"
      />
      <span class="hidden text-xs text-muted sm:inline">
        Type @ or / for commands
      </span>
    </div>

    <button
      type="button"
      class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition"
      :class="approveAll
        ? 'bg-primary/15 text-primary ring-1 ring-primary/30'
        : 'text-muted hover:bg-elevated/80 hover:text-default'"
      :aria-pressed="approveAll"
      title="Shift+Tab to toggle approve-all mode"
      @click="approveAll = !approveAll"
    >
      <UIcon
        :name="approveAll ? 'i-lucide-shield-off' : 'i-lucide-shield-check'"
        class="size-3.5"
      />
      <span>{{ approveAll ? 'Approve all' : 'Ask to approve' }}</span>
      <kbd class="hidden rounded border border-default/60 px-1 py-px font-mono text-[10px] opacity-70 lg:inline">
        ⇧Tab
      </kbd>
    </button>
  </div>
</template>
