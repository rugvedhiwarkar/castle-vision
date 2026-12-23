/** On screen for the short "Mate with king and queen" (docs/video/short-queen-mate-script.md). */
import { skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { analyse, endScene, playLine } from './shorts.ts'

/** The Endgame Fundamentals lesson's position and its eight-move mate. */
const START = '8/8/8/3k4/8/8/8/Q3K3 w - - 0 1'

export const film: VideoFilm = {
  format: 'tall',
  setup: skipWelcome,
  scenes: {
    1: {
      before: async (d) => {
        await analyse(d, START)
      },
      act: async (d) => {
        await d.point(await d.square('a1'))
        await d.cue('Can you mate')
        await d.point(await d.square('d5'))
      },
    },
    2: {
      act: async (d) => {
        await playLine(d, ['a1f6'], 900)
        await d.cue('Every time I move')
        await playLine(d, ['d5e4', 'f6g5', 'e4d3', 'g5f4', 'd3c2', 'f4e3', 'c2b1'], 380)
      },
    },
    3: {
      act: async (d) => {
        await d.cue('Bring your king')
        await playLine(d, ['e1d2', 'b1b2', 'e3d3', 'b2a1', 'd2c2'], 450)
        await d.cue('I have no moves')
        await d.point(await d.square('b3'))
      },
    },
    4: {
      act: async (d) => {
        await playLine(d, ['a1a2', 'd3a6'], 900)
      },
    },
    5: endScene(),
  },
}
