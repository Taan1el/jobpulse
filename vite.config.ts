import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { localFirstBuild } from './localBuild.ts'

// The "pages" mode (used by `npm run build:pages`) builds for
// https://taan1el.github.io/jobpulse/, so assets must resolve under that
// subpath. Every other mode serves from the domain root.
// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/jobpulse/' : '/',
  plugins: [
    react(),
    ...(mode === 'pages'
      ? [
          localFirstBuild({
            base: '/jobpulse/',
            id: 'signaldesk',
            name: 'SignalDesk',
            description: 'Rank the signals in your own notes. Everything stays in this browser.',
          }),
        ]
      : []),
  ],
  // The Pages build allows fonts only as files of its own, never as data URLs.
  build: { assetsInlineLimit: mode === 'pages' ? 0 : undefined },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
}))
