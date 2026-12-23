/**
 * Turning screencast frames into a steady video. The browser sends a frame only when the page
 * changes, each with the time it was drawn, so a frame is shown until the next one arrives: an
 * ffmpeg concat list with each frame's duration keeps the timing exact, still pages included.
 */

export interface Frame {
  file: string
  /** When the frame was drawn, in seconds on the browser's clock. */
  time: number
}

/** Shortest duration given to a frame, so a burst of frames never produces a zero-length entry. */
const MIN_FRAME_SECONDS = 0.001

/**
 * An ffconcat list showing `frames` from `start` for `length` seconds. Frames before `start`
 * are dropped except the latest, which shows what was on screen at `start`.
 */
export function concatList(frames: readonly Frame[], start: number, length: number): string {
  const end = start + length
  const sorted = frames.toSorted((a, b) => a.time - b.time)
  const firstShown = Math.max(
    0,
    sorted.findLastIndex((frame) => frame.time <= start),
  )
  const shown = sorted.slice(firstShown).filter((frame) => frame.time < end)
  if (shown.length === 0) throw new Error('No frames to show')
  const lines = ['ffconcat version 1.0']
  for (const [i, frame] of shown.entries()) {
    const from = Math.max(start, frame.time)
    const to = Math.min(end, shown[i + 1]?.time ?? end)
    lines.push(`file '${frame.file.replaceAll('\\', '/').replaceAll("'", "'\\''")}'`)
    lines.push(`duration ${Math.max(MIN_FRAME_SECONDS, to - from).toFixed(4)}`)
  }
  // The concat demuxer ignores the last entry's duration unless the file is listed again.
  const last = shown.at(-1) as Frame
  lines.push(`file '${last.file.replaceAll('\\', '/').replaceAll("'", "'\\''")}'`)
  return `${lines.join('\n')}\n`
}
