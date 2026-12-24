/** On screen for the playing Maia and Viktor guide (docs/video/guide-play-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { button, cacheMaia, inMain, play, playFirstLegal, radio, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, pointFirst, titleScene } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

const controls = (d: Director) => d.page.getByRole('group', { name: 'Game controls' })

/**
 * Six more finished games, copied from the one just played with other strengths and results: the
 * performance rating only shows from five games on (src/features/play/stats.ts).
 */
const earlierGames = (d: Director) =>
  d.page.evaluate(`(() => {
    const key = 'castle-vision:play.history'
    const stored = JSON.parse(localStorage.getItem(key))
    const [last] = stored.data
    const other = last.playerColor === 'white' ? 'black' : 'white'
    const earlier = [[1200, 1], [1200, 0.5], [1100, 1], [1100, 1], [1000, 0], [1000, 1]].map(
      ([maiaRating, score], index) => ({
        ...last,
        id: last.id + '-' + index,
        opponent: 'maia',
        maiaRating,
        startedAt: last.startedAt - (index + 1) * 86400000,
        endedAt: last.endedAt - (index + 1) * 86400000,
        outcome: {
          winner: score === 0.5 ? null : score === 1 ? last.playerColor : other,
          termination: score === 0.5 ? 'draw-agreement' : 'resignation',
        },
      }),
    )
    localStorage.setItem(key, JSON.stringify({ ...stored, data: [...stored.data, ...earlier] }))
  })()`)

/** A fold of the player's games so far, beside the board. */
const history = (d: Director, title: string) => inMain(d).locator('summary', { hasText: title }).first()

const gameOver = (d: Director) => d.page.getByRole('group', { name: 'Game over' })

/** Resigns the game on the board (the button asks once more) and waits for the game to end. */
async function resign(d: Director) {
  await controls(d).getByRole('button', { name: 'Resign', exact: true }).click()
  await controls(d).getByRole('button', { name: 'Confirm resign' }).click()
  await gameOver(d).waitFor()
}

/** Plays a few opening moves as White, waiting for the opponent between them. */
async function openingMoves(d: Director, pause = 1200) {
  await play(d, 'e2e4', pause)
  await playFirstLegal(d, 'w', ['g1f3', 'd2d4', 'b1c3'], pause)
  if (d.remaining() > 6) await playFirstLegal(d, 'w', ['f1c4', 'f1b5', 'b1c3', 'd2d4'], pause)
}

export const film: VideoFilm = {
  setup: async (d) => {
    await skipWelcome(d)
    await cacheMaia(d)
  },
  scenes: {
    1: titleScene('/play', 'Playing Maia and Viktor', async (d) => {
      await d.cue('an opponent that plays like a person')
      await d.point(radio(d, 'Maia'))
    }),
    2: {
      act: async (d) => {
        await d.point(radio(d, 'Maia'))
        await d.cue('It plays the move a person')
        await d.point(
          inMain(d)
            .getByText(/Plays like a person at its rating/)
            .first(),
        )
        await d.cue('a far better sparring partner')
        await d.point(d.page.locator('cg-board').first())
      },
    },
    3: {
      act: async (d) => {
        const maia = d.page.getByLabel('Maia’s rating')
        await d.click(maia, 300)
        for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft'])
          await d.press(key, 220)
        await d.cue('Tell it your own rating')
        await d.point(d.page.getByLabel('Your rating'))
      },
    },
    4: {
      act: async (d) => {
        await d.cue('Human-like')
        await d.click(radio(d, 'Human-like'), 300)
        await d.cue('Most likely always')
        await d.click(radio(d, 'Most likely'), 300)
        await d.cue('Gentle is for')
        await d.click(radio(d, 'Gentle'), 600)
        await d.click(radio(d, 'Human-like'), 300)
      },
    },
    5: {
      before: async (d) => {
        await d.page
          .getByText(/Maia is ready|Play/)
          .first()
          .waitFor()
      },
      act: async (d) => {
        await d.click(radio(d, 'White'), 300)
        await d.click(button(d, /^Play Maia/), 1200)
        await openingMoves(d)
        await d.cue('You can take a move back')
        await d.point(controls(d).getByRole('button', { name: /Takeback/ }))
        await d.cue('offer a draw')
        await d.point(controls(d).getByRole('button', { name: /draw/i }))
        await d.cue('or resign')
        await d.point(controls(d).getByRole('button', { name: 'Resign', exact: true }))
      },
    },
    6: {
      before: async (d) => {
        await resign(d)
        await gameOver(d).getByRole('button', { name: 'New game' }).click()
      },
      act: async (d) => {
        await d.click(radio(d, 'Viktor'), 300)
        await d.click(button(d, /^Play Viktor/), 1200)
        await d.cue('and talk you through')
        await openingMoves(d, 1800)
      },
    },
    7: {
      before: resign,
      act: async (d) => {
        await d.point(gameOver(d))
        await d.cue('press analyse')
        await d.click(gameOver(d).getByRole('button', { name: /^Review with/ }), 900)
        await d.cue('Every game you play')
        await pointFirst(d, d.page.getByRole('button', { name: 'Start review' }), d.page.locator('main'))
      },
    },
    8: {
      before: async (d) => {
        await earlierGames(d)
        await d.goto('/play')
        await d.page.getByText('Maia is ready').first().waitFor({ timeout: 120_000 })
      },
      act: async (d) => {
        await d.click(history(d, 'Games'), 300)
        await d.cue('your score')
        await d.click(history(d, 'Results'), 300)
        await d.cue('your performance rating')
        await d.point(
          inMain(d)
            .getByText(/^Performance/)
            .first(),
        )
        await d.cue('against each strength')
        await d.point(inMain(d).getByRole('table').getByRole('row').last())
      },
    },
    9: closingScene('Next,', 'Importing and reviewing games'),
  },
}
