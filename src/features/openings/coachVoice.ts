import { z } from 'zod'

/**
 * The coach's recorded lines (built by `npm run data:voice`). A manifest maps each
 * line's text to a small JSON file holding the MP3 as base64: audio files are grabbed by
 * download managers, so speech travels as JSON, like the board sounds. Without recordings
 * the manifest is empty and lessons stay silent.
 */

const VOICE_BASE = `${import.meta.env.BASE_URL}audio/coach/`

const manifestSchema = z.object({
  version: z.literal(3),
  voice: z.object({
    id: z.string(),
    style: z.string(),
    temperature: z.number().optional(),
    seed: z.number().optional(),
    together: z.number().optional(),
  }),
  lines: z.record(z.string(), z.string().regex(/^[0-9a-f]{16}\.json$/)),
})

export interface VoiceManifest {
  /** Lines with a recording. */
  readonly size: number
  /** The recording of a line, if there is one. */
  urlOf(text: string): string | undefined
}

export const SILENT: VoiceManifest = { size: 0, urlOf: () => undefined }

export function decodeVoiceManifest(data: unknown, base = VOICE_BASE): VoiceManifest {
  const { lines } = manifestSchema.parse(data)
  const files = new Map(Object.entries(lines))
  return {
    size: files.size,
    urlOf: (text) => {
      const file = files.get(text)
      return file ? `${base}${file}` : undefined
    },
  }
}

let pending: Promise<VoiceManifest> | undefined

/** Loads the manifest once; with no recordings (or no network), lessons are silent. */
export function loadVoiceManifest(fetchImpl: typeof fetch = fetch): Promise<VoiceManifest> {
  pending ??= fetchImpl(`${VOICE_BASE}manifest.json`)
    .then(async (response) => (response.ok ? decodeVoiceManifest(await response.json()) : SILENT))
    .catch(() => {
      // Try again on the next lesson; meanwhile, stay silent.
      pending = undefined
      return SILENT
    })
  return pending
}

const clipSchema = z.object({ mp3: z.string().min(1) })

/** The MP3 bytes inside a recording file. */
export function decodeVoiceClip(data: unknown): ArrayBuffer {
  const binary = atob(clipSchema.parse(data).mp3)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}
