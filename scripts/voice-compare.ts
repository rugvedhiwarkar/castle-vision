/**
 * A listening test for recording bubbles together.
 *
 *   npm run voice:compare -- opening-principles/introduction
 *
 * Records one chapter in groups (5 bubbles per request, or VOICE_TOGETHER), with every clip
 * checked word for word, and writes a page beside the recordings lessons play today. Nothing
 * here touches those recordings or the lesson manifest, so the course is unchanged whatever
 * the result. Takes are kept in .cache/voice-compare, so a run stopped by the daily quota
 * resumes where it left off. The page is public/voice-compare/index.html (git-ignored); after
 * `npm run build` it is at http://localhost:4173/voice-compare/.
 *
 * Exits with 2 when the daily quota stopped it, so a scheduled run can try again.
 */
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createSpeaker, createTranscriber, DailyQuotaError, recordingName } from './lib/gemini.ts'
import { levelLoudness } from './lib/loudness.ts'
import { toMp3 } from './lib/mp3.ts'
import { groupTexts, speakTogether, type CheckClip, type Speak } from './lib/together.ts'
import { exists, loadApp, MISSING_KEY, readApiKey, writeAtomically } from './lib/voiceApp.ts'
import { comparePageHtml, type CompareBubble } from './lib/voiceCompare.ts'
import { distinctLines, selectChapters } from './lib/voiceLines.ts'
import { checkWords } from './lib/wordCheck.ts'

const OUTPUT = resolve('public/voice-compare')
const TAKES = resolve('.cache/voice-compare')
const APP_AUDIO = resolve('public/audio/coach')
const MAX_CHARACTERS_TOGETHER = 900

const onRetry = (ms: number, reason: string) =>
  console.log(`  ${reason}; trying again in ${Math.round(ms / 1000)}s`)

const chapter = process.argv[2] ?? 'opening-principles/introduction'
const groupSize = Math.max(2, Number(process.env['VOICE_TOGETHER'] ?? 5) || 5)
const app = await loadApp()
const lines = distinctLines(selectChapters(app.chapters, [chapter]))
const voice = { ...app.voice, together: groupSize }
const takeOf = (text: string) =>
  resolve(TAKES, `${recordingName(voice, `together|${app.speakable(text)}`)}.mp3`)
const notesFile = resolve(TAKES, 'respoken.json')

await mkdir(TAKES, { recursive: true })
const respoken = new Set<string>(
  await readFile(notesFile, 'utf8')
    .then((text) => JSON.parse(text) as string[])
    .catch(() => []),
)
const missing: string[] = []
for (const text of lines) {
  // oxlint-disable-next-line no-await-in-loop -- a few dozen file checks
  if (!(await exists(takeOf(text)))) missing.push(text)
}

let requests = 0
let problem: string | undefined
let exitCode = 0
if (missing.length > 0) {
  const apiKey = await readApiKey()
  if (!apiKey) {
    console.error(MISSING_KEY)
    process.exit(1)
  }
  const speakOnce = createSpeaker({ apiKey, onRetry })
  const transcribe = createTranscriber({ apiKey, onRetry })
  const speak: Speak = (text, settings) => {
    requests += 1
    return speakOnce(text, settings)
  }
  const check: CheckClip = async (clip, text) => {
    const heard = await transcribe(clip)
    const result = checkWords(text, app.speakable(heard))
    if (!result.ok) console.log(`  word check failed: "${text.slice(0, 60)}" / heard "${heard.slice(0, 60)}"`)
    return result.ok
  }
  try {
    for (const group of groupTexts(missing, groupSize, MAX_CHARACTERS_TOGETHER)) {
      const bySpeech = new Map(group.map((text) => [app.speakable(text), text]))
      // oxlint-disable-next-line no-await-in-loop -- one request at a time keeps within the rate limits
      const clips = await speakTogether(
        speak,
        group.map((text) => app.speakable(text)),
        voice,
        (texts, error) => console.log(`  ${texts.length} bubbles could not be cut apart (${error.message})`),
        {
          clip: check,
          onCheckFailed: (spoken) => respoken.add(bySpeech.get(spoken) ?? spoken),
        },
      )
      for (const [i, text] of group.entries()) {
        const clip = clips[i]
        if (!clip) throw new Error(`No clip for "${text}"`)
        // oxlint-disable-next-line no-await-in-loop
        const mp3 = await toMp3(levelLoudness(clip.samples, clip.sampleRate), clip.sampleRate)
        // oxlint-disable-next-line no-await-in-loop
        await writeAtomically(takeOf(text), mp3)
      }
      // oxlint-disable-next-line no-await-in-loop
      await writeAtomically(notesFile, JSON.stringify([...respoken]))
      console.log(`${group.length} bubble(s) recorded, ${requests} requests so far`)
    }
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error)
    exitCode = error instanceof DailyQuotaError ? 2 : 1
    console.error(`Stopped: ${problem}`)
  }
}

await rm(OUTPUT, { recursive: true, force: true })
await mkdir(OUTPUT, { recursive: true })
const manifest = await readFile(resolve(APP_AUDIO, 'manifest.json'), 'utf8')
  .then((text) => (JSON.parse(text) as { lines: Record<string, string> }).lines)
  .catch((): Record<string, string> => ({}))
const bubbles: CompareBubble[] = []
for (const [index, text] of lines.entries()) {
  const bubble: CompareBubble = { text, respoken: respoken.has(text) }
  const appFile = manifest[text]
  if (appFile) {
    bubble.alone = `alone-${index + 1}.mp3`
    // oxlint-disable-next-line no-await-in-loop -- a few dozen small files
    const clip = JSON.parse(await readFile(resolve(APP_AUDIO, appFile), 'utf8')) as { mp3: string }
    // oxlint-disable-next-line no-await-in-loop
    await writeFile(resolve(OUTPUT, bubble.alone), Buffer.from(clip.mp3, 'base64'))
  }
  // oxlint-disable-next-line no-await-in-loop
  if (await exists(takeOf(text))) {
    bubble.together = `together-${index + 1}.mp3`
    // oxlint-disable-next-line no-await-in-loop
    await copyFile(takeOf(text), resolve(OUTPUT, bubble.together))
  }
  bubbles.push(bubble)
}
await writeFile(
  resolve(OUTPUT, 'index.html'),
  comparePageHtml({ chapter, groupSize, requests, problem, bubbles }),
)
console.log(`${requests} voice requests. Page written to ${resolve(OUTPUT, 'index.html')}`)
process.exitCode = exitCode
