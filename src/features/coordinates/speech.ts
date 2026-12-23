import { loadVoiceManifest, type VoiceManifest } from '@/features/openings/coachVoice'
import { VoicePlayer, type VoiceStatus } from '@/features/openings/voicePlayer'
import { SQUARES, type Square } from '@/lib/chess/square'
import { preferencesStore } from '@/preferences/persistence'
import { squareLine } from './squareLines'

const SPEECH_RATE = 1.05

/** Says squares aloud; a React external store for whether a voice is available. */
export interface SquareVoice {
  subscribe(listener: () => void): () => void
  isReady(): boolean
  /** Gets the voice ready to answer without a delay, before a drill that uses it. */
  prepare(): void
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

/** The browser's own speech: the stand-in for a square whose recording is missing or cannot be loaded. */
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
    prepare: () => undefined,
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

const browserVoice: SquareVoice = createSquareVoice(
  typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis,
  (text) => new SpeechSynthesisUtterance(text),
)

export interface RecordedVoiceDeps {
  loadManifest: () => Promise<VoiceManifest>
  createPlayer: (onStatus: (status: VoiceStatus) => void) => Pick<VoicePlayer, 'say' | 'stop' | 'preload'>
  /** 0–1, read as each square is said. */
  volume: () => number
  fallback: SquareVoice
}

/** The coach's own voice, from his recordings (`npm run data:voice -- app/squares`). */
export function createRecordedVoice({
  loadManifest,
  createPlayer,
  volume,
  fallback,
}: RecordedVoiceDeps): SquareVoice {
  const listeners = new Set<() => void>()
  let manifest: VoiceManifest | null = null
  let wanted: Square | null = null
  let prepared = false
  const player = createPlayer((status) => {
    // A round is on the clock, so a square whose recording fails is still said.
    if (status?.state === 'failed' && wanted !== null) fallback.say(wanted)
  })
  const urlOf = (square: Square) => manifest?.urlOf(squareLine(square))
  const preload = () => {
    if (!prepared || manifest === null) return
    for (const square of SQUARES) {
      const url = urlOf(square)
      if (url) player.preload(url)
    }
  }
  const load = async () => {
    if (manifest !== null) return
    const loaded = await loadManifest()
    if (loaded.size === 0) return
    manifest = loaded
    preload()
    for (const listener of listeners) listener()
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      const unsubscribe = fallback.subscribe(listener)
      void load()
      return () => {
        listeners.delete(listener)
        unsubscribe()
      }
    },
    isReady: () => urlOf('a1') !== undefined || fallback.isReady(),
    prepare() {
      if (prepared) return
      prepared = true
      preload()
    },
    say(square) {
      fallback.stop()
      const url = urlOf(square)
      if (!url) {
        fallback.say(square)
        return
      }
      wanted = square
      void player.say(url, squareLine(square), volume())
    },
    stop() {
      wanted = null
      player.stop()
      fallback.stop()
    },
  }
}

export const coachSquareVoice: SquareVoice = createRecordedVoice({
  loadManifest: loadVoiceManifest,
  createPlayer: (onStatus) => new VoicePlayer(onStatus),
  volume: () => preferencesStore.get().soundVolume,
  fallback: browserVoice,
})
