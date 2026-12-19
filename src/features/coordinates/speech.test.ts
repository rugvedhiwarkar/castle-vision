import { describe, expect, it, vi } from 'vitest'
import { chooseVoice, createSquareVoice, spokenSquare } from './speech'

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
