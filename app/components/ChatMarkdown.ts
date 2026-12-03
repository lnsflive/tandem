import highlight from '@comark/nuxt/plugins/highlight'

/**
 * Project-level Comark component used to render assistant Markdown in
 * `ChatConversation`. Comark's highlight plugin pre-registers a sensible
 * set of languages by default (TS/JS/Vue/JSON/shell/markdown/yaml) and
 * loads anything else on demand, which covers what the LLM emits.
 *
 * Use as <ChatMarkdown :markdown="..." :streaming="..." />
 */
export default defineComarkComponent({
  name: 'ChatMarkdown',
  plugins: [highlight()]
})
