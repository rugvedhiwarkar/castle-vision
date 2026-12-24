/** On screen for the short "What's inside Castle Vision" (docs/video/short-inside-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import {
  cacheMaia,
  fastestMate,
  boardFen,
  importOperaGame,
  navigate,
  play,
  radio,
  rowHeader,
  skipWelcome,
  solvePuzzle,
  button,
  maiaReady,
  toTop,
  warm,
} from './app.ts'
import type { VideoFilm } from './film.ts'
import { endScene, hookScene } from './shorts.ts'

export const film: VideoFilm = {
  format: 'tall',
  setup: async (d) => {
    await skipWelcome(d)
    await cacheMaia(d)
  },
  scenes: {
    1: hookScene('/puzzles', async (d) => {
      await solvePuzzle(d, 400)
    }),
    2: {
      before: async (d) => {
        await warm(d, ['/courses/endgame-fundamentals/learn/queen-mate', '/endgames/queen-mate'])
        await d.goto('/puzzles')
        await maiaReady(d, '/puzzles')
        await d.page.locator('cg-board piece').first().waitFor()
      },
      act: async (d) => {
        await d.cue('Lessons where')
        await navigate(d, '/courses/endgame-fundamentals/learn/queen-mate', 300)
        await d.point(d.page.getByText(/Viktor/).first())
        await d.cue('Endgames against')
        await navigate(d, '/endgames/queen-mate', 300)
        await d.page.locator('.cg-wrap.manipulable').first().waitFor()
        await d.wait(400)
        await play(d, fastestMate(await boardFen(d, 'w')), 900)
        await d.cue('And Maia')
        await navigate(d, '/play', 300)
        await d.point(radio(d, 'Maia'))
      },
    },
    3: {
      // The import and Stockfish's analysis run off camera.
      before: async (d) => {
        await importOperaGame(d)
      },
      act: async (d) => {
        await d.point(rowHeader(d, 'Best move'))
        await d.cue('and Stockfish')
        await d.click(button(d, 'Start review'), 200)
        await toTop(d)
        for (let ply = 0; ply < 9; ply += 1) await d.press('ArrowRight', 280)
      },
    },
    4: endScene(),
  },
}
