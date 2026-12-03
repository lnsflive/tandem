import { defineConfig } from 'vite'
import { resolve } from 'node:path'

/**
 * Penpot plugin build — produces `manifest.json`, `plugin.js`, and `index.html`
 * at the same origin so Penpot can load the plugin by URL. Layout follows the
 * official guide: docs/reference/penpot-plugin-create-a-plugin.md
 */
export default defineConfig({
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        plugin: resolve(__dirname, 'src/plugin.ts'),
        index: resolve(__dirname, 'index.html')
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name][extname]'
      }
    }
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    cors: true
  },
  server: {
    host: '127.0.0.1',
    port: 4173,
    cors: true
  }
})
