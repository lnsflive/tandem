# Tandem

Tandem is a Figma plugin that pairs an OpenAI-compatible model with the open
Figma file. Chat with the model, inspect the current selection, and let it run
Figma Plugin API actions to create or edit your design. You supply your own
provider, model, and API key.

![Tandem editing a Figma dashboard through a live model request](docs/screenshots/figma-demo-loop.gif)

The eight-second loop shows four captured stages: request, processing, changed
canvas, and result. Each still is held for two seconds. [Watch the short video](docs/videos/figma-demo.mp4).

The repository also contains a Penpot plugin and an optional Nuxt browser
companion. These share the project’s design-assistant approach but have their
own runtime and connection setup.

## Install the Figma plugin

```sh
corepack pnpm plugin:figma:install
corepack pnpm plugin:figma:build
```

In Figma Desktop, choose **Plugins → Development → Import plugin from manifest…**
and select `plugins/figma/manifest.json`. Open the plugin’s Settings, enter an
OpenAI-compatible base URL and model, and supply your API key if required.
Use **Test connection**, then send a design request.

Settings persist in Figma’s plugin storage. The API-key input is masked, and keys
are never embedded in the plugin distribution. Provider changes do not require a
rebuild. Your provider must permit browser requests, and its certificate must be
trusted by the operating system running Figma.

See the [Figma plugin guide](plugins/figma/README.md) for packaging and controls.

## Run the browser companion

```sh
corepack pnpm install
cp .env.example .env
# Set your model endpoint and design-tool connection in .env.
corepack pnpm dev
```

Open `http://localhost:3000` and configure your design-tool access token in
Settings. The companion uses Nuxt 4, Nuxt UI, and the Vercel AI SDK. Its server
configuration lives in `.env`; per-user threads and design-tool settings live in
browser storage. This is separate from the standalone Figma plugin’s settings.

| Command | Purpose |
| --- | --- |
| `pnpm build` | Build the browser companion for production. |
| `pnpm preview` | Preview its production build. |
| `pnpm lint` | Run ESLint. |
| `pnpm typecheck` | Check companion TypeScript types. |
| `pnpm test` | Run unit and integration tests. |
| `pnpm test:e2e` | Run browser tests. |

## Configuration and branding

Local `.env`, `mcp.json`, and `tandem.tokens.json` files are ignored by Git.
Committed examples provide generic defaults. Brand presets live in
`tandem.tokens.presets/`:

```sh
pnpm tokens:init
pnpm tokens:preset burgundy
pnpm tokens:build
```

The Figma plugin ships with blank provider settings by default, even when a local
`.env` exists. To distribute a preconfigured endpoint and model, select an explicit
non-secret JSON file using `TANDEM_FIGMA_DEFAULTS_FILE`. See
[private provisioning](docs/private-provisioning.md). API keys remain per-user.

The application source is shared across deployments. Organization-specific
configuration, certificates, and setup instructions belong in private provisioning
storage rather than a separate implementation.

## Other tools and documentation

- [Penpot plugin](plugins/penpot/README.md)
- [Implementation and architecture documentation](docs/README.md)
- [Shared source and private provisioning decision](docs/decisions/0003-shared-source-private-provisioning.md)

## Figma demo

These screenshots show a real Tandem session inside Figma, using a fictional
Focus dashboard. A live model inspects the file and changes purple accents to
emerald while preserving the layout and task-row backgrounds.

![Tandem and the completed emerald dashboard in Figma](docs/screenshots/figma-result.png)
![Selected dashboard before the theme edit](docs/screenshots/figma-context.png)
![Live theme request running in Tandem](docs/screenshots/figma-action.png)

[Watch the 8-second silent demo](docs/videos/figma-demo.mp4).
Idle time is removed with hard cuts; retained footage runs at its original speed.
Settings and credentials are not shown. The plugin’s literal
Markdown and Figma’s selection outline remain visible.

[Capture notes](docs/screenshots/figma-capture-notes.json) include file hashes and
provenance. The capture checkout revision does not independently identify the
existing development bundle that was running.

The earlier browser-companion captures remain in `docs/screenshots/chat.png`,
`commands.png`, and `settings.png`. Those use illustrative preloaded chat.
To refresh them, start the companion on port 3101 and run
`node scripts/capture-portfolio.mjs`.

## Cover artwork

[Project cover artwork and provenance](docs/cover-art/README.md). Gameplay and application screenshots remain separate from the illustrated cover.
