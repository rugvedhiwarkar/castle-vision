/**
 * Records the coach's voice for the lines the lessons show.
 *
 *   npm run data:voice                          every chapter
 *   npm run data:voice -- vienna                one course
 *   npm run data:voice -- vienna/gambit-ng8     one chapter (several may be named)
 *   npm run data:voice -- app/welcome           the welcome's lines (src/features/onboarding/script.ts)
 *   npm run data:voice -- app/squares           the 64 squares, for the coordinate trainer
 *
 * Each line is turned into speakable text (chess notation as words) and spoken by Gemini's
 * text-to-speech in the voice and style set in src/features/coach/persona.ts, then
 * compressed to MP3. Needs GEMINI_API_KEY in .env.local (a key from Google AI Studio).
 *
 * Recordings are kept in .cache/voice/<hash>.mp3, named after a hash of the voice settings
 * and spoken text, so after editing a course only changed lines are recorded again. The app
 * gets each recording as public/audio/coach/<hash>.json ({"mp3": base64}): download managers
 * grab audio files the browser asks for, so speech travels as JSON, like the board sounds.
 * manifest.json maps each line's text to its file; the app plays a line only when listed.
 * It lists every current line with a recording, so recording one chapter keeps the others;
 * files no line uses any more are deleted.
 *
 * Requests go one at a time. With `together` set in the voice (or VOICE_TOGETHER=5 for one
 * run), consecutive lines are spoken in one request and cut apart at the pauses: one tone
 * across them, and up to that many times fewer requests. Every clip cut from a group is then
 * transcribed by Gemini and compared with its text word for word (./lib/wordCheck.ts); a clip
 * that skipped or gained words is spoken again on its own.
 * Every recording is levelled to the same loudness. When the daily quota runs out, the run
 * stops, keeps what it recorded and says how many lines are left: run it again after the
 * quota resets.
 * Course code is loaded through Vite so the app's own lesson builder decides the lines.
 */
import { mkdir, readdir, readFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  createSpeaker,
  createTranscriber,
  DailyQuotaError,
  GEMINI_TTS_MODEL,
  recordingName,
} from './lib/gemini.ts'
import { levelLoudness } from './lib/loudness.ts'
import { toMp3 } from './lib/mp3.ts'
import { groupTexts, speakTogether, type CheckClip, type Speak } from './lib/together.ts'
import { chapterKey, manifestLines, planRecordings, selectChapters, staleFiles } from './lib/voiceLines.ts'
import { exists, loadApp, MISSING_KEY, readApiKey, writeAtomically } from './lib/voiceApp.ts'
import { checkWords } from './lib/wordCheck.ts'

const RECORDINGS = resolve('.cache/voice')
const OUTPUT = resolve('public/audio/coach')
const MANIFEST = 'manifest.json'
const MANIFEST_VERSION = 3
/** Longest text spoken in one request when bubbles are spoken together. */
const MAX_CHARACTERS_TOGETHER = 900

const app = await loadApp()
const { voice } = app
/** Bubbles per request: the voice's own setting, or VOICE_TOGETHER for this run. */
const together = Math.max(1, Number(process.env['VOICE_TOGETHER'] ?? voice.together ?? 1) || 1)
const selected = (() => {
  try {
    return selectChapters(app.chapters, process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    return process.exit(1)
  }
})()
const hashOf = (text: string) => recordingName(voice, app.speakable(text))
const recordingOf = (text: string) => resolve(RECORDINGS, `${hashOf(text)}.mp3`)
const fileOf = (text: string) => `${hashOf(text)}.json`

await mkdir(RECORDINGS, { recursive: true })
await mkdir(OUTPUT, { recursive: true })

const recorded = new Set<string>()
for (const text of new Set(app.chapters.flatMap((entry) => entry.lines))) {
  // oxlint-disable-next-line no-await-in-loop -- a few hundred cheap file checks
  if ((await exists(recordingOf(text))) || (await exists(resolve(OUTPUT, fileOf(text))))) recorded.add(text)
}
const isRecorded = (text: string) => recorded.has(text)
const plan = planRecordings(app.chapters, selected, fileOf, isRecorded)

console.log(
  `${plan.files.size} lines in ${app.chapters.length} chapters. Recording ${selected.map(chapterKey).join(', ') || 'nothing'}: ` +
    `${plan.toRecord.length} lines still to record with ${voice.id} (${GEMINI_TTS_MODEL}).`,
)

let stoppedBy: unknown
if (plan.toRecord.length > 0) {
  const apiKey = await readApiKey()
  if (!apiKey) {
    console.error(MISSING_KEY)
    process.exit(1)
  }
  const speakOnce = createSpeaker({
    apiKey,
    onRetry: (ms, reason) => console.log(`  ${reason}; trying again in ${Math.round(ms / 1000)}s`),
  })
  let requests = 0
  const speak: Speak = (text, settings) => {
    requests += 1
    return speakOnce(text, settings)
  }
  const transcribe = createTranscriber({
    apiKey,
    onRetry: (ms, reason) => console.log(`  ${reason}; trying again in ${Math.round(ms / 1000)}s`),
  })
  let respoken = 0
  const check: CheckClip = async (clip, text) => {
    // A transcript may write moves in notation ("dxe5"); read it the way the script was spoken.
    const result = checkWords(text, app.speakable(await transcribe(clip)))
    if (!result.ok)
      console.log(
        `  word check failed (${Math.round(result.errorRate * 100)}% of words differ, ` +
          `${result.longestGap} missing in a row, ${result.edgeExtras} extra at the ends): ` +
          `"${text.slice(0, 60)}"; speaking it again`,
      )
    return result.ok
  }
  let done = 0
  for (const group of groupTexts(plan.toRecord, together, MAX_CHARACTERS_TOGETHER)) {
    const started = performance.now()
    try {
      // oxlint-disable-next-line no-await-in-loop -- one request at a time keeps within the rate limits
      const clips = await speakTogether(
        speak,
        group.map((text) => app.speakable(text)),
        voice,
        (texts, error) =>
          console.log(`  ${texts.length} bubbles could not be cut apart (${error.message}); halving`),
        together > 1 ? { clip: check, onCheckFailed: () => (respoken += 1) } : undefined,
      )
      for (const [i, text] of group.entries()) {
        const clip = clips[i]
        if (!clip) throw new Error(`No clip for "${text}"`)
        const { samples, sampleRate } = clip
        // oxlint-disable-next-line no-await-in-loop
        const mp3 = await toMp3(levelLoudness(samples, sampleRate), sampleRate)
        // oxlint-disable-next-line no-await-in-loop
        await writeAtomically(recordingOf(text), mp3)
        recorded.add(text)
      }
    } catch (error) {
      stoppedBy = error
      break
    }
    done += group.length
    const seconds = ((performance.now() - started) / 1000).toFixed(1)
    console.log(
      `[${done}/${plan.toRecord.length}, ${requests} requests${respoken ? `, ${respoken} spoken again` : ''}] ` +
        `${seconds}s  ${group.length} bubble(s) from ` +
        `"${group[0]?.slice(0, 50)}"`,
    )
  }
}

for (const text of recorded) {
  const target = resolve(OUTPUT, fileOf(text))
  // oxlint-disable-next-line no-await-in-loop -- small files, written once
  if (await exists(target)) continue
  // oxlint-disable-next-line no-await-in-loop
  const mp3 = await readFile(recordingOf(text))
  // oxlint-disable-next-line no-await-in-loop
  await writeAtomically(target, JSON.stringify({ mp3: mp3.toString('base64') }))
}

const stale = staleFiles(await readdir(OUTPUT), plan.files, [MANIFEST])
await Promise.all(stale.map((file) => rm(resolve(OUTPUT, file))))
const lines = manifestLines(plan.files, isRecorded)
await writeAtomically(
  resolve(OUTPUT, MANIFEST),
  `${JSON.stringify({ version: MANIFEST_VERSION, voice, lines }, null, 1)}\n`,
)
console.log(
  `Wrote ${MANIFEST}: ${Object.keys(lines).length} of ${plan.files.size} lines have a recording` +
    `${stale.length > 0 ? `; removed ${stale.length} unused recordings` : ''}.`,
)
// `npm run serve` rebuilds on code changes only; files added to public/ reach it with a build.
console.log('Run `npm run build` so the app at http://localhost:4173 picks up the recordings.')

if (stoppedBy !== undefined) {
  const left = plan.toRecord.filter((text) => !isRecorded(text)).length
  if (stoppedBy instanceof DailyQuotaError) {
    console.error(
      `Stopped: the Gemini daily quota is used up (${stoppedBy.message}). ${left} lines are left; ` +
        'run the same command again after midnight Pacific time to record them.',
    )
  } else {
    console.error(
      `Stopped with ${left} lines left: ${stoppedBy instanceof Error ? stoppedBy.message : String(stoppedBy)}`,
    )
  }
  process.exitCode = 1
}
