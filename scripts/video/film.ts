/** What a video's film file (scripts/video/<name>.ts) describes, and what filming produces. */
import type { CaptionPlace, Director, FormatName } from '../lib/videoDirector.ts'

export interface SceneFilm {
  /** Off camera, before filming: open the right page, put the app in the right state. */
  before?: (director: Director) => Promise<void>
  /** On camera: what happens while Viktor speaks. */
  act: (director: Director) => Promise<void>
  /**
   * The narration the act's cues are written against, when it is not the scene's own: a scene
   * reused in another language finds each cue's place in the original and keeps that share of
   * the new clip.
   */
  cues?: string
  /** Where a tall clip's captions start this scene; under the middle unless the page needs that room. */
  captions?: CaptionPlace
}

export interface VideoFilm {
  /** Wide (1920×1080, the default) or tall (1080×1920, with captions), for Reels and Shorts. */
  format?: FormatName
  /** Off camera, once, in the video's fresh profile. */
  setup: (director: Director) => Promise<void>
  /** By scene number, as in docs/video/<name>-script.md. */
  scenes: Readonly<Record<number, SceneFilm>>
}

/** One filmed piece of a video, in media/<name>/pieces.json. */
export interface Piece {
  /** `<nn>` for a scene, `<nn>-card` for the chapter card before it. */
  id: string
  number: number
  file: string
  length: number
  /** The narration clip, for scenes; it starts LEAD_SECONDS in. */
  clip?: string
  clipSeconds?: number
}
