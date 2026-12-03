import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { compressionAssets } from './compression/build.mjs';
import { derivedPictures } from './derived-pictures/plugin.mjs';
import { campaignHeroCards } from './campaign-hero/plugin.mjs';

export default defineConfig({
  // derivedPictures: the avatars' round and square versions, drawn from their cut-outs (derived-pictures/).
  // campaignHeroCards: the campaign page's hero previews as the dashboard's cards, bundled for the page (campaign-hero/).
  plugins: [react(), compressionAssets(), derivedPictures(), campaignHeroCards()],

  // frontend/public/ is served verbatim — GSAP vendor files, proovd.css, and
  // proovd-motion.js must not be bundled or transformed (DNA §6.7).
  publicDir: 'public',

  build: {
    outDir: 'dist',
  },

  resolve: {
    alias: {
      '@proovd/shared': resolve(__dirname, '../shared/src/index.ts'),
    },
  },

  server: {
    port: 5173,
    // Compose publishes the test API on IPv4 loopback. Use the same address for API and health.
    proxy: {
      '/api': 'http://127.0.0.1:3000',
      '/healthz': 'http://127.0.0.1:3000',
    },
  },
});
