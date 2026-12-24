/**
 * Films the tutorial videos' scenes from the app at http://localhost:4173, each exactly as long
 * as its narration (recorded first by `npm run video:voice`).
 *
 *   npm run video:scenes                       every video
 *   npm run video:scenes -- introduction       one video
 *   npm run video:scenes -- introduction:3,5   some scenes of one video, to film them again
 *
 * Each video films in a fresh browser profile of its own (Edge, driven by Playwright), so no
 * player's own progress, games or keys can appear, and nothing is saved to anyone's profile. What
 * happens on screen is written in scripts/video/<name>.ts, scene by scene, following the script in
 * docs/video. Each scene becomes media/<name>/scenes/<nn>.mp4, a chapter card <nn>-card.mp4, and
 * media/<name>/pieces.json lists them in order for `npm run video:build`. The short clips (a film
 * with `format: 'tall'`) are filmed upright in the app's phone layout, with Viktor's words as
 * captions over the page.
 */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { timeCaptions } from './lib/captions.ts'
import { detectSilences, findFfmpeg, runFfmpeg } from './lib/ffmpeg.ts'
import {
  Director,
  FORMATS,
  LEAD_SECONDS,
  overlayScript,
  TAIL_SECONDS,
  type Take,
  type VideoFormat,
} from './lib/videoDirector.ts'
import { mediaDir, narrationPath, videoNames, type Narration, type VideoName } from './lib/videoFiles.ts'
import { concatList } from './lib/videoFrames.ts'
import type { Piece, VideoFilm } from './video/film.ts'

/** Keeps the app from offering a build made while filming, whose bar would cover the scene (src/app/pwa.ts). */
const HIDE_UPDATES = `(() => {
  const registration = ServiceWorkerRegistration.prototype
  const listen = registration.addEventListener
  Object.defineProperty(registration, 'waiting', { get: () => null })
  registration.addEventListener = function (type, ...rest) {
    if (type !== 'updatefound') listen.call(this, type, ...rest)
  }
})()`

/** How long a chapter card stays up, fades included. */
const CARD_SECONDS = 2.2

const ffmpeg = await findFfmpeg()

const requests = process.argv.slice(2).map((arg) => {
  const [name = '', list] = arg.split(':')
  return { name, only: list ? new Set(list.split(',').map(Number)) : undefined }
})
const names = videoNames(requests.map((request) => request.name))
const onlyOf = (name: VideoName) => requests.find((request) => request.name === name)?.only

async function encode(take: Take, file: string, frames: string, format: VideoFormat) {
  const list = join(frames, 'frames.txt')
  await writeFile(list, concatList(take.frames, take.start, take.length))
  await runFfmpeg(ffmpeg, [
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    list,
    '-vf',
    `fps=30,scale=${format.width * format.scale}:${format.height * format.scale}:flags=lanczos,format=yuv420p`,
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '17',
    '-t',
    take.length.toFixed(3),
    file,
  ])
}

for (const name of names) {
  const narration = JSON.parse(
    await readFile(narrationPath(name), 'utf8').catch(() => 'null'),
  ) as Narration | null
  if (!narration?.complete) {
    console.error(`${name}: record its narration first (npm run video:voice -- ${name}).`)
    process.exitCode = 1
    continue
  }
  const only = onlyOf(name)
  // oxlint-disable-next-line no-await-in-loop -- one video at a time, each in its own browser
  const { film } = (await import(`./video/${name}.ts`)) as { film: VideoFilm }
  const format = FORMATS[film.format ?? 'wide']
  const dir = mediaDir(name)
  const piecesFile = join(dir, 'pieces.json')
  // oxlint-disable-next-line no-await-in-loop
  const pieces: Piece[] = only ? JSON.parse(await readFile(piecesFile, 'utf8').catch(() => '[]')) : []
  // oxlint-disable-next-line no-await-in-loop
  await mkdir(join(dir, 'scenes'), { recursive: true })

  // oxlint-disable-next-line no-await-in-loop
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    // oxlint-disable-next-line no-await-in-loop
    // The overlay (pointer, title cards) is an inline style the app's Content Security Policy rightly refuses.
    const context = await browser.newContext({
      viewport: { width: format.width, height: format.height },
      deviceScaleFactor: format.scale,
      colorScheme: 'dark',
      bypassCSP: true,
    })
    // oxlint-disable-next-line no-await-in-loop
    await context.addInitScript(overlayScript(format))
    // oxlint-disable-next-line no-await-in-loop
    await context.addInitScript(HIDE_UPDATES)
    // oxlint-disable-next-line no-await-in-loop
    const director = new Director(await context.newPage(), format)
    // oxlint-disable-next-line no-await-in-loop
    await film.setup(director)

    for (const scene of narration.scenes) {
      const plan = film.scenes[scene.number]
      if (!plan) throw new Error(`${name}: scripts/video/${name}.ts has no scene ${scene.number}`)
      if (only && !only.has(scene.number)) continue
      const id = String(scene.number).padStart(2, '0')
      // Saved after every piece, so a run that stops partway keeps what it filmed.
      const keep = async (piece: Piece) => {
        const at = pieces.findIndex((entry) => entry.id === piece.id)
        if (at >= 0) pieces[at] = piece
        else pieces.push(piece)
        pieces.sort((a, b) => a.number - b.number || (a.id.endsWith('card') ? -1 : 1))
        await writeFile(piecesFile, `${JSON.stringify(pieces, null, 1)}\n`)
      }
      const shoot = async (
        pieceId: string,
        words: string,
        seconds: number,
        act: (d: Director) => Promise<void>,
        captioned = false,
      ) => {
        const frames = join(dir, 'frames', pieceId)
        await rm(frames, { recursive: true, force: true })
        await mkdir(frames, { recursive: true })
        const captions =
          captioned && format.tall
            ? timeCaptions(scene.narration, seconds, await detectSilences(ffmpeg, scene.clip, seconds))
            : []
        const take = await director.film(frames, words, seconds, act, captions)
        const file = join(dir, 'scenes', `${pieceId}.mp4`)
        await encode(take, file, frames, format)
        await rm(frames, { recursive: true, force: true })
        return { file, length: take.length }
      }

      await plan.before?.(director)
      if (scene.cardBefore) {
        const card = scene.cardBefore
        // oxlint-disable-next-line no-await-in-loop
        const shot = await shoot(`${id}-card`, '', CARD_SECONDS - LEAD_SECONDS - TAIL_SECONDS, (d) =>
          d.card(card, undefined, 500),
        )
        await keep({ id: `${id}-card`, number: scene.number, ...shot })
      }
      const started = performance.now()
      // oxlint-disable-next-line no-await-in-loop
      director.captionPlace = plan.captions ?? 'low'
      const shot = await shoot(
        id,
        plan.cues ?? scene.narration,
        scene.seconds,
        async (d) => {
          if (scene.cardBefore) await d.uncard(500)
          await plan.act(d)
        },
        true,
      )
      await keep({ id, number: scene.number, ...shot, clip: scene.clip, clipSeconds: scene.seconds })
      const over = shot.length - (LEAD_SECONDS + scene.seconds + TAIL_SECONDS)
      console.log(
        `${name} ${id} ${scene.title}: ${shot.length.toFixed(1)}s` +
          (over > 0.3 ? ` (the actions ran ${over.toFixed(1)}s past the narration)` : '') +
          ` in ${((performance.now() - started) / 1000).toFixed(0)}s`,
      )
    }
  } finally {
    // oxlint-disable-next-line no-await-in-loop
    await browser.close()
  }
}
