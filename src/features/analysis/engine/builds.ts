/**
 * The Stockfish.js 19.0.1 builds served from /engines (fetched by `npm run data:stockfish`).
 * Both are single-threaded: multi-threaded builds need a cross-origin-isolated page, which
 * would break the Lichess sign-in. Keep the digests in sync with scripts/fetch-stockfish.ts;
 * their prefixes version the URLs so browsers never mix an old script with a new engine.
 */

export type EngineBuildId = 'lite' | 'full'

export interface EngineBuild {
  id: EngineBuildId
  /** The worker script; it fetches the WebAssembly engine itself. */
  scriptUrl: string
  wasmUrl: string
  /** Size of the WebAssembly file, for download progress. */
  wasmBytes: number
  /** The command that fetches this build onto a developer's machine. */
  fetchCommand: string
}

const engineUrl = (file: string, sha256: string): string =>
  `${import.meta.env.BASE_URL}engines/${file}?v=${sha256.slice(0, 12)}`

export const ENGINE_BUILDS: Readonly<Record<EngineBuildId, EngineBuild>> = {
  /** A smaller network (~1.9 MB), still far stronger than any human; the default. */
  lite: {
    id: 'lite',
    scriptUrl: engineUrl(
      'stockfish-19-lite-single.js',
      'ccb130d7ff29408531c47d859a49f91d59d4f482d05a53eb1a3231a4f624c91a',
    ),
    wasmUrl: engineUrl(
      'stockfish-19-lite-single.wasm',
      'ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de',
    ),
    wasmBytes: 1_845_971,
    fetchCommand: 'npm run data:stockfish',
  },
  /** Full strength (~99 MB); downloaded only when chosen. */
  full: {
    id: 'full',
    scriptUrl: engineUrl(
      'stockfish-19-single.js',
      '8071dee87312f74805a859de933e1a1ef465579ab1a51fbd597388cdce9d444d',
    ),
    wasmUrl: engineUrl(
      'stockfish-19-single.wasm',
      '991bede2f253ebb08ff01fcc48270f4b9c8e66b12d5bd5f8d6f52eb3e3b3a740',
    ),
    wasmBytes: 99_169_054,
    fetchCommand: 'npm run data:stockfish -- --full',
  },
}
