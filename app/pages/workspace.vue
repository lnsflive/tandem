<script setup lang="ts">
import { parseWorkspaceQuery } from '~/utils/workspace'

const route = useRoute()
const { hydrateFromRoute } = useWorkspaceStore()

const workspace = computed(() => parseWorkspaceQuery(route.query as Record<string, unknown>))

watch(
  () => route.query,
  () => hydrateFromRoute(),
  { immediate: true, deep: true }
)
</script>

<template>
  <ChatConversation
    class="h-svh"
    :route-team-id="workspace.teamId"
    :route-project-id="workspace.projectId"
    :route-file-id="workspace.fileId"
    :route-page-id="workspace.pageId"
  />
</template>
