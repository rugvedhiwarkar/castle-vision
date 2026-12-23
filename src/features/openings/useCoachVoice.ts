import { useEffect, useState } from 'react'
import type { VoiceManifest } from './coachVoice'
import { VoicePlayer, type VoiceStatus } from './voicePlayer'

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
