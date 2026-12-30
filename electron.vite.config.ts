import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {
    build: {
      emptyOutDir: false,
      rollupOptions: {
        input: { index: 'src/main/index.ts', 'recognition-worker': 'src/main/recognition-worker.ts' },
        output: { chunkFileNames: 'chunks/[name].js' }
      }
    }
  },
  preload: { build: { rollupOptions: { input: 'src/preload.ts' } } },
  renderer: {
    build: {
      assetsInlineLimit: 0,
      emptyOutDir: false,
      // The renderer loads from the installed bundle, with no shared web cache.
      rollupOptions: { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } }
    }
  }
})
