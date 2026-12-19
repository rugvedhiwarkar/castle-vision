/**
 * Board sounds (Kenney's CC0 wood impacts). Played through the Web Audio API, which
 * starts instantly and lets sounds overlap; each kind has a few recorded variations
 * picked at random, so repeated moves do not sound mechanical.
 *
 * The clips arrive as one JSON pack (public/sounds/wood.v1.json, built by
 * `npm run data:sounds`) rather than as .ogg files, which download managers intercept.
 */

export type SoundKind = 'move' | 'capture' | 'check' | 'end'

/** Recorded variations per kind, named `<kind>-<n>` in the pack. */
const VARIANTS: Readonly<Record<SoundKind, number>> = { move: 5, capture: 5, check: 3, end: 1 }

/** Ignore a repeat of the same sound within this window (one move can be reported twice). */
const DEBOUNCE_MS = 40

type AudioContextConstructor = new () => AudioContext

export class SoundPlayer {
  readonly #base: string
  readonly #createContext: (() => AudioContext) | null
  #context: AudioContext | null = null
  readonly #buffers = new Map<string, Promise<AudioBuffer | null>>()
  #pack: Promise<Readonly<Record<string, string>>> | null = null
  readonly #lastPlayed = new Map<SoundKind, number>()
  #enabled = true
  #volume = 0.7

  constructor(base: string, createContext: (() => AudioContext) | null) {
    this.#base = base
    this.#createContext = createContext
  }

  configure({ enabled, volume }: { enabled: boolean; volume: number }) {
    this.#enabled = enabled
    this.#volume = Math.min(1, Math.max(0, volume))
  }

  /**
   * Browsers keep audio suspended until the page has been interacted with; the first
   * click or key press resumes it, so the opponent's first move is heard.
   */
  unlockOnFirstGesture(target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window) {
    const unlock = () => {
      void this.#ensureContext()?.resume()
      target.removeEventListener('pointerdown', unlock)
      target.removeEventListener('keydown', unlock)
    }
    target.addEventListener('pointerdown', unlock)
    target.addEventListener('keydown', unlock)
  }

  play(kind: SoundKind, rng: () => number = Math.random): void {
    if (!this.#enabled || this.#volume === 0) return
    const now = performance.now()
    if (now - (this.#lastPlayed.get(kind) ?? Number.NEGATIVE_INFINITY) < DEBOUNCE_MS) return
    this.#lastPlayed.set(kind, now)

    const context = this.#ensureContext()
    if (!context) return
    if (context.state === 'suspended') void context.resume()
    const variant = Math.floor(rng() * VARIANTS[kind])
    void this.#buffer(context, `${kind}-${variant}`).then((buffer) => {
      if (!buffer) return
      const source = context.createBufferSource()
      const gain = context.createGain()
      source.buffer = buffer
      gain.gain.value = this.#volume
      source.connect(gain).connect(context.destination)
      source.start()
    })
  }

  #ensureContext(): AudioContext | null {
    if (!this.#context && this.#createContext) {
      try {
        this.#context = this.#createContext()
      } catch {
        // No audio output available: stay silent.
        return null
      }
    }
    return this.#context
  }

  /** The clips, base64-encoded by name; fetched once. A failed load can be retried. */
  #loadPack(): Promise<Readonly<Record<string, string>>> {
    this.#pack ??= fetch(`${this.#base}sounds/wood.v1.json`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(response.statusText))))
      .then((pack: { sounds?: Record<string, string> }) => pack.sounds ?? {})
      .catch((error: unknown) => {
        this.#pack = null
        throw error
      })
    return this.#pack
  }

  #buffer(context: AudioContext, name: string): Promise<AudioBuffer | null> {
    let pending = this.#buffers.get(name)
    if (!pending) {
      pending = this.#loadPack()
        .then((pack) => {
          const encoded = pack[name]
          if (!encoded) throw new Error(`No sound named ${name}`)
          const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))
          return context.decodeAudioData(bytes.buffer)
        })
        // A browser that cannot decode Ogg Vorbis (or a failed load) simply plays no sound.
        .catch(() => {
          this.#buffers.delete(name)
          return null
        })
      this.#buffers.set(name, pending)
    }
    return pending
  }
}

const AudioContextImpl: AudioContextConstructor | undefined =
  typeof window === 'undefined' ? undefined : (window.AudioContext as AudioContextConstructor | undefined)

/** The app-wide player. */
export const sounds = new SoundPlayer(
  import.meta.env.BASE_URL,
  AudioContextImpl ? () => new AudioContextImpl() : null,
)
