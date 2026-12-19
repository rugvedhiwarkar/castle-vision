/**
 * A listening test for Elias, the reader of the Classic books courses
 * (docs/plans/capablanca-course.md, "The reader: Elias"): the same six lines in several versions of
 * his voice, to choose by ear.
 *
 *   npm run voice:elias
 *
 * Each version is a stored remix (Google's advice: who the speaker is belongs in the voice, the
 * delivery in a short style). Round one remixed five prebuilt voices from the owner's description;
 * the owner chose Sadaltager, "but a bit less dramatic", so round two set calmer versions of it
 * beside the one they heard, and the owner chose C (2026-11-23): now `READER.voice` in
 * src/features/coach/persona.ts. Kept for trying further changes to his voice. Remixes need a paid Gemini project. All six lines of a version go in one
 * request (see ./lib/together.ts), so a run costs about one request per version plus new remixes.
 *
 * Uses GEMINI_API_KEY_ELIAS_VOICE from .env.local, the owner's separate key for Elias. Takes are kept
 * in .cache/elias-voice, so a run stopped by the daily quota resumes where it left off and versions
 * already heard cost nothing. Writes MP3s and a listening page to public/elias-voice-samples/
 * (git-ignored).
 */
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  createRemix,
  createSpeaker,
  DailyQuotaError,
  voiceFingerprint,
  type GeminiVoice,
  type Speech,
} from './lib/gemini.ts'
import { levelLoudness, speechLevel } from './lib/loudness.ts'
import { toMp3 } from './lib/mp3.ts'
import { medianPitch } from './lib/pitch.ts'
import { speakTogether } from './lib/together.ts'
import { exists, missingKey, readApiKey, writeAtomically } from './lib/voiceApp.ts'

const KEY_NAME = 'GEMINI_API_KEY_ELIAS_VOICE'
const OUTPUT = resolve('public/elias-voice-samples')
const TAKES = resolve('.cache/elias-voice')
/** Stored remixes by base voice and description, so a rerun never creates a duplicate. */
const REMIXES = resolve(TAKES, 'remixes.json')

/** The owner's description of Elias (2026-11-22), with "theatrical warmth" taken out at their request. */
const ELIAS =
  'A charismatic, scholarly man of about 70 who keeps a shelf of classic chess books and loves sharing ' +
  'the old masters’ words. A rich, warm baritone with a little texture of age, full of life and never ' +
  'frail. A lively, confident pace with natural rhythm, like a favourite professor who is also a born ' +
  'storyteller. Expressive and engaging: he leans into key words, lets his voice rise with delight at a ' +
  'beautiful idea, and has a dry, gentle wit and a twinkle in his voice, as if sharing a secret with a ' +
  'friend. Crisp, polished diction with a refined British accent.'
/** The same man, understated: the owner found the Sadaltager remix of ELIAS a bit too dramatic. */
const ELIAS_UNDERSTATED =
  'A charismatic, scholarly man of about 70 who keeps a shelf of classic chess books and loves sharing ' +
  'the old masters’ words. A rich, warm baritone with a little texture of age, full of life and never ' +
  'frail. A natural, confident pace, like a favourite professor talking with a student. Engaging but ' +
  'understated: a steady, conversational delivery with a dry, gentle wit and a twinkle in his voice. ' +
  'Crisp, polished diction with a refined British accent.'
/** A second step on the chosen remix: Google advises changing one or two traits per step. */
const LESS_DRAMATIC =
  'Make the delivery less dramatic: fewer big rises in pitch and less emphasis on single words, steadier ' +
  'and more conversational, while keeping the warm baritone, the refined British accent and the gentle wit.'
const LIVELY = 'lively and witty, at a confident pace'
const STEADY = 'warm and gently witty, at a steady, natural pace'
/** The first round's sampling, kept so its takes are reused; the calmer versions sample like Viktor. */
const ROUND_ONE = { temperature: 0.4, seed: 7 }
const CALM = { temperature: 0.2, seed: 7 }

/** A stored voice to make: a remix of a prebuilt voice or of another spec's voice. */
interface RemixSpec {
  base: string | RemixSpec
  input: string
  name: string
}

/** Round one remixed five prebuilt voices; the owner chose this one (2026-11-22), "but a bit less dramatic". */
const SADALTAGER: RemixSpec = { base: 'Sadaltager', input: ELIAS, name: 'Elias (Sadaltager remix)' }

interface VersionSpec {
  key: string
  label: string
  remix: RemixSpec
  style: string
  sampling: { temperature: number; seed: number }
}

const SPECS: readonly VersionSpec[] = [
  {
    key: 'sadaltager',
    label: 'A. Sadaltager as you heard it (lively)',
    remix: SADALTAGER,
    style: LIVELY,
    sampling: ROUND_ONE,
  },
  {
    key: 'steady-style',
    label: 'B. The same voice, a calmer delivery',
    remix: SADALTAGER,
    style: STEADY,
    sampling: CALM,
  },
  {
    key: 'toned-down',
    label: 'C. The voice itself made less dramatic',
    remix: { base: SADALTAGER, input: LESS_DRAMATIC, name: 'Elias (Sadaltager, less dramatic)' },
    style: STEADY,
    sampling: CALM,
  },
  {
    key: 'understated',
    label: 'D. Sadaltager remixed afresh from an understated description',
    remix: { base: 'Sadaltager', input: ELIAS_UNDERSTATED, name: 'Elias (Sadaltager, understated)' },
    style: STEADY,
    sampling: CALM,
  },
]

/** Lines in Elias's part, in our own words: a welcome, a name to pronounce, a teaching passage, an aside. */
const LINES = [
  'Ah, welcome. Pull up a chair: this shelf holds some of the finest chess books ever written.',
  'This one is Chess Fundamentals, by José Raúl Capablanca, written in 1921, the year he became world champion.',
  'In the opening, bring your pieces out quickly and toward the centre. Every move that develops a piece makes the next decision easier.',
  'And every move you waste, my friend, is a gift to your opponent.',
  'A lovely idea, isn’t it? Simple, clear, and very hard to meet.',
  'Now, your coach will show you what that means on the board.',
]

interface Version {
  key: string
  label: string
  /** Absent when its remix could not be made; the page says why. */
  voice?: GeminiVoice
}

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

const keyFound = await readApiKey(KEY_NAME)
if (!keyFound) {
  console.error(missingKey(KEY_NAME))
  process.exit(1)
}
const apiKey = keyFound
await mkdir(TAKES, { recursive: true })

/** Why a version could not be made as planned, shown on the page. */
const problems = new Map<string, string>()
const remixes: Record<string, string> = JSON.parse(await readFile(REMIXES, 'utf8').catch(() => '{}'))

/** The stored voice for `spec`, made (its base first) only when no earlier run stored it. */
async function remixFor(spec: RemixSpec): Promise<string> {
  const base = typeof spec.base === 'string' ? spec.base : await remixFor(spec.base)
  const cacheKey = `${base}|${spec.input}`
  const stored = remixes[cacheKey]
  if (stored) return stored
  const id = await createRemix({ apiKey }, base, spec.input, spec.name)
  remixes[cacheKey] = id
  await writeFile(REMIXES, `${JSON.stringify(remixes, null, 1)}\n`)
  console.log(`Stored ${spec.name} as ${id}`)
  return id
}

const versions: Version[] = []
for (const spec of SPECS) {
  try {
    // oxlint-disable-next-line no-await-in-loop -- remixes are stored one at a time
    const id = await remixFor(spec.remix)
    versions.push({
      key: spec.key,
      label: spec.label,
      voice: { id, style: spec.style, ...spec.sampling, together: LINES.length },
    })
  } catch (error) {
    // Remixes need a paid Gemini project; say why on the page rather than stopping the run.
    problems.set(spec.key, error instanceof Error ? error.message : String(error))
    versions.push({ key: spec.key, label: spec.label })
  }
}

const takeOf = (voice: GeminiVoice, text: string) =>
  resolve(
    TAKES,
    `${createHash('sha256')
      .update(`${voiceFingerprint(voice)}|together=${voice.together}|${text}`)
      .digest('hex')
      .slice(0, 16)}.mp3`,
  )
const measureOf = (take: string) => take.replace(/\.mp3$/, '.json')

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
for (const { key, voice } of versions) {
  if (!voice) continue
  const missing: string[] = []
  for (const text of LINES) {
    // oxlint-disable-next-line no-await-in-loop -- a handful of file checks
    if (!(await exists(takeOf(voice, text)))) missing.push(text)
  }
  if (missing.length === 0) continue
  try {
    // A take that had to be cut again is still a good take, so a failed cut is only logged.
    // oxlint-disable-next-line no-await-in-loop -- one request at a time keeps within the rate limits
    const clips = await speakTogether(speak, missing, voice, (parts, error) =>
      console.log(`  ${key}: ${parts.length} lines spoken again (${error.message})`),
    )
    for (const [i, text] of missing.entries()) {
      const clip = clips[i]
      if (!clip) throw new Error(`No clip for "${text}"`)
      // oxlint-disable-next-line no-await-in-loop
      await keep(takeOf(voice, text), clip, text)
    }
    console.log(`${key}: ${missing.length} line(s), ${requests} requests so far`)
  } catch (error) {
    if (error instanceof DailyQuotaError) {
      stoppedBy = error
      break
    }
    // One version failing should not cost the others.
    problems.set(key, error instanceof Error ? error.message : String(error))
  }
}

await rm(OUTPUT, { recursive: true, force: true })
await mkdir(OUTPUT, { recursive: true })

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const range = (values: readonly number[], unit: string) =>
  `${Math.min(...values)} to ${Math.max(...values)} ${unit}`
const columns: string[] = []
for (const version of versions) {
  const cells: string[] = []
  const measures: Measure[] = []
  for (const [index, text] of LINES.entries()) {
    const take = version.voice && takeOf(version.voice, text)
    const file = `${version.key}-${index + 1}.mp3`
    // oxlint-disable-next-line no-await-in-loop -- a few dozen small files
    if (take && (await exists(take))) {
      // oxlint-disable-next-line no-await-in-loop
      await copyFile(take, resolve(OUTPUT, file))
      // oxlint-disable-next-line no-await-in-loop
      const measured = await readFile(measureOf(take), 'utf8').catch(() => undefined)
      if (measured) measures.push(JSON.parse(measured) as Measure)
      cells.push(`<li><p>${escape(text)}</p><audio controls preload="none" src="${file}"></audio></li>`)
    } else {
      cells.push(`<li><p>${escape(text)}</p><p class="missing">Not recorded yet</p></li>`)
    }
  }
  const stats =
    measures.length > 0
      ? `<p class="stats">Pace ${range(
          measures.map((m) => m.charsPerSecond),
          'letters/s',
        )} · pitch ${range(
          measures.map((m) => m.pitch),
          'Hz',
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
  `<!doctype html><meta charset="utf-8"><title>Elias's voice</title>
<style>
body{font:15px system-ui;margin:2rem;background:#26282b;color:#d8d6cc}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1.5rem}
h2{font-size:1rem}li{margin:.8rem 0}p{margin:0 0 .3rem}audio{width:100%}.missing{color:#e0a060}
.stats{font-size:.85rem;color:#a8a69c}button{font:inherit;padding:.4rem .8rem;cursor:pointer}
blockquote{max-width:60rem;color:#a8a69c;margin:1rem 0}
</style>
<h1>Elias's voice</h1>
<p>The same six lines in each voice, levelled to the same loudness. Press <b>Play all in order</b> and choose the
one that sounds most like Elias. Pace is in letters per second: higher is faster.</p>
<blockquote>${escape(ELIAS)}</blockquote>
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
      ? `Stopped: the daily quota of ${KEY_NAME} is used up (${stoppedBy.message}). Run the same command after midnight Pacific time to finish.`
      : `Stopped: ${stoppedBy instanceof Error ? stoppedBy.message : String(stoppedBy)}`,
  )
  process.exitCode = 1
}
