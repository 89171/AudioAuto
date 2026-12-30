import { defineConfig } from 'vite'

export default defineConfig({
  root: 'site',
  base: './',
  cacheDir: '../node_modules/.vite-site',
  build: { emptyOutDir: false }
})
