/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { securityHeadersFile, workerPolicyHash } from './vite.headers.ts'
import { pagePreviews } from './vite.previews.ts'
import { precacheManifest, SERVICE_WORKER } from './vite.precache.ts'
import { sharedBuild } from './vite.shared.ts'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

/**
 * Code that may be packed into the file every page shares. Two parts stay out: the service worker, which must be a
 * single file, and the app's start (index.html and main.tsx), which waits for the saved progress. Anything sharing a
 * file with the start would wait too, and what the start itself waits for could then never load.
 */
const packable = (id: string): boolean =>
  !/[\\/](?:index\.html|src[\\/](?:sw[\\/].*|main\.tsx))(?:\?.*)?$/.test(id)

export default defineConfig({
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(version) },
  plugins: [react(), precacheManifest(), sharedBuild(), securityHeadersFile(), pagePreviews()],
  worker: { plugins: () => [workerPolicyHash()] },
  build: {
    rolldownOptions: {
      input: { index: 'index.html', sw: 'src/sw/sw.ts' },
      output: {
        // The service worker keeps a fixed name at the root; everything else is content-hashed.
        entryFileNames: (chunk) => (chunk.name === 'sw' ? SERVICE_WORKER : 'assets/[name]-[hash].js'),
        codeSplitting: {
          // What every page needs, in one file: a first visit asks for a few files instead of a hundred. The rest stays
          // split by page. Merging that too puts files in circles, and pages then fail on values not set yet.
          groups: [{ name: 'app', test: packable, tags: ['$initial'] }],
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  css: {
    modules: {
      localsConvention: 'camelCaseOnly',
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'server/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
  },
})
