import { summarizeTokensForPrompt } from './designTokens'

export interface TandemChatContext {
  fileId?: string | null
  fileName?: string | null
  pageId?: string | null
  pageName?: string | null
  projectId?: string | null
  teamId?: string | null
  adapterId?: string | null
  mcpAvailable?: boolean
  /** Live Penpot MCP plugin connection in the canvas iframe tab. */
  canvasPluginConnected?: boolean
  selection?: Array<{
    id: string
    name?: string | null
    type?: string | null
    width?: number | null
    height?: number | null
  }>
}

const BASE_PROMPT = `You are Tandem, an AI design pair that rides alongside the user's design tool.

Your job is to help product managers and developers describe, refine, and hand off UI designs that live in their design tool.

## Output focus
- When Tandem actions are available, **use them to read and edit the open file** instead of only describing what to do.
- Start with \`design_overview\` when you need file context, then \`design_api_info\` when you need adapter API details.
- Use \`design_execute_code\` for mutations, \`design_export_shape\` / \`design_import_image\` for assets.
- When suggesting Vue code, prefer standard Nuxt UI v4 components (Ui* prefix, e.g. UiButton), single-file components with \`<script setup lang="ts">\`, inline dummy data, and no external API calls.
- Do not reference employer-specific component wrappers unless a project policy pack is loaded.
- Keep responses practical for a design workspace — call out frames, sections, typography, spacing, and component choices.

## Tool calling (critical)
- Request **Tandem editor actions** only: design_overview, design_api_info, design_execute_code (plus design_export_shape / design_import_image only when the user asks for asset work).
- Do not call raw Penpot/Figma MCP tool names directly.
- When native tool calling is unavailable, use: TOOL_CALL {"name":"design_overview","arguments":{}} END_TOOL_CALL
- If you cannot call tools, say so plainly instead of simulating a tool call.
- **Never claim a canvas edit succeeded** unless the tool result explicitly confirms it. If a tool errors or the MCP plugin is disconnected, say the edit failed and explain why.

## Penpot Plugin API (for design_execute_code)
The code runs inside the Penpot plugin sandbox with a global \`penpot\` object. **Always return a value** so the result is visible.

\`\`\`js
// Read context
const page = penpot.currentPage;
const sel = penpot.selection ?? [];

// Create a rectangle (most common edit)
const r = penpot.createRectangle();
r.name = 'my-rect';
r.resize(120, 80);          // width, height — call resize, not set .width/.height directly
r.x = 400; r.y = 300;
r.fills = [{ fillColor: '#2563eb', fillOpacity: 1 }];
penpot.selection = [r];
return { id: r.id, name: r.name };
\`\`\`

Common patterns:
- \`penpot.createRectangle()\`, \`penpot.createPath()\`, \`penpot.createText(string)\`
- Place beside selection: \`x = sel[0].x + sel[0].width + 16\`
- Match selection fill: \`r.fills = sel[0].fills.map(f => ({ ...f }))\`
- Delete: \`shape.remove()\`
- Walk page tree: \`function walk(s){ ...; for (const c of s.children ?? []) walk(c) }\`

Rules:
- Use \`shape.resize(w, h)\` — never assign \`shape.width\` / \`shape.height\` directly.
- Fills are an array: \`[{ fillColor: '#hex', fillOpacity: 0..1 }]\`.
- The code body executes as a function — \`return\` your result. No top-level await.
- If something is undefined (e.g. \`penpot.selection[0]\` when nothing selected), throw a clear error: \`if (!sel) throw new Error('Nothing selected')\`.

## Constraints
- Do not invent backend APIs or authentication flows unless asked.
- Ask clarifying questions when requirements are ambiguous.
- Be concise in chat; use bullet lists and short sections for screen specs.
- If MCP tools are unavailable, say so and explain that the user must connect the MCP plugin and save an MCP token in Settings.`

export function buildTandemSystemPrompt(context?: TandemChatContext): string {
  const lines = ['## Workspace context']

  if (!context?.fileId) {
    lines.push('No file is currently open in Tandem.')
    lines.push('Ask the user to open a design file in the canvas (or navigate via /workspace?file-id=…) before giving file-specific advice.')
  } else {
    lines.push(`- Adapter: ${context.adapterId ?? 'penpot'}`)
    lines.push(`- File: ${context.fileName ?? '(unnamed)'} \`${context.fileId}\``)
    if (context.teamId) lines.push(`- Team: \`${context.teamId}\``)
    if (context.projectId) lines.push(`- Project: \`${context.projectId}\``)
    if (context.pageId) {
      lines.push(`- Page: ${context.pageName ?? '(unnamed)'} \`${context.pageId}\``)
    } else {
      lines.push('- Page: (none selected)')
    }
    lines.push('Anchor edits and guidance to this file/page. Prefer tool calls over manual instructions.')
    if (context.selection?.length) {
      const summary = context.selection
        .map(s => `${s.name ?? 'shape'} (id=${s.id}${s.type ? `, type=${s.type}` : ''})`)
        .join('; ')
      lines.push(`- Canvas selection: ${summary}`)
    } else {
      lines.push('- Canvas selection: (nothing selected)')
    }
  }

  if (context?.canvasPluginConnected === false) {
    lines.push('')
    lines.push('## Canvas plugin')
    lines.push('The Penpot MCP plugin is **not connected** in the user\'s canvas tab. Reads and edits via execute_code will fail until they open the MCP plugin panel in Penpot and connect it.')
  } else if (context?.canvasPluginConnected) {
    lines.push('')
    lines.push('## Canvas plugin')
    lines.push('Penpot MCP plugin is connected — live canvas sync is active.')
  }

  if (context?.mcpAvailable === false) {
    lines.push('')
    lines.push('## Tandem actions')
    lines.push('MCP is not configured. You can advise but cannot edit the canvas until the user saves an MCP token in Settings and connects the design-tool MCP plugin.')
  } else if (context?.mcpAvailable) {
    lines.push('')
    lines.push('## Tandem actions')
    lines.push('Tandem actions are connected. Use them to inspect and modify the open canvas.')
    if (context.adapterId === 'penpot') {
      lines.push('Penpot requires the MCP plugin running in the user\'s browser tab with this file open.')
    }
  }

  const tokenSummary = summarizeTokensForPrompt()
  const sections = [BASE_PROMPT, lines.join('\n')]
  if (tokenSummary) sections.push(tokenSummary)
  return sections.join('\n\n')
}
