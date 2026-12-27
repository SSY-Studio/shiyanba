import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fs.realpathSync.native(path.dirname(fileURLToPath(import.meta.url)));

export default defineConfig({
  root: __dirname,
  publicDir: path.resolve(__dirname, 'public'),
  esbuild: {
    legalComments: 'none',
    pure: ['console.debug'],
  },
  resolve: {
    dedupe: ['three'],
    alias: [
      { find: '@shared', replacement: path.resolve(__dirname, '../shared') },
      { find: /^three$/, replacement: path.resolve(__dirname, 'node_modules/three/build/three.module.js') },
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname, '..')],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://127.0.0.1:3001',
        ws: true,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2020',
    minify: 'esbuild',
    cssMinify: 'esbuild',
    cssCodeSplit: true,
    assetsInlineLimit: 4096,
    modulePreload: { polyfill: false },
    reportCompressedSize: true,
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          const file = id.replaceAll('\\', '/');
          if (file.includes('/node_modules/three/')) return 'three';
          if (file.endsWith('/campus/playerCardViewer3D.js')) return 'player-viewer';
          if (/\/campus\/(playerProfiles|playerSkeleton3D|movesPlayer|lnsyMapData)\.js$/.test(file)) return 'player-rig';
          if (file.endsWith('/campus/ultimateProps3D.js') || file.endsWith('/campus/ultimateDirector3D.js')) return 'campus-ultimates';
          if (file.includes('/client/src/campus/')) return 'campus-3d';
          if (file.endsWith('/views/proDataWidgets.js')) return 'pro-analytics';
          if (file.endsWith('/views/classicView.js')) return 'view-classic';
          if (file.endsWith('/views/liveMatchView.js')) return 'view-live';
          if (file.endsWith('/views/prematchView.js')) return 'view-prematch';
          if (file.endsWith('/views/analyticsView.js')) return 'view-analytics';
          if (file.endsWith('/views/tacticsView.js')) return 'view-tactics';
          if (file.endsWith('/views/cardsView.js')) return 'view-cards';
          if (file.endsWith('/views/tradeView.js')) return 'view-trade';
          if (file.endsWith('/views/passView.js')) return 'view-pass';
          if (file.endsWith('/views/helpers.js')) return 'view-helpers';
        },
      },
    },
  },
});
