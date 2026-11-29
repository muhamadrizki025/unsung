import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => ({
  base: './', // Forge Custom UI serves assets from a relative path
  plugins: [react()],
  resolve: {
    alias: mode === 'harness' ? { '@forge/bridge': fileURLToPath(new URL('./src/dev/bridgeMock.ts', import.meta.url)) } : {},
  },
  server: { fs: { allow: ['../..'] } },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false, chunkSizeWarningLimit: 900 },
}));
