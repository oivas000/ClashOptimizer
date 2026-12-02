import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';
import tailwindcss from '@tailwindcss/vite';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';

export default defineConfig({
  base: '/',
  plugins: [
    tailwindcss(),
    solidPlugin(),
    wasm(),
    topLevelAwait(),
  ],
  server: {
    port: 5173,
  },
  build: {
    target: 'esnext',
  },
});
