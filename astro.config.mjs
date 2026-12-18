import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

const backend = process.env.FEST_BAZAAR_API_ORIGIN || 'http://127.0.0.1:3000';
const proxy = { '/api': { target: backend, changeOrigin: true } };

export default defineConfig({
  integrations: [react()],
  devToolbar: { enabled: false },
  publicDir: './static',
  outDir: './public',
  build: { assets: 'assets' },
  vite: {
    server: { proxy },
    preview: { proxy },
  },
});
