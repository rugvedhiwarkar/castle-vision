import type { Square } from '@/lib/chess/square'

const SPEECH_RATE = 1.05

/** Says squares aloud; a React external store for whether a voice is available. */
export interface SquareVoice {
  subscribe(listener: () => void): () => void
  isReady(): boolean
  say(square: Square): void
  stop(): void
}

type VoiceInfo = Pick<SpeechSynthesisVoice, 'lang' | 'localService'>
type Speech = Pick<
  SpeechSynthesis,
  'getVoices' | 'speak' | 'cancel' | 'addEventListener' | 'removeEventListener'
>

/** The pause after the letter stops engines from reading "A 1" as a word. */
export const spokenSquare = (square: Square): string =>
  `${square.charAt(0).toUpperCase()}, ${square.charAt(1)}`

/** An English voice if the device has one, preferring voices that work offline. */
export function chooseVoice<V extends VoiceInfo>(voices: readonly V[]): V | null {
  const english = voices.filter((voice) => voice.lang.toLowerCase().startsWith('en'))
  return english.find((voice) => voice.localService) ?? english[0] ?? voices[0] ?? null
}

/** Uses the browser's own speech, so the drill needs no recordings and works offline. */
export function createSquareVoice(
  speech: Speech | undefined,
  createUtterance: (text: string) => SpeechSynthesisUtterance,
): SquareVoice {
  return {
    subscribe(listener) {
      speech?.addEventListener('voiceschanged', listener)
      return () => speech?.removeEventListener('voiceschanged', listener)
    },
    // Browsers load their voices in the background, so this can turn true after page load.
    isReady: () => (speech?.getVoices().length ?? 0) > 0,
    say(square) {
      if (!speech) return
      const utterance = createUtterance(spokenSquare(square))
      const voice = chooseVoice(speech.getVoices())
      if (voice) {
        utterance.voice = voice
        utterance.lang = voice.lang
      }
      utterance.rate = SPEECH_RATE
      speech.cancel()
      speech.speak(utterance)
    },
    stop: () => speech?.cancel(),
  }
}

export const browserVoice: SquareVoice = createSquareVoice(
  typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis,
  (text) => new SpeechSynthesisUtterance(text),
)
