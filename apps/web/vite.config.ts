import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';

// Vite copies public/ with fs.statSync, which follows symlinks and fails on a
// dangling Hostinger path. Recreate the live application-api link after the copy.
const APPLICATION_API_LINK_TARGET =
  '/home/u571670246/domains/etaxwala.in/public_html/application-api';

function preserveApplicationApiLink(): Plugin {
  let outDir = '';
  return {
    name: 'preserve-application-api-link',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const linkPath = path.join(outDir, 'application-api');
      fs.rmSync(linkPath, { recursive: true, force: true });
      fs.symlinkSync(APPLICATION_API_LINK_TARGET, linkPath);
    },
  };
}

export default defineConfig({
  plugins: [react(), preserveApplicationApiLink()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@etaxwala/types': path.resolve(__dirname, '../../packages/types/src'),
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://localhost:5001',
        changeOrigin: true,
      },
      '/v1': {
        target: process.env.VITE_API_URL || 'http://localhost:5001',
        changeOrigin: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-ui': ['lucide-react', 'clsx', 'tailwind-merge'],
          'vendor-socket': ['socket.io-client'],
        },
      },
    },
  },
});
