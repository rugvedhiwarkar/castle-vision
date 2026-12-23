/**
 * Speech from Gemini's text-to-speech models, for recording the coach's lessons.
 *
 * Requests go through the Interactions API, which takes the delivery style as metadata
 * beside the text: the model reads the text verbatim, so a style written into the text
 * itself could be read aloud. A unary request answers with a complete WAV file (24 kHz,
 * 16-bit, mono).
 *
 * Rate limits: a 429 that names a per-day quota ends the run (the quota resets at midnight
 * Pacific time); any other 429 or server error is retried after the delay Google asks for,
 * or with exponential back-off when it names none.
 */
import { createHash } from 'node:crypto'
import { z } from 'zod'

/** Google's recommended model for expressive single-speaker narration (docs, 2026-11). */
export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts'

const API = 'https://generativelanguage.googleapis.com/v1beta'

/**
 * Bump whenever the request or the audio processing changes, so every line is recorded
 * again: it is part of each recording's name.
 */
const RENDER_VERSION = 2 // 2: levelled to one loudness

export interface GeminiVoice {
  /** A prebuilt Gemini voice (e.g. Bodi) or a stored one (`voice_…`, e.g. a remix). */
  id: string
  /**
   * How the lines are delivered, in a few plain words; empty for none. Who the speaker is
   * (age, character) belongs in the voice: in the style it makes the voice drift.
   */
  style: string
  /** Sampling temperature; lower keeps the delivery steadier from one request to the next. */
  temperature?: number
  /** A fixed decoding seed, so the same text comes out the same way each time. */
  seed?: number
  /**
   * Up to this many consecutive bubbles are spoken in one request and cut apart at the
   * pauses (see ./together.ts): one tone per request, and fewer requests. 1 when unset.
   */
  together?: number
}

export interface Speech {
  /** Mono samples from -1 to 1. */
  samples: Float32Array
  sampleRate: number
}

/**
 * Everything that changes how a line sounds, for naming recordings; unset options are left
 * out. `together` is not part of it: a line spoken in a group passes the word check
 * (./wordCheck.ts) or is spoken again alone, so switching it on keeps every recording made
 * without it.
 */
export const voiceFingerprint = (voice: GeminiVoice): string =>
  `gemini|${GEMINI_TTS_MODEL}|${RENDER_VERSION}|${voice.id}|${voice.style}` +
  (voice.temperature === undefined ? '' : `|t=${voice.temperature}`) +
  (voice.seed === undefined ? '' : `|seed=${voice.seed}`)

/** A recording's file name (without extension): a hash of the voice settings and spoken text. */
export const recordingName = (voice: GeminiVoice, spoken: string): string =>
  createHash('sha256')
    .update(`${voiceFingerprint(voice)}|${spoken}`)
    .digest('hex')
    .slice(0, 16)

export function speechRequest(text: string, voice: GeminiVoice) {
  return {
    model: GEMINI_TTS_MODEL,
    input: [
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text,
            ...(voice.style ? { annotations: [{ type: 'speech_metadata', style: voice.style }] } : {}),
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: voice.id }],
      ...(voice.temperature === undefined ? {} : { temperature: voice.temperature }),
      ...(voice.seed === undefined ? {} : { seed: voice.seed }),
    },
  }
}

const interactionSchema = z.object({
  status: z.string().optional(),
  steps: z
    .array(
      z.object({
        type: z.string(),
        content: z
          .array(
            z.object({ type: z.string(), data: z.string().optional(), mime_type: z.string().optional() }),
          )
          .optional(),
      }),
    )
    .optional(),
})

/** The audio in an interaction's output, or undefined when the model returned none. */
export function audioOf(response: unknown): { data: string; mimeType: string } | undefined {
  const parsed = interactionSchema.safeParse(response)
  if (!parsed.success) return undefined
  const audio = (parsed.data.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .findLast((part) => part.type === 'audio' && part.data)
  return audio?.data ? { data: audio.data, mimeType: audio.mime_type ?? 'audio/wav' } : undefined
}

const ascii = (bytes: Uint8Array, offset: number) =>
  String.fromCharCode(...bytes.subarray(offset, offset + 4))

/** Decodes a 16-bit PCM WAV file, mixing any channels down to mono. */
export function decodeWav(bytes: Uint8Array): Speech {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 12 || ascii(bytes, 0) !== 'RIFF' || ascii(bytes, 8) !== 'WAVE') {
    throw new Error('Not a WAV file')
  }
  let format: { channels: number; sampleRate: number; bits: number; encoding: number } | undefined
  let offset = 12
  while (offset + 8 <= bytes.length) {
    const id = ascii(bytes, offset)
    const declared = view.getUint32(offset + 4, true)
    const start = offset + 8
    // Streamed WAVs may declare a placeholder size; the data then runs to the end.
    const size = Math.min(declared, bytes.length - start)
    if (id === 'fmt ') {
      format = {
        encoding: view.getUint16(start, true),
        channels: view.getUint16(start + 2, true),
        sampleRate: view.getUint32(start + 4, true),
        bits: view.getUint16(start + 14, true),
      }
    } else if (id === 'data') {
      if (!format) throw new Error('WAV data comes before its format')
      if (format.encoding !== 1 || format.bits !== 16) {
        throw new Error(`Unsupported WAV encoding ${format.encoding}, ${format.bits}-bit`)
      }
      const { channels, sampleRate } = format
      const frames = Math.floor(size / (2 * channels))
      const samples = new Float32Array(frames)
      for (let frame = 0; frame < frames; frame += 1) {
        let sum = 0
        for (let channel = 0; channel < channels; channel += 1) {
          sum += view.getInt16(start + 2 * (frame * channels + channel), true)
        }
        samples[frame] = sum / channels / 32_768
      }
      return { samples, sampleRate }
    }
    offset = start + size + (size % 2)
  }
  throw new Error('WAV file has no audio data')
}

/** A 16-bit PCM mono WAV file of `speech`, for sending a recording back to Gemini to transcribe. */
export function encodeWav({ samples, sampleRate }: Speech): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, value: string) => {
    for (const [i, char] of [...value].entries()) bytes[offset + i] = char.charCodeAt(0)
  }
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (const [i, sample] of samples.entries()) {
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32_767), true)
  }
  return bytes
}

/** Thrown when a per-day quota is used up: retrying before it resets only wastes time. */
export class DailyQuotaError extends Error {
  override name = 'DailyQuotaError'
}

const errorSchema = z.object({
  error: z.object({
    message: z.string().optional(),
    details: z
      .array(
        z.looseObject({
          '@type': z.string().optional(),
          retryDelay: z.string().optional(),
          violations: z.array(z.looseObject({ quotaId: z.string().optional() })).optional(),
        }),
      )
      .optional(),
  }),
})

export type Failure =
  | { kind: 'daily-quota'; message: string }
  | { kind: 'retry'; message: string; delayMs?: number }
  | { kind: 'fatal'; message: string }

/** Decides what to do about a failed request, from its status and error body. */
export function classifyFailure(status: number, body: unknown): Failure {
  // Some endpoints wrap the error in a one-element list.
  const parsed = errorSchema.safeParse(Array.isArray(body) ? body[0] : body)
  const error = parsed.success ? parsed.data.error : undefined
  const message = `HTTP ${status}${error?.message ? `: ${error.message}` : ''}`
  const details = error?.details ?? []
  if (status === 429) {
    const quotas = details
      .flatMap((detail) => detail.violations ?? [])
      .map((violation) => violation.quotaId ?? '')
    // The quota is named in the details or, for the Interactions API, only in the message.
    if ([...quotas, error?.message ?? ''].some((text) => /per ?day/i.test(text))) {
      return { kind: 'daily-quota', message }
    }
    const delay = details.map((detail) => /^(\d+(?:\.\d+)?)s$/.exec(detail.retryDelay ?? '')).find(Boolean)
    return delay
      ? { kind: 'retry', message, delayMs: Math.ceil(Number(delay[1]) * 1000) }
      : { kind: 'retry', message }
  }
  if (status === 408 || status >= 500) return { kind: 'retry', message }
  return { kind: 'fatal', message }
}

/** Waits after the given failed attempt (1-based): Google's delay plus a second, else 5 s doubling to 2 min. */
export const backOffMs = (attempt: number, requested?: number): number =>
  requested === undefined ? Math.min(120_000, 5_000 * 2 ** (attempt - 1)) : requested + 1_000

export interface SpeakerOptions {
  apiKey: string
  fetch?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  /** Told about each wait before a retry, to report it. */
  onRetry?: (waitMs: number, reason: string) => void
  maxAttempts?: number
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Returns a function that speaks one line, retrying transient failures. */
export function createSpeaker({
  apiKey,
  fetch: fetchImpl = fetch,
  sleep = wait,
  onRetry,
  maxAttempts = 6,
}: SpeakerOptions): (text: string, voice: GeminiVoice) => Promise<Speech> {
  return async (text, voice) => {
    for (let attempt = 1; ; attempt += 1) {
      let failure: Failure
      try {
        // oxlint-disable-next-line no-await-in-loop -- retries must wait for the previous attempt
        const response = await fetchImpl(`${API}/interactions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(speechRequest(text, voice)),
        })
        // oxlint-disable-next-line no-await-in-loop
        const body: unknown = await response.json().catch(() => undefined)
        if (response.ok) {
          const audio = audioOf(body)
          if (audio?.mimeType.startsWith('audio/wav')) return decodeWav(Buffer.from(audio.data, 'base64'))
          failure = audio
            ? { kind: 'fatal', message: `Unexpected audio format ${audio.mimeType}` }
            : { kind: 'retry', message: 'The model returned no audio' }
        } else {
          failure = classifyFailure(response.status, body)
        }
      } catch (error) {
        failure = { kind: 'retry', message: error instanceof Error ? error.message : String(error) }
      }
      if (failure.kind === 'daily-quota') throw new DailyQuotaError(failure.message)
      if (failure.kind === 'fatal' || attempt >= maxAttempts) throw new Error(failure.message)
      const waitMs = backOffMs(attempt, failure.delayMs)
      onRetry?.(waitMs, failure.message)
      // oxlint-disable-next-line no-await-in-loop
      await sleep(waitMs)
    }
  }
}

/** The text model that transcribes recordings for the word check (listed for the project's key, 2026-11). */
export const GEMINI_TRANSCRIBE_MODEL = 'gemini-3.8-flash'

/** How speech is transcribed for the word check, unless a transcriber is told otherwise. */
export const ENGLISH_TRANSCRIPTION =
  'Transcribe this English speech exactly, word for word, as plain text. Write only what is ' +
  'said: no notes, no timestamps, nothing added or tidied.'

export function transcribeRequest(wav: Uint8Array, instruction = ENGLISH_TRANSCRIPTION) {
  return {
    contents: [
      {
        role: 'user',
        parts: [
          { text: instruction },
          { inline_data: { mime_type: 'audio/wav', data: Buffer.from(wav).toString('base64') } },
        ],
      },
    ],
    generationConfig: { temperature: 0 },
  }
}

const transcriptSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }).optional(),
      }),
    )
    .optional(),
})

/** The text of a generateContent answer, or undefined when there is none. */
export function textOf(response: unknown): string | undefined {
  const parsed = transcriptSchema.safeParse(response)
  if (!parsed.success) return undefined
  const text = (parsed.data.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('')
  return text.trim() === '' ? undefined : text
}

/** Returns a function that transcribes a recording, retrying transient failures as the speaker does. */
export function createTranscriber({
  apiKey,
  fetch: fetchImpl = fetch,
  sleep = wait,
  onRetry,
  maxAttempts = 6,
  instruction,
}: SpeakerOptions & { instruction?: string }): (speech: Speech) => Promise<string> {
  return async (speech) => {
    const body = JSON.stringify(transcribeRequest(encodeWav(speech), instruction))
    for (let attempt = 1; ; attempt += 1) {
      let failure: Failure
      try {
        // oxlint-disable-next-line no-await-in-loop -- retries must wait for the previous attempt
        const response = await fetchImpl(`${API}/models/${GEMINI_TRANSCRIBE_MODEL}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body,
        })
        // oxlint-disable-next-line no-await-in-loop
        const answer: unknown = await response.json().catch(() => undefined)
        if (response.ok) {
          // A recording can be silent; an empty transcript is then the honest answer.
          return textOf(answer) ?? ''
        }
        failure = classifyFailure(response.status, answer)
      } catch (error) {
        failure = { kind: 'retry', message: error instanceof Error ? error.message : String(error) }
      }
      if (failure.kind === 'daily-quota') throw new DailyQuotaError(failure.message)
      if (failure.kind === 'fatal' || attempt >= maxAttempts) throw new Error(failure.message)
      const waitMs = backOffMs(attempt, failure.delayMs)
      onRetry?.(waitMs, failure.message)
      // oxlint-disable-next-line no-await-in-loop
      await sleep(waitMs)
    }
  }
}

/**
 * A request to store a remix of a prebuilt voice: `input` describes lasting changes (age,
 * timbre, baseline delivery) relative to `base`. Stored voices last a year from their last use.
 */
export function remixRequest(base: string, input: string, displayName: string) {
  return {
    store: true,
    voice: {
      model: GEMINI_TTS_MODEL,
      type: 'prompted',
      display_name: displayName,
      prompted: { base_voice: base, input },
    },
  }
}

const storedVoiceSchema = z.object({ id: z.string().regex(/^voice_\w+$/) })

/** Stores a remix of a prebuilt voice and returns its id (`voice_…`). */
export async function createRemix(
  { apiKey, fetch: fetchImpl = fetch }: Pick<SpeakerOptions, 'apiKey' | 'fetch'>,
  base: string,
  input: string,
  displayName: string,
): Promise<string> {
  const response = await fetchImpl(`${API}/voices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(remixRequest(base, input, displayName)),
  })
  const body: unknown = await response.json().catch(() => undefined)
  if (!response.ok) throw new Error(classifyFailure(response.status, body).message)
  return storedVoiceSchema.parse(body).id
}
