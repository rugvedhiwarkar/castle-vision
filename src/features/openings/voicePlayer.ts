import { decodeVoiceClip } from './coachVoice'

type AudioContextConstructor = new () => AudioContext

/** What happened to the last line asked for; `null` while nothing is playing or loading has not finished. */
export type VoiceStatus = { text: string; state: 'playing' | 'ended' | 'failed' } | null

/**
 * Plays one recording at a time through the Web Audio API, which needs no media element a
 * download manager could intercept. Decoded recordings are kept, so going back is instant.
 * A newer `say` or a `stop` cancels anything still loading.
 */
export class VoicePlayer {
  readonly #onStatus: (status: VoiceStatus) => void
  readonly #buffers = new Map<string, Promise<AudioBuffer>>()
  #context: AudioContext | null = null
  #source: AudioBufferSourceNode | null = null
  /** Identifies the latest request; older ones finish loading but stay quiet. */
  #request = 0

  constructor(onStatus: (status: VoiceStatus) => void) {
    this.#onStatus = onStatus
  }

  async say(url: string, text: string, volume: number): Promise<void> {
    this.stop()
    const request = this.#request
    const Context = (globalThis as { AudioContext?: AudioContextConstructor }).AudioContext
    if (!Context) {
      this.#onStatus({ text, state: 'failed' })
      return
    }
    this.#context ??= new Context()
    const context = this.#context
    try {
      await context.resume()
      const buffer = await this.#load(context, url)
      if (request !== this.#request) return
      const gain = context.createGain()
      gain.gain.value = volume
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(gain).connect(context.destination)
      source.addEventListener('ended', () => {
        if (this.#source !== source) return
        this.#source = null
        this.#onStatus({ text, state: 'ended' })
      })
      this.#source = source
      this.#onStatus({ text, state: 'playing' })
      source.start()
    } catch {
      // A missing or broken recording: the line is read silently, and the lesson must not wait for it.
      if (request === this.#request) this.#onStatus({ text, state: 'failed' })
    }
  }

  /** Fetches a recording ahead of time, so that `say` starts at once. */
  preload(url: string): void {
    const Context = (globalThis as { AudioContext?: AudioContextConstructor }).AudioContext
    if (!Context) return
    this.#context ??= new Context()
    this.#load(this.#context, url).catch(() => undefined)
  }

  stop(): void {
    this.#request += 1
    const source = this.#source
    this.#source = null
    source?.stop()
    this.#onStatus(null)
  }

  close(): void {
    this.stop()
    void this.#context?.close()
    this.#context = null
  }

  #load(context: AudioContext, url: string): Promise<AudioBuffer> {
    let buffer = this.#buffers.get(url)
    if (!buffer) {
      buffer = fetch(url)
        .then((response) => response.json() as Promise<unknown>)
        .then((data) => context.decodeAudioData(decodeVoiceClip(data)))
      buffer.catch(() => this.#buffers.delete(url))
      this.#buffers.set(url, buffer)
    }
    return buffer
  }
}
