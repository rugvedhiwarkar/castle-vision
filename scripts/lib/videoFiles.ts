/** Where the tutorial videos' scripts, clips and pieces live, shared by the video scripts. */
import { resolve } from 'node:path'
import type { VideoScene } from './videoScript.ts'

/** The feature guides (docs/video/feature-guides-plan.md), in the order they are meant to be watched. */
export const GUIDES = [
  'guide-training-plan',
  'guide-coordinates',
  'guide-puzzles',
  'guide-puzzle-themes',
  'guide-puzzle-storm',
  'guide-puzzle-progress',
  'guide-woodpecker',
  'guide-courses',
  'guide-opening-review',
  'guide-opening-practice',
  'guide-opening-explorer',
  'guide-endgames',
  'guide-play',
  'guide-game-review',
  'guide-analysis-board',
] as const

/** The short upright clips for Reels and Shorts (docs/video/shorts-plan.md), in posting order. */
export const SHORTS = [
  'short-inside',
  'short-find-e5',
  'short-opera-game',
  'short-draw-or-win',
  'short-woodpecker',
  'short-queen-mate',
  'short-storm',
  'short-maia',
  'short-three-rules',
  'short-mistakes',
  'short-remember',
] as const

/**
 * The videos, in the order they are meant to be watched; each has docs/video/<name>-script.md and a
 * film file, scripts/video/<name>.ts.
 */
export const VIDEOS = [
  'introduction',
  'preferences',
  'feature-tour',
  'hinglish',
  ...GUIDES,
  ...SHORTS,
] as const
export type VideoName = (typeof VIDEOS)[number]

export const VIDEO_VOICE_CACHE = resolve('.cache/video-voice')

/** A video's recorded narration (media/<name>/narration.json), written by `npm run video:voice`. */
export interface Narration {
  video: VideoName
  /** Whether every scene has its clip; a video is filmed only when it does. */
  complete: boolean
  scenes: (VideoScene & { clip: string; seconds: number })[]
}

export const mediaDir = (name: VideoName) => resolve('media', name)
export const narrationPath = (name: VideoName) => resolve(mediaDir(name), 'narration.json')

const isVideo = (name: string): name is VideoName => (VIDEOS as readonly string[]).includes(name)

/** The videos named on the command line, or all of them. */
export function videoNames(args: readonly string[]): VideoName[] {
  if (args.length === 0) return [...VIDEOS]
  const unknown = args.filter((name) => !isVideo(name))
  if (unknown.length > 0)
    throw new Error(`Unknown video ${unknown.join(', ')}; the videos are ${VIDEOS.join(', ')}`)
  return args.filter(isVideo)
}
