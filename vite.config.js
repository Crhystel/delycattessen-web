import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  // El CI define VITE_BASE=/<repo>/ para publicar en GitHub Pages; en local queda '/'.
  base: process.env.VITE_BASE || '/',
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    setupFiles: ['./src/test/setup.js'],
    coverage: {
      provider: 'v8',
      reporters: ['text', 'lcov'],
      include: ['src/**'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/test/**', 'src/main.jsx', 'src/data/mockData.js'],
      // Measured 51.2 / 40.7 / 47.2 / 51.9; the gate sits 5 points below so it only fails on a real drop.
      thresholds: { statements: 46, branches: 35, functions: 42, lines: 46 },
    },
  },
})
