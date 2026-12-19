import { access, readdir, rm, stat } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import { COURSE_ENDINGS, materialClosure } from './scripts/lib/syzygyFiles.ts'
import { PIECE_SETS } from './src/preferences/catalog.ts'

/** Cloudflare Pages refuses files above 25 MiB; the shared build must fit. */
export const MAX_HOSTED_FILE_BYTES = 25 * 1024 * 1024

/**
 * Public files left out of a build shared with others. Piece sets licensed for personal use
 * only and the voice samples and comparisons must not leave this computer. Full-strength Stockfish (99 MB) is
 * over the host's file limit, so shared builds offer the lite engine only. The Maia model is
 * left out too when the build downloads it from elsewhere (`VITE_MAIA_URL`).
 */
export function privatePaths(env: Readonly<Record<string, string | undefined>>): string[] {
  return [
    ...PIECE_SETS.filter((set) => set.redistribution === 'restricted').map((set) => `pieces/${set.id}`),
    'voice-samples',
    'voice-compare',
    'engines/stockfish-19-single.js',
    'engines/stockfish-19-single.wasm',
    ...(env['VITE_MAIA_URL']?.trim() ? ['models'] : []),
  ]
}

/**
 * Downloaded data a shared build must carry. These files are git-ignored, so a build made where
 * they were never fetched would otherwise ship without endgames or analysis and still succeed.
 */
export function requiredPaths(env: Readonly<Record<string, string | undefined>>): string[] {
  return [
    ...materialClosure(COURSE_ENDINGS).flatMap((table) => [
      `tablebase/${table}.rtbw`,
      `tablebase/${table}.rtbz`,
    ]),
    'engines/stockfish-19-lite-single.js',
    'engines/stockfish-19-lite-single.wasm',
    ...(env['VITE_MAIA_URL']?.trim() ? [] : ['models/maia3.onnx']),
  ]
}

async function* filesIn(folder: string): AsyncGenerator<string> {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) yield* filesIn(path)
    else yield path
  }
}

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  )

/**
 * For a build shared with others (`VITE_SHARED_BUILD=true`): removes the private public files
 * Vite copied into the output, and fails if required data is missing or any file is too large
 * to host.
 */
export function sharedBuild(): Plugin {
  let config: ResolvedConfig
  return {
    name: 'castle-vision-shared-build',
    apply: (_userConfig, { command }) => command === 'build',
    configResolved(resolved) {
      config = resolved
    },
    async closeBundle() {
      if (config.env['VITE_SHARED_BUILD'] !== 'true') return
      const out = resolve(config.root, config.build.outDir)
      await Promise.all(
        privatePaths(config.env).map((path) => rm(join(out, path), { recursive: true, force: true })),
      )
      const required = requiredPaths(config.env)
      const present = await Promise.all(required.map((path) => exists(join(out, path))))
      const missing = required.filter((_, index) => !present[index])
      if (missing.length > 0) {
        throw new Error(
          `Missing data (fetch it with the npm run data:* scripts first): ${missing.join(', ')}`,
        )
      }
      const tooLarge: string[] = []
      for await (const file of filesIn(out)) {
        const { size } = await stat(file)
        if (size > MAX_HOSTED_FILE_BYTES)
          tooLarge.push(`${relative(out, file)} (${Math.round(size / 1e6)} MB)`)
      }
      if (tooLarge.length > 0) {
        throw new Error(`Too large to host (limit 25 MiB): ${tooLarge.join(', ')}`)
      }
      config.logger.info(`Shared build: left out ${privatePaths(config.env).join(', ')}.`)
    },
  }
}
