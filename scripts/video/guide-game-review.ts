/** On screen for the importing and reviewing games guide (docs/video/guide-game-review-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import {
  analyseFirstGame,
  bestButton,
  button,
  inMain,
  navigate,
  playFirstLegal,
  radio,
  rowHeader,
  skipWelcome,
} from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, pointFirst, titleScene } from './guides.ts'
import { OPERA_GAME_PGN } from './operaGame.ts'

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: titleScene('/games', 'Importing and reviewing games'),
    2: {
      act: async (d) => {
        await d.click(radio(d, 'Lichess'), 300)
        await d.click(radio(d, 'Chess.com'), 300)
        await d.cue('type your username')
        await d.point(
          inMain(d)
            .getByPlaceholder(/username/i)
            .first(),
        )
        await d.cue('how many games')
        await d.point(inMain(d).getByText('100', { exact: true }).first())
        await d.cue('which speeds')
        await d.point(inMain(d).getByText('Rapid', { exact: true }).first())
        await d.cue('only rated games')
        await d.point(inMain(d).getByText('Rated games only').first())
        await d.cue('Games against bots')
        // Only Lichess games can include bots, so the choice shows for Lichess alone.
        await inMain(d).getByRole('radio', { name: 'Lichess', exact: true }).click()
        await d.point(
          inMain(d)
            .getByText(/Skip games against bots/)
            .first(),
        )
      },
    },
    3: {
      act: async (d) => {
        await d.cue('Now, if')
        await d.point(inMain(d).getByRole('radio', { name: 'Now', exact: true }).first())
        await d.cue('Later, if')
        await d.point(inMain(d).getByRole('radio', { name: 'Later', exact: true }).first())
      },
    },
    4: {
      act: async (d) => {
        const paste = d.page.getByPlaceholder('Paste one or more games in PGN')
        await d.click(paste, 300)
        await paste.fill(OPERA_GAME_PGN)
        await d.cue('or choose a file')
        await d.point(inMain(d).getByRole('button', { name: 'File', exact: true }).first())
        await d.cue('This one is a famous game')
        await d.click(
          inMain(d)
            .getByRole('region', { name: 'Import PGN' })
            .getByRole('button', { name: 'Import', exact: true }),
          1200,
        )
      },
    },
    5: {
      before: async (d) => {
        await analyseFirstGame(d)
      },
      act: async (d) => {
        await d.point(d.page.getByRole('table').first())
        await d.cue('how many moves were best')
        await d.point(rowHeader(d, 'Best move'))
        await d.cue('inaccuracies')
        await d.point(rowHeader(d, 'Inaccuracy'))
        await d.cue('how each phase went')
        await d.point(rowHeader(d, 'Opening'))
        await d.point(rowHeader(d, 'Middlegame'), 600)
      },
    },
    6: {
      act: async (d) => {
        await d.point(rowHeader(d, 'Game rating'))
      },
    },
    7: {
      act: async (d) => {
        await d.click(button(d, 'Start review'), 600)
        await d.cue('Each move gets its mark')
        // To 9...b5, an error at every depth; Stockfish calls 8.Nc3 good in some runs, and then there is no Retry.
        for (let ply = 0; ply < 18; ply += 1) await d.press('ArrowRight', 110)
        await d.cue('Press explain')
        await d.click(button(d, /^Explain/), 900)
      },
    },
    8: {
      act: async (d) => {
        await d.click(bestButton(d), 1200)
        await d.cue('press retry')
        await d.click(button(d, /^Retry/), 900)
        await playFirstLegal(d, 'b', ['b8a6'], 900)
      },
    },
    9: {
      act: async (d) => {
        await d.press('ArrowRight', 500)
        await d.press('ArrowRight', 700)
        await d.cue('Just play it')
        // After 10...cxb5: another move for White, instead of the 11.Bxb5+ of the game.
        await playFirstLegal(d, 'w', ['g5f6'], 1200)
        await d.cue('Your side lines')
        await pointFirst(d, d.page.getByRole('list', { name: 'Moves' }), d.page.locator('main'))
      },
    },
    10: {
      act: async (d) => {
        await d.point(d.page.getByText('Ask Viktor').first())
        await d.cue("what's the threat")
        await d.click(button(d, /threat/i), 1200)
        await d.cue('Add an AI key')
        await pointFirst(d, d.page.getByText(/add an AI key/i))
      },
    },
    11: {
      act: async (d) => {
        await navigate(d, '/puzzles/mistakes')
        await d.point(
          inMain(d)
            .getByRole('heading', { name: /^From your games/ })
            .first(),
        )
        await d.cue('in Woodpecker sets')
        await d.point(d.page.getByRole('button', { name: 'Train', exact: true }))
      },
    },
    12: closingScene('Last in this series', 'The analysis board'),
  },
}
