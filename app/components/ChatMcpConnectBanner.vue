<script setup lang="ts">
defineProps<{
  tools?: string[]
  checking?: boolean
  /** True when Penpot is embedded same-origin via /penpot proxy. */
  proxied?: boolean
}>()

const emit = defineEmits<{
  recheck: []
  openSettings: []
}>()
</script>

<template>
  <div
    class="mx-2 mt-2 flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm"
    role="status"
  >
    <div class="flex items-start gap-2">
      <UIcon
        name="i-lucide-plug"
        class="mt-0.5 size-4 shrink-0 text-warning"
      />
      <div class="min-w-0 flex-1 space-y-2">
        <div>
          <p class="font-medium text-highlighted">
            Connect MCP in this canvas
          </p>
          <p class="mt-0.5 text-xs text-muted">
            The MCP server is reachable from Tandem, but Penpot only runs canvas edits in the
            <strong>active browser tab</strong> where you click Connect — use the editor on the right, not a separate Penpot window.
          </p>
        </div>

        <ol class="list-decimal space-y-1 pl-4 text-xs text-default">
          <li>
            <strong>Sign in to Penpot</strong> in the right-hand panel if you see a login screen
            (your access token in Settings does not log the iframe in). Optional:
            set <code class="text-[11px]">PENPOT_EMAIL</code> +
            <code class="text-[11px]">PENPOT_PASSWORD</code> in <code class="text-[11px]">.env</code> for auto-login.
          </li>
          <li>
            In Tandem <strong>Settings</strong>, confirm the <strong>MCP token</strong> matches
            Penpot → Profile → Integrations → MCP Server.
          </li>
          <li>Close other Penpot tabs and browsers (only one tab can own MCP).</li>
          <li>In the <strong>right-hand Penpot editor</strong>, open <strong>File → MCP Server → Connect</strong>.</li>
          <li v-if="proxied">
            Canvas is loaded same-origin via Tandem — no extra Penpot tab is required after Connect.
          </li>
          <li v-else>
            Optional: enable <code class="text-[11px]">TANDEM_PENPOT_PROXY=1</code> in <code class="text-[11px]">.env</code> so the iframe is same-origin (recommended).
          </li>
          <li>Header should switch to canvas sync active; then chat edits work.</li>
        </ol>

        <p
          v-if="tools?.length"
          class="text-[11px] text-muted"
        >
          Server tools: {{ tools.join(', ') }}
        </p>
      </div>
    </div>

    <div class="flex justify-end gap-2">
      <UButton
        label="Settings"
        color="neutral"
        variant="ghost"
        size="xs"
        @click="emit('openSettings')"
      />
      <UButton
        label="Check again"
        color="warning"
        variant="soft"
        size="xs"
        icon="i-lucide-refresh-cw"
        :loading="checking"
        @click="emit('recheck')"
      />
    </div>
  </div>
</template>
