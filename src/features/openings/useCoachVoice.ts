import { useEffect, useState } from 'react'
import { decodeVoiceClip, type VoiceManifest } from './coachVoice'

type AudioContextConstructor = new () => AudioContext

/** What happened to the last line asked for; `null` while nothing is playing or loading has not finished. */
export type VoiceStatus = { text: string; state: 'playing' | 'ended' | 'failed' } | null

/**
 * Plays one recording at a time through the Web Audio API, which needs no media element a
 * download manager could intercept. Decoded recordings are kept, so going back is instant.
 * A newer `say` or a `stop` cancels anything still loading.
 */
class VoicePlayer {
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

export interface CoachVoiceOptions {
  /** The line to say; a new value interrupts the previous one. */
  text: string | null
  enabled: boolean
  manifest: VoiceManifest
  /** 0–1, shared with the board sounds. */
  volume: number
}

/** Reads the coach's latest line aloud; `replay` says it again. */
export function useCoachVoice({ text, enabled, manifest, volume }: CoachVoiceOptions) {
  const [status, setStatus] = useState<VoiceStatus>(null)
  const [player] = useState(() => new VoicePlayer(setStatus))
  const url = enabled && text ? manifest.urlOf(text) : undefined
  const current = url !== undefined && status?.text === text ? status.state : null

  useEffect(() => {
    if (!url || !text) return
    void player.say(url, text, volume)
    return () => player.stop()
  }, [player, url, text, volume])

  useEffect(() => () => player.close(), [player])

  return {
    /** The current line will be read aloud (it has a recording and the voice is on). */
    reading: url !== undefined,
    speaking: current === 'playing',
    /** The current line has been read to the end, or could not be played. */
    finished: current === 'ended' || current === 'failed',
    /** Whether any recordings exist, so the voice switch is worth showing. */
    available: manifest.size > 0,
    /** Whether the current line has a recording to replay. */
    canReplay: url !== undefined,
    replay: () => {
      if (url && text) void player.say(url, text, volume)
    },
  }
}
