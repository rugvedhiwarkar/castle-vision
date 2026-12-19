import { describe, expect, it, vi } from 'vitest'
import {
  audioOf,
  backOffMs,
  classifyFailure,
  createRemix,
  createSpeaker,
  createTranscriber,
  DailyQuotaError,
  decodeWav,
  encodeWav,
  GEMINI_TRANSCRIBE_MODEL,
  speechRequest,
  textOf,
  voiceFingerprint,
} from './gemini.ts'

const VOICE = { id: 'Bodi', style: 'calm and encouraging' }

/** A 16-bit PCM WAV holding the given frames (one array per frame, one value per channel). */
function wav(frames: readonly (readonly number[])[], sampleRate = 24_000, dataSize?: number): Uint8Array {
  const channels = frames[0]?.length ?? 1
  const data = frames.length * channels * 2
  const bytes = new Uint8Array(44 + data)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, value: string) =>
    [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + data, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * channels * 2, true)
  view.setUint16(32, channels * 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, dataSize ?? data, true)
  frames.flat().forEach((sample, i) => view.setInt16(44 + 2 * i, sample, true))
  return bytes
}

const audioResponse = (bytes: Uint8Array, mimeType = 'audio/wav') => ({
  status: 'completed',
  steps: [
    { type: 'user_input', content: [{ type: 'text' }] },
    {
      type: 'model_output',
      content: [{ type: 'audio', mime_type: mimeType, data: Buffer.from(bytes).toString('base64') }],
    },
  ],
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const quotaError = (quotaId: string, retryDelay?: string) => ({
  error: {
    code: 429,
    message: 'Resource exhausted',
    details: [
      { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
      ...(retryDelay ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay }] : []),
    ],
  },
})

describe('speechRequest', () => {
  it('sends the style beside the text, so it is never read aloud', () => {
    const request = speechRequest('Knight to f3.', VOICE)
    expect(request.input[0]?.content[0]).toEqual({
      type: 'text',
      text: 'Knight to f3.',
      annotations: [{ type: 'speech_metadata', style: 'calm and encouraging' }],
    })
    expect(request.generation_config.speech_config).toEqual([{ voice: 'Bodi' }])
    expect(request.response_format).toEqual({ type: 'audio' })
  })

  it('leaves the style out when there is none', () => {
    expect(speechRequest('Knight to f3.', { id: 'voice_abc123', style: '' }).input[0]?.content[0]).toEqual({
      type: 'text',
      text: 'Knight to f3.',
    })
  })

  it('sends a temperature and seed only when set', () => {
    expect(speechRequest('Knight to f3.', VOICE).generation_config).toEqual({
      speech_config: [{ voice: 'Bodi' }],
    })
    expect(speechRequest('Knight to f3.', { ...VOICE, temperature: 0, seed: 7 }).generation_config).toEqual({
      speech_config: [{ voice: 'Bodi' }],
      temperature: 0,
      seed: 7,
    })
  })

  it('names recordings after everything that changes the sound', () => {
    expect(voiceFingerprint(VOICE)).not.toBe(voiceFingerprint({ ...VOICE, style: 'brisk' }))
    expect(voiceFingerprint(VOICE)).not.toBe(voiceFingerprint({ ...VOICE, id: 'Kore' }))
    expect(voiceFingerprint(VOICE)).not.toBe(voiceFingerprint({ ...VOICE, temperature: 0.2 }))
    expect(voiceFingerprint({ ...VOICE, seed: 1 })).not.toBe(voiceFingerprint({ ...VOICE, seed: 2 }))
  })

  it('leaves unset options out of the name', () => {
    expect(voiceFingerprint(VOICE)).toBe('gemini|gemini-3.8-flash-tts|2|Bodi|calm and encouraging')
    // Grouped lines pass a word check or are spoken alone, so grouping keeps old recordings.
    expect(voiceFingerprint({ ...VOICE, together: 6 })).toBe(voiceFingerprint(VOICE))
  })
})

describe('audioOf', () => {
  it('finds the audio in the model output', () => {
    const response = audioResponse(new Uint8Array([1, 2]))
    expect(audioOf(response)).toEqual({ data: 'AQI=', mimeType: 'audio/wav' })
  })

  it('is undefined when the model returned no audio', () => {
    expect(
      audioOf({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text' }] }] }),
    ).toBeUndefined()
    expect(audioOf({ error: 'x' })).toBeUndefined()
    expect(audioOf(null)).toBeUndefined()
  })
})

describe('decodeWav', () => {
  it('reads 16-bit mono samples', () => {
    const { samples, sampleRate } = decodeWav(wav([[0], [16_384], [-32_768]]))
    expect(sampleRate).toBe(24_000)
    expect([...samples]).toEqual([0, 0.5, -1])
  })

  it('mixes stereo down to mono', () => {
    expect([...decodeWav(wav([[16_384, 0]], 48_000)).samples]).toEqual([0.25])
  })

  it('reads streamed files whose data size is a placeholder', () => {
    expect(decodeWav(wav([[0], [16_384]], 24_000, 0xffff_ffff)).samples).toHaveLength(2)
  })

  it('rejects anything else', () => {
    expect(() => decodeWav(new TextEncoder().encode('ID3 not a wav file'))).toThrow(/Not a WAV/)
  })
})

describe('classifyFailure', () => {
  it('stops on a used-up daily quota', () => {
    expect(
      classifyFailure(429, quotaError('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '30s')).kind,
    ).toBe('daily-quota')
    const interactions = {
      error: {
        code: 429,
        message:
          'Rate limit exceeded for model gemini-3.8-flash-tts (limit: 100 requests per day on Tier 1). ' +
          'Please retry in 15h23s or upgrade your tier at https://ai.dev/rate-limit.',
      },
    }
    expect(classifyFailure(429, [interactions]).kind).toBe('daily-quota')
  })

  it('waits as long as Google asks on a per-minute limit', () => {
    expect(classifyFailure(429, quotaError('GenerateRequestsPerMinutePerProjectPerModel', '37.5s'))).toEqual({
      kind: 'retry',
      message: 'HTTP 429: Resource exhausted',
      delayMs: 37_500,
    })
  })

  it('reads errors wrapped in a list', () => {
    expect(classifyFailure(429, [quotaError('GenerateRequestsPerDayPerProjectPerModel-FreeTier')]).kind).toBe(
      'daily-quota',
    )
  })

  it('retries server errors and gives up on bad requests', () => {
    expect(classifyFailure(503, undefined)).toEqual({ kind: 'retry', message: 'HTTP 503' })
    expect(classifyFailure(400, { error: { message: 'Invalid voice' } })).toEqual({
      kind: 'fatal',
      message: 'HTTP 400: Invalid voice',
    })
  })
})

describe('backOffMs', () => {
  it('doubles from 5 seconds up to 2 minutes, unless Google names a delay', () => {
    expect([1, 2, 3, 6, 10].map((attempt) => backOffMs(attempt))).toEqual([
      5_000, 10_000, 20_000, 120_000, 120_000,
    ])
    expect(backOffMs(1, 37_500)).toBe(38_500)
  })
})

/** A speaker whose requests get `responses` in turn, with waiting recorded instead of done. */
function setUp(...responses: (Response | Error)[]) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    const next = responses.shift()
    if (!next) throw new Error('No more responses')
    if (next instanceof Error) throw next
    return next
  })
  const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {})
  const speak = createSpeaker({ apiKey: 'test-key', fetch, sleep, maxAttempts: 3 })
  return { fetch, sleep, speak }
}

const noAudio = () => json({ status: 'completed', steps: [] })

describe('createSpeaker', () => {
  it('speaks a line with the key in a header', async () => {
    const { fetch, speak } = setUp(json(audioResponse(wav([[16_384]]))))
    expect([...(await speak('Hello.', VOICE)).samples]).toEqual([0.5])
    const [, init] = fetch.mock.calls[0] ?? []
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('test-key')
    expect(JSON.parse(String(init?.body)).input[0].content[0].text).toBe('Hello.')
  })

  it('waits and retries after a rate limit or a dropped connection', async () => {
    const { sleep, speak } = setUp(
      json(quotaError('GenerateRequestsPerMinutePerProjectPerModel', '20s'), 429),
      new Error('socket hang up'),
      json(audioResponse(wav([[0]]))),
    )
    await speak('Hello.', VOICE)
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([21_000, 10_000])
  })

  it('stops at once when the daily quota is used up', async () => {
    const { sleep, speak } = setUp(json(quotaError('GenerateRequestsPerDayPerProjectPerModel-FreeTier'), 429))
    await expect(speak('Hello.', VOICE)).rejects.toBeInstanceOf(DailyQuotaError)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('gives up after the last attempt', async () => {
    const { fetch, speak } = setUp(noAudio(), noAudio(), noAudio())
    await expect(speak('Hello.', VOICE)).rejects.toThrow(/no audio/)
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('does not retry a request Google rejects', async () => {
    const { fetch, speak } = setUp(json({ error: { message: 'API key not valid' } }, 400))
    await expect(speak('Hello.', VOICE)).rejects.toThrow('HTTP 400: API key not valid')
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

describe('createRemix', () => {
  it('stores a remix of a prebuilt voice and returns its id', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      json({ id: 'voice_s5rkyy97yjxb', sample_audio: {} }),
    )
    expect(await createRemix({ apiKey: 'test-key', fetch }, 'Bodi', 'Older and calmer.', 'Viktor')).toBe(
      'voice_s5rkyy97yjxb',
    )
    const [url, init] = fetch.mock.calls[0] ?? []
    expect(String(url)).toMatch(/\/v1beta\/voices$/)
    expect(JSON.parse(String(init?.body))).toEqual({
      store: true,
      voice: {
        model: 'gemini-3.8-flash-tts',
        type: 'prompted',
        display_name: 'Viktor',
        prompted: { base_voice: 'Bodi', input: 'Older and calmer.' },
      },
    })
  })

  it('reports Google’s reason when it refuses', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      json({ error: { message: 'Paid tier required' } }, 403),
    )
    await expect(createRemix({ apiKey: 'k', fetch }, 'Bodi', 'x', 'y')).rejects.toThrow(
      'HTTP 403: Paid tier required',
    )
  })
})

describe('transcribing for the word check', () => {
  it('sends a WAV that decodes to the same audio', () => {
    const speech = { samples: Float32Array.from([0, 0.5, -0.5, 1]), sampleRate: 24_000 }
    const decoded = decodeWav(encodeWav(speech))
    expect(decoded.sampleRate).toBe(24_000)
    expect([...decoded.samples].map((x) => Math.round(x * 100) / 100)).toEqual([0, 0.5, -0.5, 1])
  })

  it('reads the transcript, and retries a busy server', async () => {
    const answers = [
      new Response('{}', { status: 503 }),
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Knight to f3.' }] } }] })),
    ]
    const fetchImpl = vi.fn<typeof fetch>(async () => answers.shift() as Response)
    const transcribe = createTranscriber({ apiKey: 'k', fetch: fetchImpl, sleep: async () => {} })
    expect(await transcribe({ samples: new Float32Array(10), sampleRate: 24_000 })).toBe('Knight to f3.')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain(`${GEMINI_TRANSCRIBE_MODEL}:generateContent`)
  })

  it('finds no text in an empty answer', () => {
    expect(textOf({ candidates: [] })).toBeUndefined()
  })
})
