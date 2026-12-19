/**
 * Downloads the Stockfish builds that analyse positions in the browser.
 *
 *   node scripts/fetch-stockfish.ts          the lite build (~1.9 MB), used by default
 *   node scripts/fetch-stockfish.ts --full   also the full-strength build (~99 MB)
 *
 * Stockfish.js (GPL-3.0) is Stockfish compiled to WebAssembly. The files come from a pinned
 * GitHub release and are verified against SHA-256 digests, so every checkout serves
 * byte-identical engines. They are kept out of git (see .gitignore). Keep the digests in
 * sync with src/features/analysis/engine/builds.ts.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const RELEASE = 'https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1'
const OUTPUT_DIR = resolve('public/engines')

interface EngineFile {
  name: string
  sha256: string
}

const LITE: readonly EngineFile[] = [
  {
    name: 'stockfish-19-lite-single.js',
    sha256: 'ccb130d7ff29408531c47d859a49f91d59d4f482d05a53eb1a3231a4f624c91a',
  },
  {
    name: 'stockfish-19-lite-single.wasm',
    sha256: 'ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de',
  },
]

const FULL: readonly EngineFile[] = [
  {
    name: 'stockfish-19-single.js',
    sha256: '8071dee87312f74805a859de933e1a1ef465579ab1a51fbd597388cdce9d444d',
  },
  {
    name: 'stockfish-19-single.wasm',
    sha256: '991bede2f253ebb08ff01fcc48270f4b9c8e66b12d5bd5f8d6f52eb3e3b3a740',
  },
]

const digest = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

async function isPresent(file: EngineFile): Promise<boolean> {
  try {
    return digest(await readFile(resolve(OUTPUT_DIR, file.name))) === file.sha256
  } catch {
    return false
  }
}

async function download(url: string): Promise<Uint8Array> {
  const response = await fetch(url)
  if (!response.ok || !response.body) throw new Error(`Download failed: HTTP ${response.status} for ${url}`)
  const total = Number(response.headers.get('content-length')) || 0
  const chunks: Uint8Array[] = []
  let received = 0
  let reported = -1
  for await (const chunk of response.body) {
    chunks.push(chunk)
    received += chunk.byteLength
    const percent = total ? Math.floor((received / total) * 100) : -1
    if (total > 10_000_000 && percent !== reported && percent % 10 === 0) {
      reported = percent
      console.log(`  ${percent}%`)
    }
  }
  return Buffer.concat(chunks)
}

async function fetchFile(file: EngineFile) {
  const target = resolve(OUTPUT_DIR, file.name)
  if (await isPresent(file)) {
    console.log(`${file.name} already present and verified.`)
    return
  }
  console.log(`Downloading ${file.name}…`)
  const bytes = await download(`${RELEASE}/${file.name}`)
  const actual = digest(bytes)
  if (actual !== file.sha256) {
    throw new Error(`Checksum mismatch for ${file.name}: expected ${file.sha256}, got ${actual}. Not saved.`)
  }
  // Write then rename, so an interrupted run never leaves a truncated engine behind.
  await writeFile(`${target}.partial`, bytes)
  await rename(`${target}.partial`, target)
  const size =
    bytes.byteLength < 1_048_576
      ? `${Math.ceil(bytes.byteLength / 1024)} KB`
      : `${(bytes.byteLength / 1_048_576).toFixed(1)} MB`
  console.log(`Saved ${size} to ${target}`)
}

const files = process.argv.includes('--full') ? [...LITE, ...FULL] : LITE
await mkdir(OUTPUT_DIR, { recursive: true })
for (const file of files) {
  // One file at a time keeps the progress output readable.
  // oxlint-disable-next-line no-await-in-loop
  await fetchFile(file)
}
