import { describe, expect, it, vi } from 'vitest'
import { moveSound } from './moveSound'
import { SoundPlayer } from './soundPlayer'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const AFTER_EXD5 = 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2'
const BEFORE_EXD5 = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'

describe('moveSound', () => {
  it('tells quiet moves, captures and checks apart', () => {
    expect(moveSound(START, AFTER_E4, false)).toBe('move')
    expect(moveSound(BEFORE_EXD5, AFTER_EXD5, false)).toBe('capture')
    expect(moveSound(BEFORE_EXD5, AFTER_EXD5, true)).toBe('check')
  })

  it('treats stepping back through a game as a move', () => {
    expect(moveSound(AFTER_EXD5, BEFORE_EXD5, false)).toBe('move')
  })
})

/** A minimal stand-in for the Web Audio graph. */
function fakeContext() {
  const started: number[] = []
  const context = {
    state: 'running',
    destination: {},
    resume: vi.fn<() => Promise<void>>(async () => undefined),
    decodeAudioData: vi.fn<() => Promise<AudioBuffer>>(async () => ({ duration: 0.1 }) as AudioBuffer),
    createBufferSource: () => {
      const node = { buffer: null, connect: (next: unknown) => next, start: () => started.push(1) }
      return node
    },
    createGain: () => ({ gain: { value: 0 }, connect: (next: unknown) => next }),
  }
  return { context: context as unknown as AudioContext, started }
}

describe('SoundPlayer', () => {
  it('fetches, decodes and plays a variation of the requested sound', async () => {
    const { context, started } = fakeContext()
    const pack = { version: 1, sounds: { 'capture-4': btoa('fake-ogg') } }
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => Response.json(pack))
    vi.stubGlobal('fetch', fetchMock)
    const player = new SoundPlayer('/app/', () => context)
    player.play('capture', () => 0.99)
    await vi.waitFor(() => expect(started).toHaveLength(1))
    expect(fetchMock).toHaveBeenCalledWith('/app/sounds/wood.v1.json')
    // The pack is fetched once, whatever is played next.
    player.play('move', () => 0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('stays silent when disabled or muted', () => {
    const { context } = fakeContext()
    const create = vi.fn<() => AudioContext>(() => context)
    const player = new SoundPlayer('/', create)
    player.configure({ enabled: false, volume: 1 })
    player.play('move')
    player.configure({ enabled: true, volume: 0 })
    player.play('move')
    expect(create).not.toHaveBeenCalled()
  })

  it('plays nothing without audio support', () => {
    expect(() => new SoundPlayer('/', null).play('move')).not.toThrow()
  })
})
