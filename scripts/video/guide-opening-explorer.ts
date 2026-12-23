/** On screen for the opening explorer guide (docs/video/guide-opening-explorer-script.md). */
import { inMain, navigate, radio, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, connectStandIn, pointFirst, REST, serveExplorer, titleScene } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

const table = (d: Director) => inMain(d).getByRole('table').first()
/** A move's row in the explorer's table, by its SAN. */
const row = (d: Director, san: string) =>
  table(d)
    .getByRole('row')
    .filter({ has: d.page.getByText(san, { exact: true }) })
    .first()

/** A move's button in the table: clicking it plays the move. */
const moveButton = (d: Director, san: string) =>
  table(d).getByRole('button', { name: san, exact: true }).first()

export const film: VideoFilm = {
  setup: async (d) => {
    await skipWelcome(d)
    await serveExplorer(d)
  },
  scenes: {
    1: titleScene('/openings/explorer', 'The opening explorer'),
    2: {
      act: async (d) => {
        await d.point(
          inMain(d)
            .getByText(/which moves real players choose/)
            .first(),
        )
        await d.cue('Press connect')
        await d.point(d.page.getByRole('button', { name: /Connect Lichess/ }).first())
        await d.cue('Castle Vision never sees')
        await d.point(
          inMain(d)
            .getByText(/never sees your/)
            .first(),
        )
      },
    },
    3: {
      before: async (d) => {
        await connectStandIn(d)
        await d.goto('/openings/explorer')
        await table(d).waitFor({ timeout: 20_000 })
      },
      act: async (d) => {
        await d.point(row(d, 'e4'))
        await d.cue('and how they ended')
        await d.point(table(d).getByRole('columnheader', { name: /White · draw · Black/ }))
        await d.cue('A move that')
        await d.point(row(d, 'e4'))
        await d.cue('One that')
        await d.point(table(d).getByRole('row').nth(5))
      },
    },
    4: {
      act: async (d) => {
        await d.click(moveButton(d, 'e4'), 900)
        await d.click(moveButton(d, 'e5'), 900)
        await d.click(moveButton(d, 'Nf3'), 900)
        await d.cue('The moves so far')
        await d.point(d.page.getByRole('list', { name: 'Moves played' }))
        await d.cue('Click any of them')
        await d.click(d.page.getByRole('list', { name: 'Moves played' }).getByRole('button').nth(1), 900)
      },
    },
    5: {
      act: async (d) => {
        await d.point(radio(d, 'Lichess players'))
        await d.cue('filtered by rating')
        await pointFirst(d, d.page.getByRole('group', { name: 'Player ratings' }), radio(d, '1600'))
        await d.cue('and time control')
        await pointFirst(d, d.page.getByRole('group', { name: 'Time controls' }), radio(d, 'Rapid'))
        await d.cue('Masters shows')
        await d.click(radio(d, 'Masters'), 1200)
        await d.cue("They're often")
        await d.click(radio(d, 'Lichess players'), 600)
      },
    },
    6: {
      act: async (d) => {
        await navigate(d, '/openings/explorer?moves=e2e4,e7e5', 1200)
        await pointFirst(d, inMain(d).getByTitle(/^Your move in/))
        await d.cue('the replies it has prepared')
        await navigate(d, '/openings/explorer?moves=e2e4,e7e5,b1c3', 1200)
        await pointFirst(d, inMain(d).getByTitle(/^Prepared in/))
      },
    },
    7: {
      act: async (d) => {
        await d.click(inMain(d).getByRole('button', { name: 'Analyse', exact: true }), 1500)
        await d.cue('right over the explorer')
        await d.point(REST)
      },
    },
    8: {
      before: async (d) => {
        await d.page.getByRole('button', { name: 'Close analysis' }).click()
      },
      act: async (d) => {
        await d.card(
          new URL(d.page.url()).pathname + new URL(d.page.url()).search,
          'Every position has its own address',
        )
        await d.cue('and the browser')
        await d.uncard(500)
        await d.page.goBack()
        await d.wait(1200)
      },
    },
    9: closingScene('Next,', 'Endgame practice'),
  },
}
