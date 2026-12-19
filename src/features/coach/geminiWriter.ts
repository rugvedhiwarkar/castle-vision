import { z } from 'zod'
import { GEMINI_MODEL } from './persistence'
import { CoachError, isAbort, type CoachWriter, type DraftRequest } from './writer'

/**
 * The coach writing with Google's Gemini, through its REST API with the player's own key (no SDK:
 * one request needs no more), streamed when the text is shown as it comes. Google offers a free allowance on its Flash models, which is why the
 * key guide suggests Gemini first.
 */

const API = 'https://generativelanguage.googleapis.com/v1beta'

/** The request body for one answer: the coach's instructions, the task, and JSON when asked. */
export function geminiRequest({
  system,
  content,
  format,
}: Pick<DraftRequest, 'system' | 'content' | 'format'>) {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: content }] }],
    ...(format
      ? { generationConfig: { responseMimeType: 'application/json', responseJsonSchema: format.schema } }
      : {}),
  }
}

const answerSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })),
          })
          .optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
})

/** Finish reasons that mean Gemini declined to answer rather than finished. */
const DECLINED = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION'])

/** One answer, or one streamed piece of it: its text (thinking left out) and whether Gemini declined. */
export function chunkOf(body: unknown): { text: string; declined: boolean } {
  const parsed = answerSchema.safeParse(body)
  if (!parsed.success) throw new CoachError('Gemini sent an answer the app could not read.')
  const { candidates, promptFeedback } = parsed.data
  const candidate = candidates?.[0]
  return {
    text: (candidate?.content?.parts ?? [])
      .filter((part) => !part.thought)
      .map((part) => part.text ?? '')
      .join(''),
    declined: Boolean(promptFeedback?.blockReason) || DECLINED.has(candidate?.finishReason ?? ''),
  }
}

const declined = () => new CoachError('Gemini declined to write this commentary.')

/** A whole answer's text; throws when Gemini declined. */
export function answerText(body: unknown): string {
  const chunk = chunkOf(body)
  if (chunk.declined) throw declined()
  return chunk.text.trim()
}

/**
 * The complete events in a server-sent-events buffer, each as its joined `data:` lines, and what is
 * left of the buffer for the next read.
 */
export function splitEvents(buffer: string): { events: string[]; rest: string } {
  const blocks = buffer.replaceAll('\r\n', '\n').split('\n\n')
  const rest = blocks.pop() ?? ''
  const events = blocks
    .map((block) =>
      block
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n'),
    )
    .filter((data) => data !== '')
  return { events, rest }
}

/** Reads a streamed answer, passing on the text so far, until Gemini finishes or declines. */
async function readStream(body: ReadableStream<Uint8Array>, onText: (text: string) => void): Promise<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- a stream is read one piece after another
    const { done, value } = await reader.read()
    buffer += decoder.decode(value, { stream: !done })
    const { events, rest } = splitEvents(done ? `${buffer}\n\n` : buffer)
    buffer = rest
    for (const data of events) {
      let parsed: unknown
      try {
        parsed = JSON.parse(data)
      } catch {
        throw new CoachError('Gemini sent an answer the app could not read.')
      }
      const chunk = chunkOf(parsed)
      if (chunk.declined) throw declined()
      text += chunk.text
      onText(text.trimStart())
    }
    if (done) return text.trim()
  }
}

const errorSchema = z.object({
  error: z.object({
    message: z.string().optional(),
    status: z.string().optional(),
    details: z.array(z.looseObject({ reason: z.string().optional() })).optional(),
  }),
})

/** A failed request in plain words, from its status and error body. */
export function failureOf(status: number, body: unknown): CoachError {
  const parsed = errorSchema.safeParse(body)
  const error = parsed.success ? parsed.data.error : undefined
  const badKey =
    status === 401 ||
    status === 403 ||
    (status === 400 &&
      ((error?.details ?? []).some((detail) => detail.reason === 'API_KEY_INVALID') ||
        /api key/i.test(error?.message ?? '')))
  if (badKey) return new CoachError('Your Gemini API key was not accepted. Check it in Preferences.')
  if (status === 429) {
    return new CoachError('Gemini is busy or your allowance for today is used up. Try again later.')
  }
  return new CoachError(`Gemini reported an error (${status}).`)
}

export function geminiWriter(apiKey: string, fetchImpl: typeof fetch = fetch): CoachWriter {
  return {
    name: 'Gemini',
    model: GEMINI_MODEL,
    draft: async (request: DraftRequest) => {
      // Text shown as it comes needs the streaming endpoint; data read at the end does not.
      const { onText } = request
      const endpoint = onText ? 'streamGenerateContent?alt=sse' : 'generateContent'
      let response: Response
      try {
        response = await fetchImpl(`${API}/models/${GEMINI_MODEL}:${endpoint}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(geminiRequest(request)),
          signal: request.signal,
        })
      } catch (error) {
        if (isAbort(error)) throw error
        throw new CoachError('Could not reach Gemini. Check your internet connection.')
      }
      if (!response.ok) throw failureOf(response.status, await response.json().catch(() => undefined))
      if (onText && response.body) return readStream(response.body, onText)
      return answerText(await response.json().catch(() => undefined))
    },
  }
}
