/** On screen for the puzzle themes guide (docs/video/guide-puzzle-themes-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { button, inMain, navigate, radio, skipWelcome, solvePuzzle } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, tile, titleScene } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

/** A theme on the themes page: a link with one theme, a toggle with several. */
const theme = (d: Director, name: string) =>
  inMain(d)
    .locator('a, button')
    .filter({ hasText: new RegExp(`^${name}[\\d.]+k?`) })
    .first()

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: titleScene('/puzzles/themes', 'Puzzle themes'),
    2: {
      act: async (d) => {
        await d.cue('Forks')
        await d.point(theme(d, 'Fork'))
        await d.cue('pins')
        await d.point(theme(d, 'Pin'))
        await d.cue('skewers')
        await d.point(theme(d, 'Skewer'))
        await d.cue('mate in two')
        await d.point(theme(d, 'Mate in 2'))
        await d.cue('back-rank')
        await d.point(theme(d, 'Back rank mate'))
        await d.cue('endgame technique')
        await d.point(theme(d, 'Rook endgame'))
        await d.cue('There are dozens')
        await d.scroll(600, 2000)
        await d.scroll(-600, 1200)
      },
    },
    3: {
      act: async (d) => {
        await d.click(theme(d, 'Fork'), 900)
        await solvePuzzle(d, 900)
      },
    },
    4: {
      before: async (d) => {
        await d.goto('/puzzles/themes')
      },
      act: async (d) => {
        await d.click(radio(d, 'Several themes'), 500)
        await d.click(theme(d, 'Fork'), 300)
        await d.click(theme(d, 'Pin'), 300)
        await d.click(theme(d, 'Skewer'), 300)
        await d.cue('With any')
        await d.point(radio(d, 'Any theme'))
        await d.cue('With all')
        await d.click(radio(d, 'All themes'), 500)
        await d.cue('so you get fewer')
        await d.point(
          inMain(d)
            .getByText(/· [\d,]+ puzzles?/)
            .first(),
        )
        await d.click(radio(d, 'Any theme'), 300)
      },
    },
    5: {
      act: async (d) => {
        await d.click(button(d, /^start/i), 1200)
        await d.point(tile(d, 'Rating'))
        await d.cue('so rare themes')
        await d.point(d.page.locator('cg-board').first())
      },
    },
    6: {
      act: async (d) => {
        await navigate(d, '/puzzles/dashboard')
        await d.point(inMain(d).getByRole('heading', { name: /theme/i }).first())
        await d.cue('Start with the theme')
        await d.point(inMain(d).getByRole('heading', { name: /theme/i }).first(), 600)
      },
    },
    7: closingScene('Next,', 'Puzzle Storm'),
  },
}
