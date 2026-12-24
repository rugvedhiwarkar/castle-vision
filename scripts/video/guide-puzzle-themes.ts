/** On screen for the puzzle themes guide (docs/video/guide-puzzle-themes-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { inMain, link, navigate, radio, skipWelcome, solvePuzzle, themeButton } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, tile, titleScene } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

/** A group of themes, left of the board. */
const group = (d: Director, name: string) =>
  d.page.getByRole('navigation', { name: 'Theme groups' }).getByRole('link', { name })

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: titleScene('/puzzles/themes?group=motifs&theme=discoveredAttack', 'Puzzle themes'),
    2: {
      act: async (d) => {
        await d.cue('Forks')
        await d.point(themeButton(d, 'Fork'), 400)
        await d.cue('pins')
        await d.point(themeButton(d, 'Pin'), 400)
        await d.cue('skewers')
        await d.point(themeButton(d, 'Skewer'), 300)
        await d.cue('mate in two')
        await d.click(group(d, 'Mates'), 200)
        await d.point(themeButton(d, 'Mate in 2'), 500)
        await d.cue('back-rank')
        await d.click(group(d, 'Mate Patterns'), 200)
        await d.click(themeButton(d, 'Back Rank Mate'), 200)
        await d.cue('endgame technique')
        await d.click(group(d, 'Phases'), 200)
        await d.point(themeButton(d, 'Rook Endgame'), 500)
        await d.cue('grouped so')
        await d.click(group(d, 'Motifs'), 300)
      },
    },
    3: {
      act: async (d) => {
        await d.click(themeButton(d, 'Fork'), 700)
        await d.click(link(d, 'Start'), 900)
        await solvePuzzle(d, 900)
      },
    },
    4: {
      before: async (d) => {
        await d.goto('/puzzles/themes?group=motifs&theme=discoveredAttack')
      },
      act: async (d) => {
        await d.click(radio(d, 'Several'), 500)
        await d.click(themeButton(d, 'Fork'), 300)
        await d.click(themeButton(d, 'Pin'), 300)
        await d.click(themeButton(d, 'Skewer'), 300)
        await d.cue('With any')
        await d.point(radio(d, 'Any of These'))
        await d.cue('With all')
        await d.click(radio(d, 'All of These'), 500)
        await d.cue('so you get fewer')
        await d.point(d.page.locator('cg-board').first())
        await d.click(radio(d, 'Any of These'), 300)
      },
    },
    5: {
      act: async (d) => {
        await d.click(link(d, 'Start'), 1200)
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
