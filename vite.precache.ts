import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

/** The service worker's file name; it must sit at the root to control the whole app. */
export const SERVICE_WORKER = 'sw.js'

const PLACEHOLDER = '__PRECACHE_MANIFEST__'

/** Public files the installed app needs before anything else is used. */
const PUBLIC_FILES = ['manifest.webmanifest', 'favicon.svg', 'icons/icon-192.v2.png', 'icons/icon-512.v2.png']

/** Larger build files (the ONNX runtime, for one) are cached when first used instead. */
const MAX_PRECACHE_BYTES = 1_500_000

const sizeOf = (output: { type: string; code?: string; source?: string | Uint8Array }): number =>
  output.type === 'chunk' ? Buffer.byteLength(output.code ?? '') : (output.source?.length ?? 0)

/**
 * Writes this build's files and version into the service worker, so installing a build
 * caches exactly its code and a new build always brings a new worker.
 */
export function precacheManifest(): Plugin {
  return {
    name: 'castle-vision-precache',
    apply: 'build',
    generateBundle(_options, bundle) {
      const worker = bundle[SERVICE_WORKER]
      if (worker?.type !== 'chunk') return this.error(`${SERVICE_WORKER} was not built`)
      // The worker is loaded as a classic script, so it must stand alone.
      if (worker.imports.length > 0 || worker.dynamicImports.length > 0) {
        return this.error(`${SERVICE_WORKER} must not import other chunks: ${worker.imports.join(', ')}`)
      }
      if (!worker.code.includes(PLACEHOLDER)) return this.error(`${SERVICE_WORKER} lost its ${PLACEHOLDER}`)
      const files = Object.entries(bundle)
        .filter(
          ([name, output]) =>
            name !== SERVICE_WORKER && !name.endsWith('.map') && sizeOf(output) <= MAX_PRECACHE_BYTES,
        )
        .map(([name]) => name)
        .toSorted()
      const all = [...files, ...PUBLIC_FILES]
      // The worker's own code counts too, so a fix to it alone still makes a new version.
      const version = createHash('sha256')
        .update(all.join('\n'))
        .update(worker.code)
        .digest('hex')
        .slice(0, 12)
      worker.code = worker.code.replace(PLACEHOLDER, JSON.stringify({ version, files: all }))
    },
  }
}
