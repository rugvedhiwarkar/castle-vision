/**
 * Downloads Lichess's board images and piece sets.
 *
 *   node scripts/fetch-lichess-assets.ts
 *
 * Files come from the lichess-org/lila repository at a pinned commit, so every checkout
 * gets identical artwork. Licences are recorded per set in src/preferences/catalog.ts
 * (see also public/pieces/LICENSES.md). Sets whose licence does not allow
 * redistribution are downloaded for local use but git-ignored, keeping the repository
 * publishable.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const LILA_COMMIT = 'eb880c521ccbf5b7dc573f9f84ff061ba1724ccd'
const RAW = `https://raw.githubusercontent.com/lichess-org/lila/${LILA_COMMIT}/public`

/** Board id → image file in public/images/board (Lichess renames two of them). */
const BOARDS: Readonly<Record<string, string>> = {
  blue: 'blue.png',
  blue2: 'blue2.jpg',
  blue3: 'blue3.jpg',
  'blue-marble': 'blue-marble.jpg',
  canvas: 'canvas2.jpg',
  wood: 'wood.jpg',
  wood2: 'wood2.jpg',
  wood3: 'wood3.jpg',
  wood4: 'wood4.jpg',
  maple: 'maple.jpg',
  maple2: 'maple2.jpg',
  leather: 'leather.jpg',
  green: 'green.png',
  brown: 'brown.png',
  pink: 'pink-pyramid.png',
  marble: 'marble.jpg',
  'green-plastic': 'green-plastic.png',
  grey: 'grey.jpg',
  metal: 'metal.jpg',
  olive: 'olive.jpg',
  newspaper: 'svg/newspaper.svg',
  purple: 'purple.png',
  'purple-diag': 'purple-diag.png',
  ic: 'ic.png',
  horsey: 'horsey.jpg',
}

const PIECE_SETS = [
  'alpha',
  'anarcandy',
  'caliente',
  'california',
  'cardinal',
  'cburnett',
  'celtic',
  'chess7',
  'chessnut',
  'companion',
  'cooke',
  'disguised',
  'dubrovny',
  'fantasy',
  'firi',
  'fresca',
  'gioco',
  'governor',
  'horsey',
  'icpieces',
  'kiwen-suwi',
  'kosal',
  'leipzig',
  'letter',
  'maestro',
  'merida',
  'minimal-warmth',
  'monarchy',
  'mono',
  'mpchess',
  'papercut',
  'pirouetti',
  'pixel',
  'reillycraig',
  'rhosgfx',
  'riohacha',
  'shahi-ivory-brown',
  'shapes',
  'spatial',
  'staunty',
  'tatiana',
  'totoy',
  'xkcd',
] as const

/** Sets drawn as raster images rather than SVG. */
const WEBP_SETS = new Set(['monarchy'])
/** Sets with one drawing per piece type, used for both colours. */
const COLOURLESS_SETS = new Set(['mono'])

const PIECES = ['K', 'Q', 'R', 'B', 'N', 'P'] as const
const COLOURS = ['w', 'b'] as const

const ATTEMPTS = 4

async function fetchBytes(url: string, attempt = 1): Promise<Uint8Array> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
    if (response.status === 404) throw new Error(`Not found: ${url}`)
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
    return new Uint8Array(await response.arrayBuffer())
  } catch (error) {
    if (attempt >= ATTEMPTS || (error instanceof Error && error.message.startsWith('Not found'))) throw error
    // Back off before retrying a dropped or timed-out connection.
    await new Promise((done) => setTimeout(done, 1000 * 2 ** attempt))
    return fetchBytes(url, attempt + 1)
  }
}

/**
 * Some piece files in lila are git symlinks, which raw.githubusercontent.com serves as
 * the link target's path. Those are followed to the real file.
 */
async function fetchFile(url: string): Promise<Uint8Array> {
  const bytes = await fetchBytes(url)
  const text = bytes.byteLength < 200 ? new TextDecoder().decode(bytes).trim() : ''
  if (/^[\w./-]+\.(svg|png|webp|jpg)$/.test(text)) {
    return fetchBytes(new URL(text, url).href)
  }
  return bytes
}

async function save(path: string, bytes: Uint8Array) {
  const target = resolve(path)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, bytes)
}

/** Runs `tasks` with at most `limit` in flight. */
async function pool<T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>) {
  const queue = [...items]
  const workers = Array.from({ length: limit }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      // Each worker handles its share sequentially; `limit` of them run in parallel.
      // oxlint-disable-next-line no-await-in-loop
      await task(item)
    }
  })
  await Promise.all(workers)
}

interface Job {
  url: string
  path: string
}

const jobs: Job[] = []

for (const [id, file] of Object.entries(BOARDS)) {
  const extension = file.slice(file.lastIndexOf('.'))
  jobs.push({ url: `${RAW}/images/board/${file}`, path: `public/boards/${id}${extension}` })
  if (!file.endsWith('.svg')) {
    const thumbnail = file.replace(/(\.\w+)$/, '.thumbnail$1')
    jobs.push({ url: `${RAW}/images/board/${thumbnail}`, path: `public/boards/thumbnails/${id}${extension}` })
  }
}

for (const set of PIECE_SETS) {
  const extension = WEBP_SETS.has(set) ? 'webp' : 'svg'
  for (const colour of COLOURS) {
    for (const piece of PIECES) {
      const source = COLOURLESS_SETS.has(set) ? piece : `${colour}${piece}`
      jobs.push({
        url: `${RAW}/piece/${set}/${source}.${extension}`,
        path: `public/pieces/${set}/${colour}${piece}.${extension}`,
      })
    }
  }
}

console.log(`Downloading ${jobs.length} files from lichess-org/lila@${LILA_COMMIT.slice(0, 7)}…`)
let done = 0
await pool(jobs, 6, async (job) => {
  await save(job.path, await fetchFile(job.url))
  done++
  if (done % 100 === 0) console.log(`  ${done}/${jobs.length}`)
})
console.log(`Saved ${jobs.length} files to public/boards and public/pieces.`)
