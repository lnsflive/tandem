# Figma plugin

The standalone Figma plugin connects directly to an OpenAI-compatible model and
executes Figma Plugin API actions through its sandbox bridge. The optional Nuxt
companion is not required to run it.

- `plugins/figma/src/ui.ts` owns chat, settings, approvals, and connection tests.
- `plugins/figma/src/chat.ts` owns model requests and the tool-calling loop.
- `plugins/figma/src/code.ts` runs the sandbox bridge and persists settings.
- `plugins/figma/manifest.template.json` allows user-configured endpoints.
- `plugins/figma/llm-defaults.ts` loads explicitly selected non-secret build defaults.

The recorded desktop demo uses a fictional Focus dashboard. A live model reads the
selected design and changes its purple accents to emerald while preserving task
rows and layout. [Screenshots](../screenshots/figma-result.png), a
[8-second silent recording](../videos/figma-demo.mp4), and
[four-stage looping GIF](../screenshots/figma-demo-loop.gif), and
[capture provenance](../screenshots/figma-capture-notes.json) are included. The older
browser-companion images contain illustrative chat and are distinct from this demo.

See the [plugin guide](../../plugins/figma/README.md),
[private provisioning](../private-provisioning.md), and
[accepted shared-source decision](../decisions/0003-shared-source-private-provisioning.md).
