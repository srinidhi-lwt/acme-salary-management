/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the Rails API runs on :3000; the dev server forwards
// /api calls to it so the browser only ever talks to one address,
// exactly as in production where Rails serves the built app. API_TARGET
// points it at another API, e.g. one running on a copy of the data.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': process.env.API_TARGET ?? 'http://localhost:3000',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
