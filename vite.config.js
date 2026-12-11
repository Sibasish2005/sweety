import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'client')
    }
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          motion: ['gsap', 'lenis'],
          radix: ['@radix-ui/react-label', '@radix-ui/react-select', '@radix-ui/react-slot']
        }
      }
    }
  },
  server: {
    proxy: { '/api': `http://127.0.0.1:${process.env.PORT || 3000}` }
  }
});
