/**
 * Assembles the tutorial videos from their filmed scenes and Viktor's narration.
 *
 *   npm run video:build                  every video that has been filmed
 *   npm run video:build -- introduction  one video
 *
 * Reads media/<name>/pieces.json (written by `npm run video:scenes`): each scene gets its narration
 * clip, starting LEAD_SECONDS in, and each chapter card silence. The pieces are joined in order into
 * media/<name>.mp4, H.264 with AAC sound (1920×1080, or 1080×1920 for the short clips), ready to
 * upload anywhere.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { findFfmpeg, runFfmpeg } from './lib/ffmpeg.ts'
import { LEAD_SECONDS } from './lib/videoDirector.ts'
import { mediaDir, videoNames } from './lib/videoFiles.ts'
import type { Piece } from './video/film.ts'

/** The closing fade to black, in seconds. */
const FADE_OUT_SECONDS = 0.8
const AUDIO = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2']

const ffmpeg = await findFfmpeg()

for (const name of videoNames(process.argv.slice(2))) {
  const dir = mediaDir(name)
  // oxlint-disable-next-line no-await-in-loop -- one video at a time
  const pieces = JSON.parse(await readFile(join(dir, 'pieces.json'), 'utf8').catch(() => '[]')) as Piece[]
  if (pieces.length === 0) {
    console.error(`${name}: film it first (npm run video:scenes -- ${name}).`)
    process.exitCode = 1
    continue
  }
  const parts = join(dir, 'parts')
  // oxlint-disable-next-line no-await-in-loop
  await rm(parts, { recursive: true, force: true })
  // oxlint-disable-next-line no-await-in-loop
  await mkdir(parts, { recursive: true })

  const files: string[] = []
  for (const [index, piece] of pieces.entries()) {
    const last = index === pieces.length - 1
    const out = join(parts, `${piece.id}.mp4`)
    const length = piece.length.toFixed(3)
    const video = last
      ? [
          '-vf',
          `fade=t=out:st=${Math.max(0, piece.length - FADE_OUT_SECONDS).toFixed(3)}:d=${FADE_OUT_SECONDS}`,
        ]
      : ['-c:v', 'copy']
    const encodeVideo = last
      ? ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p']
      : []
    const delay = Math.round(LEAD_SECONDS * 1000)
    // oxlint-disable-next-line no-await-in-loop -- ffmpeg already uses every core
    await runFfmpeg(
      ffmpeg,
      piece.clip
        ? [
            '-i',
            piece.file,
            '-i',
            piece.clip,
            '-filter_complex',
            `[1:a]adelay=${delay}:all=1,apad,aformat=channel_layouts=stereo[a]`,
            '-map',
            '0:v',
            '-map',
            '[a]',
            ...video,
            ...encodeVideo,
            ...AUDIO,
            '-t',
            length,
            out,
          ]
        : [
            '-i',
            piece.file,
            '-f',
            'lavfi',
            '-i',
            'anullsrc=r=48000:cl=stereo',
            '-map',
            '0:v',
            '-map',
            '1:a',
            ...video,
            ...encodeVideo,
            ...AUDIO,
            '-t',
            length,
            out,
          ],
    )
    files.push(out)
  }

  const list = join(parts, 'parts.txt')
  // oxlint-disable-next-line no-await-in-loop
  await writeFile(list, files.map((file) => `file '${file.replaceAll('\\', '/')}'`).join('\n'))
  const output = resolve('media', `${name}.mp4`)
  // oxlint-disable-next-line no-await-in-loop
  await runFfmpeg(ffmpeg, [
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    list,
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    output,
  ])
  // oxlint-disable-next-line no-await-in-loop
  await rm(parts, { recursive: true, force: true })
  const seconds = pieces.reduce((total, piece) => total + piece.length, 0)
  console.log(
    `${name}: ${output} (${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}, ` +
      `${pieces.length} pieces)`,
  )
}
