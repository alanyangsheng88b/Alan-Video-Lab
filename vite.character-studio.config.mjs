import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({
  base: '/',
  publicDir: false,
  build: {
    outDir: 'dist/character-studio',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        studio: resolve('apps/alan-character-studio/index.html'),
        examples: resolve('apps/alan-character-examples/index.html'),
        portable: resolve('apps/alan-character-examples/portable.html')
      }
    }
  }
});
