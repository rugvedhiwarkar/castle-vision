/** On screen for the training plan guide (docs/video/guide-training-plan-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { importOperaGame, inMain, radio, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, pointFirst, REST, titleScene } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

/** The plan's sessions, the coordinates warm-up first. */
const session = (d: Director, index: number) => inMain(d).locator('nav ol li a').nth(index)

export const film: VideoFilm = {
  // An analysed game, so the report and "What your games say" have something to say.
  setup: async (d) => {
    await skipWelcome(d)
    // The report reads only games where it knows the player's side: here Morphy's, by his name.
    await d.page.evaluate(`localStorage.setItem('castle-vision:games.settings', JSON.stringify({
      v: 1,
      data: { chessComUsername: 'Paul Morphy', lichessUsername: '', site: 'chesscom', count: 50,
        speeds: ['blitz', 'rapid', 'classical', 'daily'], ratedOnly: false, skipBots: true, analyseNow: false },
    }))`)
    await importOperaGame(d)
  },
  scenes: {
    1: titleScene('/plan', 'The training plan', async (d) => {
      await d.cue('set it up')
      await d.point(inMain(d).getByRole('heading', { name: 'Training Plan', exact: true }))
    }),
    2: {
      act: async (d) => {
        await d.cue('Twenty minutes')
        await d.click(radio(d, '20'), 300)
        await d.cue('an hour,')
        await d.click(radio(d, '60'), 300)
        await d.cue('an hour and a half')
        await d.click(radio(d, '90'), 500)
        await d.cue('The plan shares')
        await d.point(session(d, 1))
        await d.point(session(d, 2), 900)
        await d.cue('If you chose a focus')
        await d.point(session(d, 2))
      },
    },
    3: {
      act: async (d) => {
        await d.point(session(d, 0))
        await d.cue('set up for the squares')
        await d.point(inMain(d).getByText('Coordinates warm-up').first())
      },
    },
    4: {
      act: async (d) => {
        await d.point(session(d, 1))
        await d.cue('the opening review')
        await d.point(session(d, 2))
        await d.cue('Under each')
        await d.click(session(d, 2), 300)
        await d.point(
          inMain(d)
            .getByText(/lose the most ground/)
            .first(),
        )
        await d.cue('Work down the list')
        await d.point(session(d, 1), 1200)
      },
    },
    5: {
      act: async (d) => {
        await d.click(session(d, 1), 300)
        await d.click(inMain(d).getByRole('link', { name: 'Start', exact: true }), 900)
        await d.cue("When you're done")
        await d.click(d.page.getByRole('link', { name: 'Plan', exact: true }), 600)
        await d.point(REST)
      },
    },
    6: {
      act: async (d) => {
        await d.point(inMain(d).getByRole('heading', { name: /report/ }))
        await d.cue('Below it')
        await d.click(inMain(d).getByRole('button', { name: 'What your games say' }), 300)
        await d.point(inMain(d).getByRole('heading', { name: 'What your games say' }))
        await d.cue('the winning chances')
        await d.point(inMain(d).getByText('Winning chances lost per move').first())
        await d.cue('with the weakest')
        await d.point(inMain(d).getByText('Weakest', { exact: true }).first())
        await d.cue('the tactics you missed')
        // Morphy missed no tactics in the Opera Game, so the list may be absent.
        await pointFirst(
          d,
          inMain(d).getByText('Tactics you missed'),
          inMain(d).getByRole('heading', { name: 'What your games say' }),
        )
      },
    },
    7: {
      act: async (d) => {
        await d.point(
          inMain(d)
            .getByText(/^From \d+ analysed game/)
            .first(),
        )
        await d.cue('Bring in new games')
        await d.point(d.page.getByRole('button', { name: 'Analyse', exact: true }))
        await d.point(d.page.getByRole('link', { name: /^Your Games/ }).first())
      },
    },
    8: closingScene('Next,', 'Coordinates'),
  },
}
