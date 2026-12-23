/**
 * Records Viktor's narration for the tutorial videos, one clip per scene.
 *
 *   npm run video:voice                     every video in docs/video
 *   npm run video:voice -- introduction     one video (several may be named)
 *
 * The scenes come from docs/video/<name>-script.md (./lib/videoScript.ts). Each scene's words are
 * spoken in the coach's own voice (COACH.voice), several scenes to a request and checked word for
 * word, exactly as `npm run data:voice` records the lessons (the Hinglish video in the same voice,
 * told the language, with its English words checked), so the videos sound like the app and
 * share its daily quota sparingly. Clips are kept in .cache/video-voice/<hash>.wav, named after a
 * hash of the voice and the words, so after editing a script only the changed scenes are spoken
 * again. Each run writes media/<name>/narration.json: the scenes in order with their clip and its
 * length, which `npm run video:scenes` films to and `npm run video:build` assembles.
 */
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { COACH } from '../src/features/coach/persona.ts'
import {
  createSpeaker,
  createTranscriber,
  DailyQuotaError,
  decodeWav,
  encodeWav,
  recordingName,
  type GeminiVoice,
  type Speech,
} from './lib/gemini.ts'
import { levelLoudness } from './lib/loudness.ts'
import { groupTexts, speakTogether, type CheckClip } from './lib/together.ts'
import {
  mediaDir,
  narrationPath,
  videoNames,
  VIDEO_VOICE_CACHE,
  type Narration,
  GUIDES,
  SHORTS,
  type VideoName,
} from './lib/videoFiles.ts'
import { parseVideoScript } from './lib/videoScript.ts'
import { exists, MISSING_KEY, readApiKey, writeAtomically } from './lib/voiceApp.ts'
import { checkWords } from './lib/wordCheck.ts'

/** Longest text spoken in one request, as for the lessons. */
const MAX_CHARACTERS_TOGETHER = 900

interface VideoVoice {
  voice: GeminiVoice & { together: number }
  /** How the word check transcribes a clip, when it is not plain English. */
  transcription?: string
}

const ENGLISH: VideoVoice = { voice: COACH.voice }
/**
 * Viktor's voice, told the language. The script writes Hindi words in Devanagari and English ones in
 * Latin letters, and so does the transcript; the word check compares words in Latin letters only,
 * so it checks the English words of each scene, in order.
 */
const HINGLISH: VideoVoice = {
  voice: { ...COACH.voice, style: 'calm and encouraging, in natural conversational Hinglish' },
  transcription:
    'Transcribe this Hinglish speech (Hindi mixed with English) exactly, word for word, as plain text. ' +
    'Write Hindi words in Devanagari and English words in Latin letters, as an Indian speaker would ' +
    'type them. Write only what is said: no notes, no timestamps, nothing added or tidied.',
}
const VOICES: Record<VideoName, VideoVoice> = {
  ...(Object.fromEntries([...GUIDES, ...SHORTS].map((name) => [name, ENGLISH])) as Record<
    (typeof GUIDES)[number] | (typeof SHORTS)[number],
    VideoVoice
  >),
  introduction: ENGLISH,
  preferences: ENGLISH,
  'feature-tour': ENGLISH,
  hinglish: HINGLISH,
}

const names = videoNames(process.argv.slice(2))
const onRetry = (ms: number, reason: string) =>
  console.log(`  ${reason}; trying again in ${Math.round(ms / 1000)}s`)
const clipPath = ({ voice }: VideoVoice, text: string) =>
  resolve(VIDEO_VOICE_CACHE, `${recordingName(voice, text)}.wav`)

await mkdir(VIDEO_VOICE_CACHE, { recursive: true })
const scripts = await Promise.all(
  names.map(async (name) => ({
    name,
    scenes: parseVideoScript(await readFile(resolve('docs/video', `${name}-script.md`), 'utf8')),
  })),
)

/** The scenes still to record, by voice. */
const missing = new Map<VideoVoice, string[]>()
for (const { name, scenes } of scripts) {
  const voice = VOICES[name]
  const texts = missing.get(voice) ?? []
  for (const { narration } of scenes) {
    // oxlint-disable-next-line no-await-in-loop -- a few dozen cheap file checks
    if (!texts.includes(narration) && !(await exists(clipPath(voice, narration)))) texts.push(narration)
  }
  missing.set(voice, texts)
}
const toRecord = [...missing.values()].reduce((sum, texts) => sum + texts.length, 0)
console.log(`${names.join(', ')}: ${toRecord} scene(s) to record.`)

let stoppedBy: unknown
if (toRecord > 0) {
  const apiKey = await readApiKey()
  if (!apiKey) {
    console.error(MISSING_KEY)
    process.exit(1)
  }
  let requests = 0
  const speakOnce = createSpeaker({ apiKey, onRetry })
  const speak = (text: string, settings: GeminiVoice) => {
    requests += 1
    return speakOnce(text, settings)
  }
  let done = 0
  recording: for (const [spec, texts] of missing) {
    const transcribe = createTranscriber({ apiKey, onRetry, instruction: spec.transcription })
    const check: CheckClip = async (clip: Speech, text) => {
      const heard = await transcribe(clip)
      const result = checkWords(text, heard)
      if (!result.ok) console.log(`  word check failed for "${text.slice(0, 60)}"; speaking it again`)
      else if (spec.transcription) console.log(`  heard: ${heard}`)
      return result.ok
    }
    for (const group of groupTexts(texts, spec.voice.together, MAX_CHARACTERS_TOGETHER)) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- one request at a time keeps within the rate limits
        const clips = await speakTogether(
          speak,
          group,
          spec.voice,
          (failed, error) =>
            console.log(`  ${failed.length} scenes could not be cut apart (${error.message}); halving`),
          { clip: check },
        )
        for (const [i, text] of group.entries()) {
          const clip = clips[i]
          if (!clip) throw new Error(`No clip for "${text}"`)
          const levelled = {
            samples: levelLoudness(clip.samples, clip.sampleRate),
            sampleRate: clip.sampleRate,
          }
          // oxlint-disable-next-line no-await-in-loop
          await writeAtomically(clipPath(spec, text), encodeWav(levelled))
        }
      } catch (error) {
        stoppedBy = error
        break recording
      }
      done += group.length
      console.log(`[${done}/${toRecord}, ${requests} requests] "${group[0]?.slice(0, 50)}"`)
    }
  }
}

for (const { name, scenes } of scripts) {
  const entries: Narration['scenes'] = []
  for (const scene of scenes) {
    const path = clipPath(VOICES[name], scene.narration)
    // oxlint-disable-next-line no-await-in-loop -- a few dozen small files
    if (!(await exists(path))) continue
    // oxlint-disable-next-line no-await-in-loop
    const { samples, sampleRate } = decodeWav(await readFile(path))
    entries.push({ ...scene, clip: path, seconds: samples.length / sampleRate })
  }
  const narration: Narration = { video: name, complete: entries.length === scenes.length, scenes: entries }
  // oxlint-disable-next-line no-await-in-loop -- four videos at most
  await mkdir(mediaDir(name), { recursive: true })
  // oxlint-disable-next-line no-await-in-loop
  await writeAtomically(narrationPath(name), `${JSON.stringify(narration, null, 1)}\n`)
  // Rounded first, so 59.7 seconds reads 1:00, not 0:60.
  const total = Math.round(entries.reduce((sum, entry) => sum + entry.seconds, 0))
  console.log(
    `${name}: ${entries.length} of ${scenes.length} scenes recorded, ${Math.floor(total / 60)}:` +
      `${String(total % 60).padStart(2, '0')} of narration.`,
  )
}

if (stoppedBy !== undefined) {
  console.error(
    stoppedBy instanceof DailyQuotaError
      ? `Stopped: the Gemini daily quota is used up (${stoppedBy.message}). Run the same command again after midnight Pacific time.`
      : `Stopped: ${stoppedBy instanceof Error ? stoppedBy.message : String(stoppedBy)}`,
  )
  process.exitCode = 1
}
