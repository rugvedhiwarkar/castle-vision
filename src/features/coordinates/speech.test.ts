import { describe, expect, it, vi } from 'vitest'
import { SILENT, type VoiceManifest } from '@/features/openings/coachVoice'
import type { VoiceStatus } from '@/features/openings/voicePlayer'
import { chooseVoice, createRecordedVoice, createSquareVoice, spokenSquare, type SquareVoice } from './speech'
import { SQUARE_LINES } from './squareLines'

const voice = (lang: string, localService = true) =>
  ({ lang, localService }) as unknown as SpeechSynthesisVoice

function fakeSpeech(voices: SpeechSynthesisVoice[]) {
  return {
    getVoices: () => voices,
    speak: vi.fn<(utterance: SpeechSynthesisUtterance) => void>(),
    cancel: vi.fn<() => void>(),
    addEventListener: vi.fn<() => void>(),
    removeEventListener: vi.fn<() => void>(),
  }
}

const utterance = (text: string) => ({ text }) as unknown as SpeechSynthesisUtterance

describe('spokenSquare', () => {
  it('separates the letter from the number', () => {
    expect(spokenSquare('e4')).toBe('E, 4')
  })
})

describe('chooseVoice', () => {
  it('prefers an offline English voice', () => {
    const offline = voice('en-IN')
    expect(chooseVoice([voice('hi-IN'), voice('en-US', false), offline])).toBe(offline)
  })

  it('falls back to any voice, or none', () => {
    const hindi = voice('hi-IN')
    expect(chooseVoice([hindi])).toBe(hindi)
    expect(chooseVoice([])).toBeNull()
  })
})

describe('createSquareVoice', () => {
  it('is ready only when the browser has voices', () => {
    expect(createSquareVoice(fakeSpeech([]), utterance).isReady()).toBe(false)
    expect(createSquareVoice(fakeSpeech([voice('en-GB')]), utterance).isReady()).toBe(true)
    expect(createSquareVoice(undefined, utterance).isReady()).toBe(false)
  })

  it('cuts off the previous square before saying the next', () => {
    const speech = fakeSpeech([voice('en-GB')])
    createSquareVoice(speech, utterance).say('g7')
    expect(speech.cancel).toHaveBeenCalledOnce()
    expect(speech.speak.mock.calls[0]?.[0]).toMatchObject({ text: 'G, 7', lang: 'en-GB' })
  })

  it('stays silent without speech support', () => {
    expect(() => createSquareVoice(undefined, utterance).say('a1')).not.toThrow()
  })
})

const recordings: VoiceManifest = { size: 64, urlOf: (text) => `/audio/${text}json` }

async function setUp(manifest: VoiceManifest) {
  const fallback = {
    subscribe: () => () => undefined,
    isReady: () => false,
    prepare: () => undefined,
    say: vi.fn<SquareVoice['say']>(),
    stop: vi.fn<SquareVoice['stop']>(),
  }
  const player = {
    say: vi.fn<(url: string, text: string, volume: number) => Promise<void>>(async () => undefined),
    stop: vi.fn<() => void>(),
    preload: vi.fn<(url: string) => void>(),
  }
  const reports: ((status: VoiceStatus) => void)[] = []
  const recorded = createRecordedVoice({
    loadManifest: async () => manifest,
    createPlayer: (onStatus) => {
      reports.push(onStatus)
      return player
    },
    volume: () => 0.5,
    fallback,
  })
  const listener = vi.fn<() => void>()
  recorded.subscribe(listener)
  await Promise.resolve()
  await Promise.resolve()
  return { recorded, fallback, player, listener, report: reports[0] }
}

describe('createRecordedVoice', () => {
  it('has a line for each of the 64 squares', () => {
    expect(new Set(SQUARE_LINES).size).toBe(64)
    expect(SQUARE_LINES).toContain('A4.')
  })

  it('says squares in the coach’s recordings, never the browser voice', async () => {
    const { recorded, fallback, player, listener } = await setUp(recordings)
    expect(listener).toHaveBeenCalled()
    expect(recorded.isReady()).toBe(true)
    recorded.say('e4')
    expect(player.say).toHaveBeenCalledWith('/audio/E4.json', 'E4.', 0.5)
    expect(fallback.say).not.toHaveBeenCalled()
  })

  it('fetches every square once a drill needs the voice, and not before', async () => {
    const { recorded, player } = await setUp(recordings)
    expect(player.preload).not.toHaveBeenCalled()
    recorded.prepare()
    recorded.prepare()
    expect(player.preload).toHaveBeenCalledTimes(64)
  })

  it('falls back to the browser when a recording is missing or fails', async () => {
    const silent = await setUp(SILENT)
    expect(silent.recorded.isReady()).toBe(false)
    silent.recorded.say('b2')
    expect(silent.fallback.say).toHaveBeenCalledWith('b2')

    const broken = await setUp(recordings)
    broken.recorded.say('c3')
    broken.report?.({ text: 'C3.', state: 'failed' })
    expect(broken.fallback.say).toHaveBeenCalledWith('c3')
  })
})
