/**
 * Downloads the Syzygy endgame tablebases for 3 to 5 pieces and serves the course's share.
 *
 *   node scripts/fetch-tablebase.ts
 *
 * The full set (290 files, 939 MiB, the owner's go-ahead of 2026-11-14) goes to
 * `.cache/syzygy`, where scripts use it to generate and check course positions. The tables
 * the app reads (see `scripts/lib/syzygyFiles.ts`) are copied to `public/tablebase`. Both
 * are git-ignored. The files come from Lichess's mirror; each is checked against the SHA-256
 * list pinned in `scripts/data/syzygy-3-4-5.sha256`, so a rerun skips good files and
 * replaces damaged ones. The tables (by Ronald de Man) may be freely redistributed.
 */
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { copyFile, mkdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { COURSE_ENDINGS, materialClosure } from './lib/syzygyFiles.ts'

const MIRROR = 'https://tablebase.lichess.ovh/tables/standard'
const CHECKSUMS = join(import.meta.dirname, 'data/syzygy-3-4-5.sha256')
const STORE = resolve('.cache/syzygy')
const SERVED = resolve('public/tablebase')

interface TableFile {
  name: string
  sha256: string
}

async function readChecksums(): Promise<TableFile[]> {
  const text = await readFile(CHECKSUMS, 'utf8')
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [sha256, name] = line.trim().split(/\s+/)
      if (!sha256 || !name) throw new Error(`Bad checksum line: ${line}`)
      return { name, sha256 }
    })
}

const urlOf = (name: string): string => `${MIRROR}/3-4-5-${name.endsWith('.rtbw') ? 'wdl' : 'dtz'}/${name}`

async function fileDigest(path: string): Promise<string | null> {
  try {
    const hash = createHash('sha256')
    await pipeline(createReadStream(path), hash)
    return hash.digest('hex')
  } catch {
    return null
  }
}

/** Streams `name` to disk through the hash, so large tables are never held in memory. */
async function download({ name, sha256 }: TableFile): Promise<number> {
  const response = await fetch(urlOf(name))
  if (!response.ok || !response.body) throw new Error(`${name}: HTTP ${response.status}`)
  const target = join(STORE, name)
  const partial = `${target}.partial`
  const hash = createHash('sha256')
  const hashing = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      hash.update(chunk)
      done(null, chunk)
    },
  })
  await pipeline(Readable.fromWeb(response.body), hashing, createWriteStream(partial))
  const actual = hash.digest('hex')
  if (actual !== sha256) {
    await rm(partial, { force: true })
    throw new Error(`${name}: checksum mismatch (expected ${sha256}, got ${actual}); not saved`)
  }
  // Rename last, so an interrupted run never leaves a truncated table under its real name.
  await rename(partial, target)
  return (await stat(target)).size
}

const files = await readChecksums()
await mkdir(STORE, { recursive: true })
let downloadedBytes = 0
// Files are fetched one after another, to be gentle with the mirror and keep memory flat.
for (const [index, file] of files.entries()) {
  const progress = `[${index + 1}/${files.length}]`
  // oxlint-disable-next-line no-await-in-loop
  if ((await fileDigest(join(STORE, file.name))) === file.sha256) continue
  console.log(`${progress} ${file.name}`)
  // oxlint-disable-next-line no-await-in-loop
  downloadedBytes += await download(file)
}
console.log(
  `Tablebases verified in ${STORE} (${(downloadedBytes / 1_048_576).toFixed(0)} MiB downloaded now)`,
)

const served = materialClosure(COURSE_ENDINGS).flatMap((table) => [`${table}.rtbw`, `${table}.rtbz`])
await mkdir(SERVED, { recursive: true })
let servedBytes = 0
for (const name of served) {
  // oxlint-disable-next-line no-await-in-loop
  await copyFile(join(STORE, name), join(SERVED, name))
  // oxlint-disable-next-line no-await-in-loop
  servedBytes += (await stat(join(SERVED, name))).size
}
console.log(`Served ${served.length} files (${(servedBytes / 1_048_576).toFixed(0)} MiB) from ${SERVED}`)
