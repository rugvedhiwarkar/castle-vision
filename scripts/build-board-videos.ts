/**
 * Builds the videos that show only a board and Viktor's words, in the Chessboard look:
 *
 *   npm run video:boards                  every film in scripts/video/board-films.ts
 *   npm run video:boards -- three-rules   one film
 *
 * The voice comes from recordings that exist already (the older clips' narration and the course
 * lessons), so nothing is sent to Gemini. The app is not filmed and need not be running. Writes
 * media/boards/<film>.mp4 with captions beside it as <film>.srt, and prints when each part starts,
 * for YouTube's chapters.
 */
/* oxlint-disable no-await-in-loop -- clips are timed one after another */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { cueSeconds, filmFrames, FPS, playedMoves, type FilmFrame, type Shot } from './lib/boardFilm.ts'
import { timeCaptions, type Caption } from './lib/captions.ts'
import { detectSilences, findFfmpeg, runFfmpeg } from './lib/ffmpeg.ts'
import { decodeWav, encodeWav } from './lib/gemini.ts'
import {
  at,
  board,
  centred,
  GROUND,
  heading,
  htmlPage,
  INK,
  logo,
  wordmark,
  type Tone,
} from './lib/socialArt.ts'
import { narrationPath, type Narration, type VideoName } from './lib/videoFiles.ts'
import { withAppModules } from './lib/voiceApp.ts'
import {
  BOARD_FILMS,
  type BoardFilmName,
  type ClipFilm,
  type LessonFilm,
  type Step,
} from './video/board-films.ts'

const OUT = resolve('media/boards')
const WORK = join(OUT, 'work')
const VOICE = resolve('public/audio/coach')
const SAMPLE_RATE = 24_000
/** Silence after each scene of a clip, and after each of Viktor's lines in the lesson. */
const SCENE_GAP = 0.45
const LINE_GAP = 0.55
/** Time to think after a question, and to see a move nobody speaks about. */
const THINK_SECONDS = 3
const SILENT_MOVE_SECONDS = 1.1
const PART_GAP = 0.9
const END_SECONDS = 1.6

/** The app's lesson beats (src/features/openings/lesson.ts), as far as a film needs them. */
interface Shape {
  orig: string
  dest?: string
}
interface PlayedMove {
  uci: { from: string; to: string }
  fenAfter: string
}
type Beat =
  | { kind: 'say'; fen: string; text: string; shapes: readonly Shape[] }
  | { kind: 'reply'; move: PlayedMove; text: string; shapes: readonly Shape[] }
  | {
      kind: 'play'
      move: PlayedMove
      mode: 'show' | 'question' | 'guess'
      prompt: string
      explanation: string
      shapes: readonly Shape[]
    }
  | { kind: 'choose' }
interface Lesson {
  segments: readonly { beats: readonly Beat[] }[]
}

/** A film being put together: its sound so far, and what is on screen from which moment. */
class Track {
  readonly shots: Shot[] = []
  readonly captions: Caption[] = []
  private readonly sound: Float32Array[] = []
  private samples = 0
  private readonly ffmpeg: string

  constructor(ffmpeg: string) {
    this.ffmpeg = ffmpeg
  }

  get seconds() {
    return this.samples / SAMPLE_RATE
  }

  /** What is on screen now, with `change`. Drawings never carry over from the shot before. */
  show(change: Partial<Shot>, from = this.seconds) {
    const { fen, title, text } = this.shots.at(-1) ?? { fen: null, title: '' }
    this.shots.push({ fen, title, ...(text === undefined ? {} : { text }), ...change, at: from })
  }

  pause(seconds: number) {
    this.add(new Float32Array(Math.round(seconds * SAMPLE_RATE)))
  }

  /** Adds a recording, and returns its words with the moments they are said in the film. */
  async speak(wav: string, words: string): Promise<Caption[]> {
    const { samples, sampleRate } = decodeWav(await readFile(wav))
    if (sampleRate !== SAMPLE_RATE) throw new Error(`${wav} is ${sampleRate} Hz, not ${SAMPLE_RATE}`)
    const start = this.seconds
    const seconds = samples.length / sampleRate
    const silences = await detectSilences(this.ffmpeg, wav, seconds)
    const captions = timeCaptions(words, seconds, silences).map((caption) =>
      Object.assign(caption, { start: start + caption.start, end: start + caption.end }),
    )
    this.captions.push(...captions)
    this.add(samples)
    return captions
  }

  wav() {
    const samples = new Float32Array(this.samples)
    let offset = 0
    for (const part of this.sound) {
      samples.set(part, offset)
      offset += part.length
    }
    return encodeWav({ samples, sampleRate: SAMPLE_RATE })
  }

  private add(samples: Float32Array) {
    this.sound.push(samples)
    this.samples += samples.length
  }
}

const narrationOf = async (name: VideoName) =>
  JSON.parse(await readFile(narrationPath(name), 'utf8')) as Narration

/** Lets the board follow `steps` while `captions` are spoken from `start`. */
function follow(track: Track, captions: readonly Caption[], start: number, steps: readonly Step[]) {
  for (const { cue, title, fen, moves, every = 0.6, squares, arrows, end } of steps) {
    const from = cue ? cueSeconds(captions, cue) : start
    const change = {
      ...(title ? { title } : {}),
      ...(fen ? { fen, cut: true } : {}),
      ...(end ? { fen: null } : {}),
      ...(squares ? { squares } : {}),
      ...(arrows ? { arrows } : {}),
    }
    if (!moves) {
      track.show(change, from)
      continue
    }
    const position = fen ?? track.shots.at(-1)?.fen
    if (!position) throw new Error('Moves need a position')
    for (const [index, played] of playedMoves(position, moves).entries())
      track.show({ ...change, ...played, cut: false }, from + index * every)
  }
}

/** Speaks one scene of an older clip while the board follows `steps`. */
async function addScene(track: Track, narration: Narration, number: number, steps: readonly Step[]) {
  const scene = narration.scenes.find((candidate) => candidate.number === number)
  if (!scene) throw new Error(`${narration.video} has no scene ${number}`)
  const start = track.seconds
  follow(track, await track.speak(scene.clip, scene.narration), start, steps)
}

async function clipTrack(film: ClipFilm, ffmpeg: string) {
  const track = new Track(ffmpeg)
  const narration = await narrationOf(film.narration)
  for (const [index, steps] of film.scenes.entries()) {
    await addScene(track, narration, index + 1, steps)
    track.pause(index === film.scenes.length - 1 ? END_SECONDS : SCENE_GAP)
  }
  return { track, chapters: [] as string[] }
}

/** The lessons' beats, built by the app itself. */
const lessonBeats = (parts: LessonFilm['parts']) =>
  withAppModules(async (load) => {
    const [courses, repertoire, lesson] = await Promise.all([
      load('/src/features/openings/courses/index.ts'),
      load('/src/features/openings/repertoire.ts'),
      load('/src/features/openings/lesson.ts'),
    ])
    const compile = repertoire['compileCourse'] as (course: unknown) => {
      chapters: readonly { chapter: { id: string } }[]
    }
    const build = lesson['buildLesson'] as (chapter: unknown) => Lesson
    return parts.map(({ course, chapter, segment }) => {
      const found = (courses['COURSES'] as readonly { id: string }[]).find(({ id }) => id === course)
      const compiled = found && compile(found).chapters.find((entry) => entry.chapter.id === chapter)
      const beats = compiled && build(compiled).segments[segment]?.beats
      if (!beats) throw new Error(`No lesson ${course}/${chapter} ${segment}`)
      return beats
    })
  })

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

const marksOf = (shapes: readonly Shape[]) => ({
  squares: shapes.filter(({ dest }) => !dest).map(({ orig }) => orig),
  arrows: shapes.flatMap(({ orig, dest }) => (dest ? [{ from: orig, to: dest }] : [])),
})

async function lessonTrack(film: LessonFilm, ffmpeg: string) {
  const track = new Track(ffmpeg)
  const chapters = ['0:00 Three rules']
  const recordings = (
    JSON.parse(await readFile(join(VOICE, 'manifest.json'), 'utf8')) as { lines: Record<string, string> }
  ).lines

  /**
   * Speaks a line of the course if it was recorded, the board following `steps`; false if the
   * coach says nothing here.
   */
  const say = async (words: string, steps: readonly Step[] = []) => {
    const file = recordings[words]
    if (!file) return false
    const { mp3 } = JSON.parse(await readFile(join(VOICE, file), 'utf8')) as { mp3: string }
    const source = join(WORK, `${file}.mp3`)
    const wav = join(WORK, `${file}.wav`)
    await writeFile(source, Buffer.from(mp3, 'base64'))
    await runFfmpeg(ffmpeg, ['-i', source, '-ar', String(SAMPLE_RATE), '-ac', '1', '-c:a', 'pcm_s16le', wav])
    const start = track.seconds
    follow(track, await track.speak(wav, words), start, steps)
    track.pause(LINE_GAP)
    return true
  }
  const addBeat = async (beat: Beat, title: string) => {
    if (beat.kind === 'choose') throw new Error('Written questions are not filmed')
    if (beat.kind === 'say') {
      track.show({ fen: beat.fen, title, text: beat.text, cut: true, ...marksOf(beat.shapes) })
      const steps = film.talks.find(({ starts }) => beat.text.startsWith(starts))?.steps
      if (!(await say(beat.text, steps))) throw new Error(`Not recorded: ${beat.text}`)
      if (steps) track.show({ fen: beat.fen, cut: true })
      return
    }
    const asked = beat.kind === 'play' && beat.mode !== 'show'
    if (asked) {
      track.show({ title: 'Your move', text: beat.prompt })
      if (!(await say(beat.prompt))) throw new Error(`Not recorded: ${beat.prompt}`)
      track.pause(THINK_SECONDS)
    }
    const words = beat.kind === 'reply' ? beat.text : asked ? beat.explanation : beat.prompt
    const { squares, arrows } = marksOf(beat.shapes)
    const { from, to } = beat.move.uci
    const spoken = words in recordings
    track.show({
      fen: beat.move.fenAfter,
      title,
      text: spoken ? words : '',
      squares: [from, to, ...squares],
      arrows,
    })
    if (!(await say(words))) track.pause(SILENT_MOVE_SECONDS)
  }

  const opening = await narrationOf(film.opening.narration)
  for (const [index, number] of film.opening.scenes.entries()) {
    await addScene(track, opening, number, film.opening.steps[index] ?? [])
    track.pause(SCENE_GAP)
  }
  for (const [index, beats] of (await lessonBeats(film.parts)).entries()) {
    const { title = '' } = film.parts[index] ?? {}
    chapters.push(`${clock(track.seconds)} ${title.replace(/^\d\. /, '')}`)
    const [first] = beats
    if (first?.kind === 'say') track.show({ fen: first.fen, title, text: '', cut: true })
    track.pause(PART_GAP)
    for (const beat of beats) await addBeat(beat, title)
  }
  await addScene(track, await narrationOf(film.closing.narration), film.closing.scene, [{ end: true }])
  track.pause(END_SECONDS)
  return { track, chapters }
}

const portrait = `data:image/webp;base64,${(await readFile('src/features/coach/viktor-vale.webp')).toString('base64')}`

const endCard = (tone: Tone, size: number) =>
  centred(
    'inset:0;align-content:center;justify-items:center;gap:44px',
    logo(size) +
      heading('castle vision', size * 0.4, tone) +
      `<p style="font-size:${size * 0.2}px;color:${INK[tone]}">castlevision.app</p>`,
  )

/** Upright: Instagram and YouTube cover the top and the bottom fifth, so nothing goes there. */
const tallBody = ({ shot, pieces }: FilmFrame, tone: Tone, caption: string) =>
  shot.fen === null
    ? endCard(tone, 300)
    : centred('left:80px;right:80px;top:220px;height:220px', heading(shot.title, 92, tone)) +
      at('left:60px;top:460px', board(pieces, 960, 28, shot)) +
      centred(
        `left:60px;right:60px;top:1440px;height:130px;font-size:62px;font-weight:650;color:${INK[tone]}`,
        caption,
      )

const wideBody = ({ shot, pieces }: FilmFrame, tone: Tone) =>
  shot.fen === null
    ? endCard(tone, 260)
    : at('left:60px;top:60px', board(pieces, 960, 28, shot)) +
      at('left:1100px;right:80px;top:60px', heading(shot.title, 76, tone)) +
      (shot.text
        ? at(
            'left:1100px;right:80px;top:290px',
            `<img src="${portrait}" style="width:150px;height:150px;border-radius:50%;object-fit:cover;display:block"><p style="margin-top:36px;font-size:${shot.text.length > 300 ? 34 : 40}px;line-height:1.4;color:${INK[tone]}">${shot.text}</p>`,
          )
        : '') +
      at('left:1100px;bottom:60px', wordmark(tone, 80))

interface Still {
  html: string
  frames: number
}

/** The film as pages to photograph; a caption on screen splits a picture where the words change. */
function stillsOf(track: Track, tall: boolean, tone: Tone): Still[] {
  const out: Still[] = []
  let shown = 0
  for (const frame of filmFrames(track.shots, track.seconds)) {
    const cuts = tall
      ? track.captions
          .flatMap(({ start, end }) => [Math.round(start * FPS), Math.round(end * FPS)])
          .filter((cut) => cut > shown && cut < shown + frame.frames)
      : []
    const bounds = [...new Set([shown, ...cuts.toSorted((a, b) => a - b), shown + frame.frames])]
    for (const [index, from] of bounds.slice(0, -1).entries()) {
      const seconds = (from + 0.5) / FPS
      const caption = track.captions.find(({ start, end }) => seconds >= start && seconds < end)?.text ?? ''
      const html = tall ? tallBody(frame, tone, caption) : wideBody(frame, tone)
      const frames = (bounds[index + 1] ?? from) - from
      const last = out.at(-1)
      if (last?.html === html) last.frames += frames
      else out.push({ html, frames })
    }
    shown += frame.frames
  }
  return out
}

/** Photographs the stills on several pages at once and returns their files, in order. */
async function photograph(browser: Browser, stills: Still[], dir: string, tall: boolean, tone: Tone) {
  const size = tall ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 }
  const files = stills.map((_, index) => join(dir, `${String(index).padStart(5, '0')}.jpg`))
  let next = 0
  const worker = async () => {
    const page = await browser.newPage({ viewport: size })
    await page.setContent(htmlPage({ ...size, background: GROUND[tone], body: 'castle vision' }))
    await page.evaluate('document.fonts.ready')
    for (let index = next++; index < stills.length; index = next++) {
      await page.evaluate(
        `document.body.innerHTML = ${JSON.stringify(stills[index]?.html ?? '')}
         Promise.all([...document.images].map((image) => image.decode()))`,
      )
      await page.screenshot({ path: files[index] as string, type: 'jpeg', quality: 95 })
    }
    await page.close()
  }
  await Promise.all(Array.from({ length: Math.min(6, Math.max(1, cpus().length - 2)) }, worker))
  return files
}

/** A moment as subtitle files write it: 00:01:02,345. */
const stamp = (seconds: number) =>
  new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23).replace('.', ',')

/** Captions as a subtitle file, whole sentences where they are short enough to read at once. */
function subtitles(captions: readonly Caption[]): string {
  const lines: Caption[] = []
  for (const caption of captions) {
    const last = lines.at(-1)
    if (last && !/[.?!]$/.test(last.text) && `${last.text} ${caption.text}`.length <= 80) {
      last.text += ` ${caption.text}`
      last.end = caption.end
    } else lines.push({ ...caption })
  }
  return lines
    .map(({ start, end, text }, index) => `${index + 1}\n${stamp(start)} --> ${stamp(end)}\n${text}\n`)
    .join('\n')
}

const isFilm = (name: string): name is BoardFilmName => name in BOARD_FILMS
const asked = process.argv.slice(2)
const names = (asked.length > 0 ? asked : Object.keys(BOARD_FILMS)).map((name) => {
  if (!isFilm(name))
    throw new Error(`Unknown film ${name}; the films are ${Object.keys(BOARD_FILMS).join(', ')}`)
  return name
})

const ffmpeg = await findFfmpeg()
const browser = await chromium.launch({ channel: 'msedge' })
try {
  for (const name of names) {
    const film: ClipFilm | LessonFilm = BOARD_FILMS[name]
    const tall = film.kind === 'clip'
    const dir = join(WORK, name)
    await rm(dir, { recursive: true, force: true })
    await mkdir(dir, { recursive: true })
    const { track, chapters } = await (film.kind === 'clip'
      ? clipTrack(film, ffmpeg)
      : lessonTrack(film, ffmpeg))
    const stills = stillsOf(track, tall, film.tone)
    const files = await photograph(browser, stills, dir, tall, film.tone)
    // The concat demuxer ignores the last entry's duration unless the file is listed again.
    const list = [
      'ffconcat version 1.0',
      ...files.flatMap((file, index) => [
        `file '${file.replaceAll('\\', '/')}'`,
        `duration ${((stills[index]?.frames ?? 1) / FPS).toFixed(5)}`,
      ]),
      `file '${(files.at(-1) ?? '').replaceAll('\\', '/')}'`,
    ]
    await writeFile(join(dir, 'frames.txt'), list.join('\n'))
    await writeFile(join(dir, 'voice.wav'), track.wav())
    const output = join(OUT, `${name}.mp4`)
    await runFfmpeg(ffmpeg, [
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      join(dir, 'frames.txt'),
      '-i',
      join(dir, 'voice.wav'),
      '-vf',
      `fps=${FPS},format=yuv420p`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '17',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-t',
      track.seconds.toFixed(3),
      '-movflags',
      '+faststart',
      output,
    ])
    await writeFile(join(OUT, `${name}.srt`), subtitles(track.captions))
    await rm(dir, { recursive: true, force: true })
    console.log(`${name}: ${output} (${clock(track.seconds)}, ${stills.length} pictures)`)
    if (chapters.length > 0) console.log(chapters.join('\n'))
  }
} finally {
  await browser.close()
}
