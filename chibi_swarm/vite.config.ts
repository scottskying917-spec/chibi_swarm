import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const root = import.meta.dirname;

export default defineConfig({
  root: resolve(root, 'src/renderer'),
  publicDir: resolve(root, 'assets'),
  base: './',
  plugins: [react()],
  build: { outDir: resolve(root, 'dist/renderer'), emptyOutDir: true, chunkSizeWarningLimit: 1500, license: { fileName: 'licences.json' } },
});
