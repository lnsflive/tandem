import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { loadLlmDefaults } from './llm-defaults'

/** UI IIFE bundle — no ES modules (cleaner inside Figma's sandboxed iframe). */
export default defineConfig({
  define: {
    __TANDEM_LLM_DEFAULTS__: JSON.stringify(loadLlmDefaults(process.env.TANDEM_FIGMA_DEFAULTS_FILE))
  },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/ui.ts'),
      name: 'TandemUI',
      formats: ['iife'],
      fileName: () => 'ui.js',
      cssFileName: 'style'
    },
    rollupOptions: {
      output: {
        assetFileNames: '[name][extname]'
      }
    }
  }
})
