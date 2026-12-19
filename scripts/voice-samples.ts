/**
 * A listening test for the coach's voice: six bubbles from the first Vienna lesson, in the
 * order a student hears them, spoken in several versions, to choose by ear the one whose
 * tone stays the same from bubble to bubble.
 *
 *   npm run voice:samples
 *
 * Every Gemini request picks its own tone, so drift only shows when bubbles are heard one
 * after another: the page plays each version's bubbles in order. Versions:
 *   - the app's own recordings, exactly as a student hears them today;
 *   - a steadier style with a low temperature and a fixed seed;
 *   - a stored remix of Bodi with a short style (Google's advice: identity in the voice);
 *   - all six bubbles in one request, cut apart at the pauses (one request keeps one tone),
 *     with today's voice and with the remix: the way the recorder's `together` works;
 *   - Kokoro, which renders the same text the same way every time.
 * The page lists each version's spread in pitch, loudness and pace, measured before levelling.
 *
 * Takes are kept in .cache/voice-samples, so a run stopped by the daily quota resumes where
 * it left off. Writes MP3s and a listening page to public/voice-samples/ (git-ignored).
 */
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { KokoroTTS } from 'kokoro-js'
import {
  createRemix,
  createSpeaker,
  DailyQuotaError,
  voiceFingerprint,
  type GeminiVoice,
  type Speech,
} from './lib/gemini.ts'
import type { render as renderKokoro } from './lib/kokoro.ts'
import { levelLoudness, speechLevel } from './lib/loudness.ts'
import { toMp3 } from './lib/mp3.ts'
import { medianPitch } from './lib/pitch.ts'
import { groupTexts, speakTogether } from './lib/together.ts'
import { exists, loadApp, MISSING_KEY, readApiKey, writeAtomically } from './lib/voiceApp.ts'

const OUTPUT = resolve('public/voice-samples')
const TAKES = resolve('.cache/voice-samples')
const APP_AUDIO = resolve('public/audio/coach')
/** Stored remixes by base voice and description, so a rerun never creates a duplicate. */
const REMIXES = resolve(TAKES, 'remixes.json')

/** Low enough to steady the delivery, with a fixed seed so a line always comes out alike. */
const SAMPLING = { temperature: 0.2, seed: 7 }
const TOGETHER = 6
const SHORT_STYLE = 'calm and encouraging'
const STEADY_STYLE =
  'a calm, encouraging mentor in his 40s, that is teaching chess, in a way that his students feel calm ' +
  'and control; same calm pitch, pace and energy in every sentence, no dramatic emphasis, like one ' +
  'continuous lesson'
/** Lasting traits for a remix of Bodi, taken from the owner's style instruction. */
const REMIX = {
  base: 'Bodi',
  input:
    'A man in his 40s: a calm, encouraging chess mentor with a steady, warm, unhurried delivery ' +
    'that leaves his students feeling calm and in control.',
  name: 'Viktor (Bodi remix)',
}
/** The Kokoro voice chosen by ear before the switch to Gemini. */
const KOKORO = { id: 'am_eric', tempo: 1, pitch: 1 }

/**
 * Six bubbles in lesson order (the retry hints between them left out), from the stretch of
 * the first lesson whose recordings drift most: 96 to 143 Hz and 6 dB apart.
 */
const SAMPLE_CHAPTER = 'gambit-ng8'
const SAMPLES = [
  'I take it. Thank you very much.',
  'Push your pawn to e5.',
  'So I go all the way back home to g8.',
  'The other common answer, queen to e7, gets its own lesson.',
  'Bring your knight to f3.',
  'I play pawn to d6.',
]

type Version = { key: string; label: string } & (
  { kind: 'app' } | { kind: 'gemini'; voice: GeminiVoice } | { kind: 'kokoro' }
)

const versionsFor = (current: GeminiVoice, remix: string): readonly Version[] => [
  { key: 'app', label: 'A. In the app today (chapter 1 as recorded, not levelled)', kind: 'app' },
  {
    key: 'steady',
    label: 'B. Bodi, your style plus “same pitch, pace and energy”, low temperature, fixed seed',
    kind: 'gemini',
    voice: { id: 'Bodi', style: STEADY_STYLE, ...SAMPLING },
  },
  {
    key: 'remix',
    label: `C. Bodi remixed as Viktor, short style (“${SHORT_STYLE}”), low temperature, fixed seed`,
    kind: 'gemini',
    voice: { id: remix, style: SHORT_STYLE, ...SAMPLING },
  },
  {
    key: 'together',
    label: 'D. Your voice and style, all six bubbles in one request, cut apart at the pauses',
    kind: 'gemini',
    voice: { ...current, ...SAMPLING, together: TOGETHER },
  },
  {
    key: 'remix-together',
    label: `E. Bodi remixed as Viktor, short style, all six bubbles in one request`,
    kind: 'gemini',
    voice: { id: remix, style: SHORT_STYLE, ...SAMPLING, together: TOGETHER },
  },
  { key: 'kokoro', label: 'F. Kokoro (am_eric, the voice before Gemini)', kind: 'kokoro' },
]

/** What the page shows about a take, measured before levelling. */
interface Measure {
  pitch: number
  level: number
  charsPerSecond: number
}

const measure = ({ samples, sampleRate }: Speech, text: string): Measure => ({
  pitch: Math.round(medianPitch(samples, sampleRate)),
  level: Math.round(10 * speechLevel(samples, sampleRate)) / 10,
  charsPerSecond: Math.round((10 * text.length) / (samples.length / sampleRate)) / 10,
})

const app = await loadApp()
const lines = app.chapters.find((entry) => entry.chapter === SAMPLE_CHAPTER)?.lines ?? []
const texts = SAMPLES.map((start) => {
  const line = lines.find((text) => text.startsWith(start))
  if (!line) throw new Error(`No bubble in ${SAMPLE_CHAPTER} starts with "${start}"`)
  return line
})

const apiKey = await readApiKey()
if (!apiKey) {
  console.error(MISSING_KEY)
  process.exit(1)
}
await mkdir(TAKES, { recursive: true })

const remixes: Record<string, string> = JSON.parse(await readFile(REMIXES, 'utf8').catch(() => '{}'))
const remixKey = `${REMIX.base}|${REMIX.input}`
let remix = remixes[remixKey]
if (!remix) {
  remix = await createRemix({ apiKey }, REMIX.base, REMIX.input, REMIX.name)
  remixes[remixKey] = remix
  await writeFile(REMIXES, `${JSON.stringify(remixes, null, 1)}\n`)
  console.log(`Stored the remix of ${REMIX.base} as ${remix}`)
}

/** The app's own recordings, by line, as its manifest lists them. */
const appFiles: Record<string, string> = await readFile(resolve(APP_AUDIO, 'manifest.json'), 'utf8')
  .then((manifest) => (JSON.parse(manifest) as { lines: Record<string, string> }).lines)
  .catch(() => ({}))

const versions = versionsFor(app.voice, remix)
const takeOf = (version: Version, text: string) => {
  const voice = 'voice' in version ? version.voice : { id: `${version.kind}:${KOKORO.id}`, style: '' }
  // Grouped takes keep the names they had when `together` was part of the voice's fingerprint.
  const grouped = (voice.together ?? 1) > 1 ? `|together=${voice.together}` : ''
  const name = createHash('sha256')
    .update(`${voiceFingerprint(voice)}${grouped}|${version.kind}|${app.speakable(text)}`)
    .digest('hex')
    .slice(0, 16)
  return resolve(TAKES, `${name}.mp3`)
}
const measureOf = (take: string) => take.replace(/\.mp3$/, '.json')
/** Why a version could not be made as planned, shown on the page. */
const problems = new Map<string, string>()

async function keep(take: string, speech: Speech, text: string) {
  const mp3 = await toMp3(levelLoudness(speech.samples, speech.sampleRate), speech.sampleRate)
  await writeAtomically(take, mp3)
  await writeFile(measureOf(take), JSON.stringify(measure(speech, text)))
}

let requests = 0
const speakOnce = createSpeaker({
  apiKey,
  onRetry: (ms, reason) => console.log(`  ${reason}; trying again in ${Math.round(ms / 1000)}s`),
})
const speak = (text: string, voice: GeminiVoice) => {
  requests += 1
  return speakOnce(text, voice)
}
let stoppedBy: unknown
/**
 * Kokoro is imported only once its turn comes: its phonemizer installs process-wide error
 * handlers when loaded, which the rest of the run is better off without.
 */
let kokoro: { tts: KokoroTTS; render: typeof renderKokoro } | undefined
const loadKokoro = async () => {
  const { loadModel, render } = await import('./lib/kokoro.ts')
  return { tts: await loadModel(), render }
}
outer: for (const version of versions) {
  if (version.kind === 'app') continue
  const missing: string[] = []
  for (const text of texts) {
    // oxlint-disable-next-line no-await-in-loop -- a handful of file checks
    if (!(await exists(takeOf(version, text)))) missing.push(text)
  }
  try {
    if (version.kind === 'kokoro') {
      for (const text of missing) {
        // oxlint-disable-next-line no-await-in-loop -- loaded once, only when a take is missing
        kokoro ??= await loadKokoro()
        // oxlint-disable-next-line no-await-in-loop -- one render at a time keeps memory use modest
        const speech = await kokoro.render(kokoro.tts, app.speakable(text), KOKORO)
        // oxlint-disable-next-line no-await-in-loop
        await keep(takeOf(version, text), speech, text)
        console.log(`${version.key}: ${text.slice(0, 60)}`)
      }
      continue
    }
    for (const group of groupTexts(missing, version.voice.together ?? 1, Infinity)) {
      // oxlint-disable-next-line no-await-in-loop -- one request at a time keeps within the rate limits
      const clips = await speakTogether(
        speak,
        group.map((text) => app.speakable(text)),
        version.voice,
        (parts, error) =>
          problems.set(
            version.key,
            `${parts.length} bubbles in one take could not be cut apart: ${error.message}`,
          ),
      )
      for (const [i, text] of group.entries()) {
        const clip = clips[i]
        if (!clip) throw new Error(`No clip for "${text}"`)
        // oxlint-disable-next-line no-await-in-loop
        await keep(takeOf(version, text), clip, text)
      }
      console.log(`${version.key}: ${group.length} bubble(s), ${requests} requests so far`)
    }
  } catch (error) {
    if (error instanceof DailyQuotaError) {
      stoppedBy = error
      break outer
    }
    // One version failing (say, a setting Google rejects) should not cost the others.
    problems.set(version.key, error instanceof Error ? error.message : String(error))
  }
}

await rm(OUTPUT, { recursive: true, force: true })
await mkdir(OUTPUT, { recursive: true })

/** Copies a version's take of `text` to the page; false when there is none yet. */
async function publish(version: Version, text: string, file: string): Promise<boolean> {
  if (version.kind === 'app') {
    const json = appFiles[text]
    if (!json) return false
    const clip = JSON.parse(await readFile(resolve(APP_AUDIO, json), 'utf8')) as { mp3: string }
    await writeFile(resolve(OUTPUT, file), Buffer.from(clip.mp3, 'base64'))
    return true
  }
  const take = takeOf(version, text)
  if (!(await exists(take))) return false
  await copyFile(take, resolve(OUTPUT, file))
  return true
}

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const range = (values: readonly number[], unit: string) =>
  `${Math.min(...values)} to ${Math.max(...values)} ${unit}`
const columns: string[] = []
for (const version of versions) {
  const cells: string[] = []
  const measures: Measure[] = []
  for (const [index, text] of texts.entries()) {
    const file = `${version.key}-${index + 1}.mp3`
    // oxlint-disable-next-line no-await-in-loop -- a few dozen small files
    if (await publish(version, text, file)) {
      // oxlint-disable-next-line no-await-in-loop
      const measured = await readFile(measureOf(takeOf(version, text)), 'utf8').catch(() => undefined)
      if (measured) measures.push(JSON.parse(measured) as Measure)
      cells.push(`<li><p>${escape(text)}</p><audio controls preload="none" src="${file}"></audio></li>`)
    } else {
      cells.push(`<li><p>${escape(text)}</p><p class="missing">Not recorded yet</p></li>`)
    }
  }
  const pitches = measures.map((m) => m.pitch)
  const stats =
    measures.length > 0
      ? `<p class="stats">Pitch ${range(pitches, 'Hz')} (<b>${Math.max(...pitches) - Math.min(...pitches)} Hz ` +
        `apart</b>) · loudness before levelling ${range(
          measures.map((m) => m.level),
          'dB',
        )} · pace ${range(
          measures.map((m) => m.charsPerSecond),
          'letters/s',
        )}</p>`
      : ''
  const problem = problems.get(version.key)
  columns.push(
    `<section><h2>${escape(version.label)}</h2>${stats}${problem ? `<p class="missing">${escape(problem)}</p>` : ''}` +
      `<button type="button">Play all in order</button><ol>${cells.join('')}</ol></section>`,
  )
}
await writeFile(
  resolve(OUTPUT, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>Coach voice test</title>
<style>
body{font:15px system-ui;margin:2rem;background:#26282b;color:#d8d6cc}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1.5rem}
h2{font-size:1rem}li{margin:.8rem 0}p{margin:0 0 .3rem}audio{width:100%}.missing{color:#e0a060}
.stats{font-size:.85rem;color:#a8a69c}button{font:inherit;padding:.4rem .8rem;cursor:pointer}
</style>
<h1>Coach voice test</h1>
<p>Six bubbles from the first Vienna lesson, in the order you hear them. Press <b>Play all in order</b> and listen
for whether the tone stays the same from one bubble to the next. Every version except A is levelled to the same
loudness.</p>
<main>${columns.join('\n')}</main>
<script>
for (const section of document.querySelectorAll('section')) {
  section.querySelector('button').addEventListener('click', async () => {
    for (const other of document.querySelectorAll('audio')) other.pause()
    for (const audio of section.querySelectorAll('ol audio')) {
      audio.currentTime = 0
      await new Promise((done) => { audio.onended = done; audio.onpause = done; audio.play() })
      await new Promise((done) => setTimeout(done, 600))
    }
  })
}
</script>`,
)

console.log(`${requests} Gemini requests. Open ${resolve(OUTPUT, 'index.html')} in a browser`)
for (const [key, problem] of problems) console.error(`${key}: ${problem}`)
if (stoppedBy !== undefined) {
  console.error(
    stoppedBy instanceof DailyQuotaError
      ? `Stopped: the Gemini daily quota is used up (${stoppedBy.message}). Run the same command after midnight Pacific time to finish.`
      : `Stopped: ${stoppedBy instanceof Error ? stoppedBy.message : String(stoppedBy)}`,
  )
  process.exitCode = 1
}
