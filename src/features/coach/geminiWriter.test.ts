import { describe, expect, it, vi } from 'vitest'
import { answerText, failureOf, geminiRequest, geminiWriter, splitEvents } from './geminiWriter'
import { GEMINI_MODEL } from './persistence'

const ask = { system: 'You are the coach.', content: 'Facts.' }

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const answer = (text: string) => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] })

describe('geminiRequest', () => {
  it('sends the instructions as the system instruction and the task as the user turn', () => {
    expect(geminiRequest(ask)).toEqual({
      systemInstruction: { parts: [{ text: 'You are the coach.' }] },
      contents: [{ role: 'user', parts: [{ text: 'Facts.' }] }],
    })
  })

  it('asks for JSON in the given shape', () => {
    expect(geminiRequest({ ...ask, format: { schema: { type: 'object' } } })).toMatchObject({
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: { type: 'object' } },
    })
  })
})

describe('answerText', () => {
  it('joins the answer’s text, leaving out its thinking', () => {
    const body = {
      candidates: [{ content: { parts: [{ text: 'Planning…', thought: true }, { text: ' Fine play. ' }] } }],
    }
    expect(answerText(body)).toBe('Fine play.')
  })

  it('reports a declined request', () => {
    expect(() => answerText({ promptFeedback: { blockReason: 'SAFETY' } })).toThrow('Gemini declined')
    expect(() => answerText({ candidates: [{ finishReason: 'SAFETY' }] })).toThrow('Gemini declined')
  })
})

describe('failureOf', () => {
  it('tells a rejected key from a used-up allowance and other errors', () => {
    const invalid = {
      error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' },
    }
    expect(failureOf(400, invalid).message).toContain('Your Gemini API key was not accepted')
    expect(failureOf(403, {}).message).toContain('not accepted')
    expect(failureOf(429, {}).message).toContain('allowance')
    expect(failureOf(500, {}).message).toBe('Gemini reported an error (500).')
    expect(failureOf(400, { error: { message: 'Bad schema' } }).message).toBe(
      'Gemini reported an error (400).',
    )
  })
})

describe('geminiWriter', () => {
  it('posts to the model with the key in a header and returns the text', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => reply(200, answer('Well played.')))
    const writer = geminiWriter('test-key', fetch)
    expect(await writer.draft(ask)).toBe('Well played.')
    expect(writer).toMatchObject({ name: 'Gemini', model: GEMINI_MODEL })
    const [url, init] = fetch.mock.calls[0] ?? []
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    )
    expect(init?.headers).toMatchObject({ 'x-goog-api-key': 'test-key' })
    expect(JSON.parse(String(init?.body))).toEqual(geminiRequest(ask))
  })

  it('streams the text as it comes when asked to', async () => {
    const pieces = [
      answer('Your middle'),
      answer('game needs work.'),
      { candidates: [{ finishReason: 'STOP' }] },
    ]
    // Events split across reads, with Windows line ends, as a network may deliver them.
    const wire = pieces.map((piece) => `data: ${JSON.stringify(piece)}\r\n\r\n`).join('')
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const bytes = new TextEncoder().encode(wire)
        controller.enqueue(bytes.slice(0, 30))
        controller.enqueue(bytes.slice(30))
        controller.close()
      },
    })
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(stream, { status: 200 }))
    const seen: string[] = []
    const text = await geminiWriter('k', fetch).draft({ ...ask, onText: (snapshot) => seen.push(snapshot) })
    expect(text).toBe('Your middlegame needs work.')
    expect(seen).toEqual(['Your middle', 'Your middlegame needs work.', 'Your middlegame needs work.'])
    expect(String(fetch.mock.calls[0]?.[0])).toContain(':streamGenerateContent?alt=sse')
  })

  it('stops a stream that Gemini declines partway', async () => {
    const wire = `data: ${JSON.stringify(answer('Well'))}\n\ndata: ${JSON.stringify({ candidates: [{ finishReason: 'SAFETY' }] })}\n\n`
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(wire, { status: 200 }))
    await expect(geminiWriter('k', fetch).draft({ ...ask, onText: () => {} })).rejects.toThrow(
      'Gemini declined',
    )
  })

  it('explains a failed request and a lost connection', async () => {
    await expect(geminiWriter('k', async () => reply(429, {})).draft(ask)).rejects.toThrow('allowance')
    const offline = vi.fn<typeof globalThis.fetch>(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(geminiWriter('k', offline).draft(ask)).rejects.toThrow('Could not reach Gemini')
  })

  it('lets a cancelled request through as a cancellation', async () => {
    const cancelled = vi.fn<typeof globalThis.fetch>(async () => {
      throw new DOMException('The operation was aborted.', 'AbortError')
    })
    await expect(geminiWriter('k', cancelled).draft(ask)).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('splitEvents', () => {
  it('returns the complete events and keeps the unfinished one for the next read', () => {
    expect(splitEvents('data: {"a":1}\n\ndata: {"b"')).toEqual({ events: ['{"a":1}'], rest: 'data: {"b"' })
    expect(splitEvents(': keep-alive\n\n')).toEqual({ events: [], rest: '' })
  })
})
