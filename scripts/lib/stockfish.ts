/**
 * The app's own Stockfish.js build, run under Node for scripts that check chess content,
 * where Lichess has no cloud evaluation of a position.
 *
 * Stockfish.js finds its .wasm by its own file name, and the project's package.json makes
 * Node read .js files as ES modules, so a copy is kept as `.cache/engines/<name>.cjs`.
 */
import { spawn } from 'node:child_process'
import { copyFile, mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const BUILD = 'stockfish-19-lite-single'
const SOURCE_DIR = 'public/engines'
const COPY_DIR = '.cache/engines'

export interface EngineLine {
  /** The line's first move, in UCI. */
  move: string
  /** Score from the side to move: centipawns, or moves to mate (negative when being mated). */
  cp: number | null
  mate: number | null
}

export interface LocalEngine {
  /** The best `multiPv` lines from `fen`, best first, searched to `depth`. */
  analyse(fen: string, options: { depth: number; multiPv: number }): Promise<EngineLine[]>
  quit(): void
}

async function engineFile(): Promise<string> {
  const target = join(COPY_DIR, `${BUILD}.cjs`)
  const exists = await stat(target).then(
    () => true,
    () => false,
  )
  if (!exists) {
    await mkdir(COPY_DIR, { recursive: true })
    try {
      await copyFile(join(SOURCE_DIR, `${BUILD}.js`), target)
      await copyFile(join(SOURCE_DIR, `${BUILD}.wasm`), join(COPY_DIR, `${BUILD}.wasm`))
    } catch {
      throw new Error('Stockfish is missing. Run `npm run data:stockfish` first.')
    }
  }
  return target
}

/** Starts Stockfish; searches run one at a time. */
export async function startStockfish(): Promise<LocalEngine> {
  const child = spawn(process.execPath, [await engineFile()], { stdio: ['pipe', 'pipe', 'inherit'] })
  const lines = createInterface({ input: child.stdout })
  let onLine: ((line: string) => void) | null = null
  lines.on('line', (line) => onLine?.(line))
  const send = (command: string) => child.stdin.write(`${command}\n`)

  const waitFor = (done: (line: string) => boolean) =>
    new Promise<void>((resolve) => {
      onLine = (line) => {
        if (!done(line)) return
        onLine = null
        resolve()
      }
    })

  send('uci')
  await waitFor((line) => line === 'uciok')
  let queue = Promise.resolve()

  return {
    analyse(fen, { depth, multiPv }) {
      const result = queue.then(async () => {
        const best = new Map<number, EngineLine>()
        send(`setoption name MultiPV value ${multiPv}`)
        send(`position fen ${fen}`)
        const finished = waitFor((line) => {
          const info = /^info .*\bmultipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(line)
          if (info) {
            const value = Number(info[3])
            best.set(Number(info[1]), {
              move: info[4] ?? '',
              cp: info[2] === 'cp' ? value : null,
              mate: info[2] === 'mate' ? value : null,
            })
          }
          return line.startsWith('bestmove')
        })
        send(`go depth ${depth}`)
        await finished
        return [...best.entries()].toSorted(([a], [b]) => a - b).map(([, line]) => line)
      })
      queue = result.then(
        () => undefined,
        () => undefined,
      )
      return result
    },
    quit() {
      send('quit')
      child.stdin.end()
    },
  }
}
