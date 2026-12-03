# Design examples

When generating Vue code for handoff:

```vue
<script setup lang="ts">
const items = ref([
  { id: '1', label: 'Dashboard' },
  { id: '2', label: 'Settings' }
])
</script>

<template>
  <UCard>
    <template #header>
      <h2 class="text-lg font-semibold">Navigation</h2>
    </template>
    <UButton
      v-for="item in items"
      :key="item.id"
      variant="ghost"
    >
      {{ item.label }}
    </UButton>
  </UCard>
</template>
```

Use dummy inline data only — no external API calls unless explicitly requested.
