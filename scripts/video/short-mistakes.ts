/** On screen for the short "Your blunders make the best puzzles" (docs/video/short-mistakes-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import {
  bestButton,
  button,
  importOperaGame,
  inMain,
  navigate,
  radio,
  rowHeader,
  skipWelcome,
  toTop,
} from './app.ts'
import type { VideoFilm } from './film.ts'
import { endScene } from './shorts.ts'

/** The Opera Game's review address, found in setup. */
let review = ''

export const film: VideoFilm = {
  format: 'tall',
  setup: async (d) => {
    await skipWelcome(d)
    review = await importOperaGame(d)
    await button(d, 'Start review').click()
    // 9...b5, Black's mistake: the position after it, with its mark.
    for (let ply = 0; ply < 18; ply += 1) await d.press('ArrowRight', 60)
    await d.wait(800)
    // Back up to the coach and the board, from the list of moves the review scrolled to.
    await toTop(d)
  },
  scenes: {
    1: {
      act: async (d) => {
        await d.click(bestButton(d), 900)
      },
    },
    2: {
      act: async (d) => {
        await navigate(d, '/games', 400)
        await d.point(radio(d, 'Chess.com'))
        await d.point(radio(d, 'Lichess'), 500)
        await d.cue('Stockfish goes through')
        await navigate(d, review, 600)
        await d.point(rowHeader(d, 'Mistake'))
      },
    },
    3: {
      act: async (d) => {
        await navigate(d, '/puzzles/mistakes', 500)
        await d.point(
          inMain(d)
            .getByRole('heading', { name: /^From your games/ })
            .first(),
        )
        await d.cue('Miss it again')
        await d.point(
          inMain(d)
            .getByRole('heading', { name: /^Missed puzzles/ })
            .first(),
        )
      },
    },
    4: endScene(),
  },
}
