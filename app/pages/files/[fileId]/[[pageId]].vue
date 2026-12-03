<script setup lang="ts">
/**
 * Legacy /files/:id/:pageId? — redirect to canonical /workspace? query URL.
 */
import { buildWorkspacePath } from '~/utils/workspace'

const route = useRoute()

const fileId = computed(() => {
  const v = route.params.fileId
  return Array.isArray(v) ? v[0] : v
})

const pageId = computed(() => {
  const v = route.params.pageId
  if (!v) return null
  return (Array.isArray(v) ? v[0] : v) || null
})

await navigateTo(
  buildWorkspacePath({
    teamId: null,
    projectId: null,
    fileId: fileId.value ?? null,
    pageId: pageId.value
  })
  ?? { path: '/workspace', query: { 'file-id': fileId.value!, ...(pageId.value ? { 'page-id': pageId.value } : {}) } },
  { replace: true }
)
</script>

<template>
  <div />
</template>
