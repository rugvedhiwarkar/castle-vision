/** On screen for the analysis board guide (docs/video/guide-analysis-board-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { button, inMain, play, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, pointFirst, titleScene } from './guides.ts'

/** A position to paste: king and queen against a lone king. */
const FEN = '7k/8/8/8/8/8/8/KQ6 w - - 0 1'

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: titleScene('/analysis', 'The analysis board'),
    2: {
      act: async (d) => {
        await d.point(d.page.getByLabel('Stockfish').first())
        await d.cue('The number is its evaluation')
        await d.point(d.page.getByLabel('Evaluation').first())
        await d.cue('Under it are its best lines')
        await d.point(
          inMain(d)
            .getByText(/^[+-]\d+\.\d\d/)
            .first(),
        )
      },
    },
    3: {
      act: async (d) => {
        await d.click(d.page.getByRole('button', { name: 'More lines' }), 500)
        await d.click(d.page.getByRole('button', { name: 'More lines' }), 900)
        await d.cue('or fewer with minus')
        await d.click(d.page.getByRole('button', { name: 'Fewer lines' }), 500)
        await d.click(d.page.getByRole('button', { name: 'Fewer lines' }), 500)
      },
    },
    4: {
      act: async (d) => {
        const arrow = d.page.getByLabel(/best move as an arrow/)
        await d.click(arrow, 1000)
        await d.cue('and on again')
        await d.click(arrow, 900)
      },
    },
    5: {
      // The arrow's checkbox keeps the focus from the last scene, and with it the arrow keys.
      before: async (d) => {
        await d.page.evaluate('document.activeElement?.blur()')
      },
      act: async (d) => {
        for (const move of ['e2e4', 'e7e5', 'g1f3', 'b8c6']) await play(d, move, 150)
        await d.cue('Step back')
        await d.press('ArrowLeft', 450)
        await d.press('ArrowLeft', 450)
        await play(d, 'f1c4', 900)
        await d.cue('so you can compare')
        await d.point(d.page.getByRole('list', { name: 'Moves' }).or(d.page.getByLabel('Moves')).first())
      },
    },
    6: {
      act: async (d) => {
        await d.press('ArrowLeft', 500)
        await d.press('ArrowRight', 500)
        await d.cue('F flips')
        await d.press('f', 1200)
        await d.press('f', 600)
      },
    },
    7: {
      act: async (d) => {
        const fen = d.page.getByPlaceholder('Paste a FEN')
        await d.click(fen, 300)
        await fen.fill(FEN)
        await d.cue('and load it')
        await d.click(button(d, 'Load'), 1200)
        await d.cue('Stockfish starts')
        await d.point(d.page.getByLabel('Stockfish').first())
      },
    },
    8: {
      before: async (d) => {
        await d.goto('/courses/opening-principles/learn/centre')
        await d.wait(1500)
      },
      act: async (d) => {
        await d.click(button(d, /^Analyse with Stockfish/), 1500)
        await d.cue('on the position')
        await pointFirst(d, d.page.getByRole('dialog').locator('cg-board'), d.page.locator('cg-board'))
      },
    },
    9: closingScene('Pick the part', null),
  },
}
