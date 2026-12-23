/** Finding and running ffmpeg, which the video scripts use to encode and assemble. */
import { spawn } from 'node:child_process'
import { readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseSilences } from './captions.ts'
import { exists } from './voiceApp.ts'

/** Where `winget install Gyan.FFmpeg` puts it; its shim folder is not always on PATH. */
const WINGET_PACKAGES = join(homedir(), 'AppData/Local/Microsoft/WinGet/Packages')

async function onPath(command: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, ['-version'], { stdio: 'ignore' })
    child.on('error', () => resolve(false))
    child.on('exit', (code) => resolve(code === 0))
  })
}

/** ffmpeg from FFMPEG, PATH or winget's package folder. */
export async function findFfmpeg(): Promise<string> {
  const named = process.env['FFMPEG']
  if (named) return named
  if (await onPath('ffmpeg')) return 'ffmpeg'
  const packages = await readdir(WINGET_PACKAGES).catch(() => [])
  for (const name of packages.filter((entry) => entry.startsWith('Gyan.FFmpeg'))) {
    // oxlint-disable-next-line no-await-in-loop -- one or two folders
    const builds = await readdir(join(WINGET_PACKAGES, name)).catch(() => [])
    for (const build of builds) {
      const candidate = join(WINGET_PACKAGES, name, build, 'bin', 'ffmpeg.exe')
      // oxlint-disable-next-line no-await-in-loop -- one or two folders
      if (await exists(candidate)) return candidate
    }
  }
  throw new Error('ffmpeg was not found. Install it with: winget install --id Gyan.FFmpeg -e')
}

/** The pauses in a sound file: stretches quieter than -35 dB for at least `minSeconds`. */
export async function detectSilences(ffmpeg: string, file: string, seconds: number, minSeconds = 0.18) {
  const log = await new Promise<string>((resolve, reject) => {
    const child = spawn(
      ffmpeg,
      [
        '-hide_banner',
        '-nostats',
        '-i',
        file,
        '-af',
        `silencedetect=noise=-35dB:d=${minSeconds}`,
        '-f',
        'null',
        '-',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    )
    let output = ''
    child.stderr.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.on('error', reject)
    child.on('exit', (code) =>
      code === 0 ? resolve(output) : reject(new Error(`ffmpeg exited with ${code}`)),
    )
  })
  return parseSilences(log, seconds)
}

/** Runs ffmpeg quietly, failing with its last lines of output. */
export async function runFfmpeg(ffmpeg: string, args: readonly string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    let errors = ''
    child.stderr.on('data', (chunk: Buffer) => {
      errors = (errors + chunk.toString()).slice(-4000)
    })
    child.on('error', reject)
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}: ${errors.trim()}`)),
    )
  })
}
