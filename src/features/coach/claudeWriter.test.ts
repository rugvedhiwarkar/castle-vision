import { APIConnectionError, AuthenticationError } from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import { claudeWriter, type CoachClient } from './claudeWriter'

type Reply = { text: string; stop?: string } | Error

/** Answers each request from `replies` in turn, streaming the text in two pieces. */
function fakeClient(replies: Reply[]) {
  const requests: Record<string, unknown>[] = []
  type Listener = (delta: string, snapshot: string) => void
  type FakeStream = { on: (event: 'text', listener: Listener) => void; finalMessage: () => Promise<unknown> }
  const stream = vi.fn<(params: Record<string, unknown>) => FakeStream>((params) => {
    requests.push(params)
    const reply = replies.shift() ?? new Error('No reply scripted')
    const listeners: Listener[] = []
    return {
      on: (_event: 'text', listener: Listener) => {
        listeners.push(listener)
      },
      finalMessage: async () => {
        if (reply instanceof Error) throw reply
        const half = Math.floor(reply.text.length / 2)
        for (const listener of listeners) {
          listener(reply.text.slice(0, half), reply.text.slice(0, half))
          listener(reply.text.slice(half), reply.text)
        }
        return {
          stop_reason: reply.stop ?? 'end_turn',
          content: [
            { type: 'thinking', thinking: '' },
            { type: 'text', text: reply.text },
          ],
        }
      },
    }
  })
  const client = { beta: { messages: { stream } } } as unknown as CoachClient
  return { client, requests }
}

const ask = { system: 'You are the coach.', content: 'Facts.' }

describe('claudeWriter', () => {
  it('streams the text and asks Opus at medium effort with the refusal fallback', async () => {
    const { client, requests } = fakeClient([{ text: 'Your middlegame needs work.' }])
    const seen: string[] = []
    const text = await claudeWriter(client, 'claude-opus-5-5').draft({ ...ask, onText: (s) => seen.push(s) })
    expect(text).toBe('Your middlegame needs work.')
    expect(seen.at(-1)).toBe(text)
    expect(requests[0]).toMatchObject({
      model: 'claude-opus-5-5',
      system: 'You are the coach.',
      messages: [{ role: 'user', content: 'Facts.' }],
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    })
  })

  it('sends Haiku requests without the Opus-only fallback', async () => {
    const { client, requests } = fakeClient([{ text: 'Fine.' }])
    await claudeWriter(client, 'claude-haiku-5-5').draft(ask)
    expect(requests[0]).not.toHaveProperty('fallbacks')
    expect(requests[0]).not.toHaveProperty('betas')
  })

  it('asks for JSON through structured outputs', async () => {
    const { client, requests } = fakeClient([{ text: '{}' }])
    await claudeWriter(client, 'claude-opus-5-5').draft({ ...ask, format: { schema: { type: 'object' } } })
    expect(requests[0]).toMatchObject({
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: { type: 'object' } } },
    })
  })

  it('explains refusals, a rejected key and a lost connection', async () => {
    const refusal = fakeClient([{ text: '', stop: 'refusal' }]).client
    await expect(claudeWriter(refusal, 'claude-opus-5-5').draft(ask)).rejects.toThrow('declined')
    const badKey = new AuthenticationError(401, undefined, 'invalid x-api-key', new Headers())
    await expect(claudeWriter(fakeClient([badKey]).client, 'claude-opus-5-5').draft(ask)).rejects.toThrow(
      'Your Claude API key was not accepted',
    )
    const offline = new APIConnectionError({ message: 'fetch failed' })
    await expect(claudeWriter(fakeClient([offline]).client, 'claude-opus-5-5').draft(ask)).rejects.toThrow(
      'Could not reach Claude',
    )
  })
})
