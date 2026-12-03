# Implementations — Chat & agent

Server-side chat pipeline, tool-call normalization, agent loop, approval gates.

| Status | Feature | Where it lives | Notes |
|---|---|---|---|
| ✅ | Chat per file (thread-keyed by file id) | `app/composables/useTandemChat.ts`, `app/composables/useChatStore.ts` | localStorage-backed; switching file swaps thread. |
| ✅ | Workspace context in every request | `server/utils/systemPrompt.ts`, `app/components/ChatConversation.vue` | Includes file/page/selection + canvas-plugin connection state. |
| ✅ | Managed agent preamble + policy pack loader | `server/utils/agent/resolveAgentContext.ts`, `server/utils/loadPolicyPack.ts` | `TANDEM_AGENT_PREAMBLE`, `TANDEM_POLICY_PACK_DIR`. |
| ✅ | Tandem action registry (model-facing names) | `server/utils/agent/tandemActions.ts` | `design_overview`, `design_api_info`, `design_execute_code`. Asset actions gated behind `TANDEM_ENABLE_ASSET_ACTIONS`. |
| ✅ | Penpot MCP tool policy + adapter mapping | `server/utils/agent/penpotMcpTools.ts`, `tandemActions.ts` | `design_*` → `high_level_overview` / `penpot_api_info` / `execute_code`. |
| ✅ | Figma adapter mapping | `server/utils/agent/figmaMcpTools.ts`, `tandemActions.ts` | `design_*` → `get_metadata` / `get_design_context` / `use_figma`. |
| ✅ | Native tool calling via Vercel AI SDK | `server/utils/agent/runTandemAgent.ts` | `generateText` with Tandem action tools, `stepCountIs(8)` cap. |
| ✅ | Inline tool-call fallback parsers | `server/utils/agent/parseInlineToolCalls.ts`, `server/utils/agent/normalizeToolCalls.ts`, `server/utils/mcp/xmlToolCalls.ts` | Handles native, JSON-fenced, Qwen XML, and `TOOL_CALL {} END_TOOL_CALL` delimiters. |
| ✅ | Residual tool-markup stripping | `server/utils/stripToolMarkup.ts` (re-exported from `app/utils/`) | Removes leaked `<tool_call>`, `TOOL_CALL`, partial fragments before render + export. |
| ✅ | Approval context resolver | `server/utils/agent/resolveApprovalContext.ts`, `server/utils/agent/approval.ts` | Default-on for editor actions; `TANDEM_REQUIRE_APPROVAL=1` forces gates. |
| ✅ | Per-request approve-all toggle (UI) | `app/composables/useTandemApprovalMode.ts`, `app/components/ChatInputToolbar.vue` | localStorage-backed; mirrors server `requireApproval` flag. |
| ✅ | One-shot inline approval flow | `app/composables/useTandemChat.ts` | Reads `x-tandem-pending-approvals`, retries with `approvedActions`. |
| ✅ | Synthesis prompt forbids tool markup | `server/api/sessions/[id]/chat.post.ts` | After tool execution, second `generateText` with anti-markup system. |
| ✅ | Penpot Plugin API examples in system prompt | `server/utils/systemPrompt.ts` | `resize(w,h)`, fills array, return-value pattern. Verified working against vLLM Qwen3-Coder. |
| ✅ | Copy conversation as plain text + OpenAI JSON | `app/utils/chatExport.ts`, `app/components/ChatConversation.vue` | Tool parts include input/output; markup stripped from text parts. |

## Tests

| Suite | File | Covers |
|---|---|---|
| `resolveApprovalContext` | `tests/unit/resolveApprovalContext.test.ts` | Default-on, opt-out, env-forced gate. |
| `tandemActions` | `tests/unit/tandemActions.test.ts` | Action mapping (penpot/figma), editor allowlist. |
| `normalizeToolCalls` | `tests/unit/normalizeToolCalls.test.ts` | Native, inline, XML, delimited paths. |
| `stripToolMarkup` | `tests/unit/stripToolMarkup.test.ts` | Complete blocks, partial fragments, XML. |
| `chatExport` | `tests/unit/chatExport.test.ts` | Plain + OpenAI JSON, tool parts, markup stripping. |
| Live chat tool calling | `tests/integration/chat-llm-tool-calling.test.ts` | Real LLM calls `design_overview` end-to-end. |
| Live chat canvas edit | `tests/integration/chat-canvas-edit.test.ts` | Real LLM calls `design_execute_code`, no markup leak, no pending approvals. |
| Live canvas ops | `tests/integration/canvas-ops.test.ts` | Direct `create-rectangle` / `read-context` against Penpot MCP plugin. |
