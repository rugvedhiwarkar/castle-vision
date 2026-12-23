/** On screen for the short "Is this lost?", the Réti study (docs/video/short-draw-or-win-script.md). */
import { skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { analyse, arrows, endScene, playLine } from './shorts.ts'

/** Richard Réti, 1921: White to move draws. */
const RETI = '7K/8/k1P5/7p/8/8/8/8 w - - 0 1'

export const film: VideoFilm = {
  format: 'tall',
  setup: skipWelcome,
  scenes: {
    1: {
      // Stockfish stays off until the answer: its 0.00 would give it away.
      before: async (d) => {
        await analyse(d, RETI)
        await d.page.getByRole('button', { name: 'Stockfish', exact: true }).first().click()
      },
      act: async (d) => {
        await d.point(await d.square('h5'))
        await d.cue('and the white king')
        await d.point(await d.square('h8'))
      },
    },
    2: {
      act: async (d) => {
        await d.cue('The white king can chase')
        await arrows(d, ['h8e5'])
        await d.cue('the black pawn')
        await arrows(d, ['e5h2'])
        await d.cue('and the square')
        await arrows(d, ['e5c7'])
      },
    },
    3: {
      act: async (d) => {
        // Clears the arrows: a click on the board does.
        await d.click(await d.square('a1'), 200)
        // The study's own line: 1.Kg7 h4 2.Kf6 Kb6 3.Ke5 h3 4.Kd6 h2 5.c7 Kb7 6.Kd7, and both promote.
        await playLine(d, ['h8g7', 'h5h4', 'g7f6', 'a6b6', 'f6e5'], 220)
        await d.cue('If Black runs')
        await playLine(d, ['h4h3', 'e5d6', 'h3h2', 'c6c7', 'b6b7', 'd6d7'], 220)
      },
    },
    4: endScene(),
  },
}
