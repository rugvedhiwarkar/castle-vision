/** On screen for the daily opening review guide (docs/video/guide-opening-review-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { inMain, navigate, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import {
  chapterMoves,
  closingScene,
  missCourseMove,
  playCourseMove,
  pointFirst,
  stepLesson,
  titleScene,
} from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

const GAMBIT = chapterMoves('vienna/gambit-ng8')
const waitingForMove = async (d: Director) => (await d.page.locator('.cg-wrap.manipulable').count()) > 0

/** Answers review cards until none is left on the board. */
async function finishReview(d: Director, limit: number) {
  for (let card = 0; card < limit; card += 1) {
    await d.wait(800)
    // The board stays live under the summary, so the summary is what says it is over.
    if ((await d.page.getByText(/right first time/).count()) > 0 || !(await waitingForMove(d))) return
    await playCourseMove(d, GAMBIT, 500)
  }
}

export const film: VideoFilm = {
  // A Vienna chapter learnt, then a little over a minute for its first learning step to fall due.
  setup: async (d) => {
    // The page's own clock, so the review's ten-minute step can pass in a moment (it runs on by itself).
    await d.page.context().clock.install()
    await skipWelcome(d)
    await d.goto('/courses/vienna/learn/gambit-ng8')
    await d.wait(1200)
    await stepLesson(
      d,
      GAMBIT,
      async () =>
        (await d.page.locator('[class*="_summary_"]').count()) > 0 ||
        (await d.page
          .locator('main')
          .getByText(/tomorrow|new moves today|daily/i)
          .count()) > 0,
    )
    // Cards replayed in the lesson move to the ten-minute step: jump past it.
    await d.page.clock.fastForward('11:00')
    await d.goto('/openings/review')
    await d.page.locator('cg-board').first().waitFor({ timeout: 15_000 })
  },
  scenes: {
    1: titleScene('/', 'The daily review', async (d) => {
      await d.cue("That's what the daily review")
      await pointFirst(d, inMain(d).getByText(/Opening Review/))
    }),
    2: {
      act: async (d) => {
        await navigate(d, '/openings/review')
        await d.cue('The review shows you')
        await d.point(d.page.locator('cg-board').first())
        await d.cue('only the cards that are due')
        await pointFirst(d, inMain(d).getByText(/^\d+ \/ \d+$/), inMain(d).getByText('Daily Review'))
      },
    },
    3: {
      act: async (d) => {
        await playCourseMove(d, GAMBIT, 900)
        await d.cue('I can tell')
        await playCourseMove(d, GAMBIT, 900)
      },
    },
    4: {
      act: async (d) => {
        await missCourseMove(d, GAMBIT, 1500)
        await d.cue('and you play it')
        await playCourseMove(d, GAMBIT, 1200)
      },
    },
    5: {
      // The rest of the cards off camera: the scene opens on the summary.
      before: async (d) => {
        await finishReview(d, 12)
      },
      act: async (d) => {
        await d.point(
          inMain(d)
            .getByText(/right first time/)
            .first(),
        )
        await d.cue("It's called spaced repetition")
        await pointFirst(d, inMain(d).getByText(/come back/), inMain(d).getByText(/right first time/))
      },
    },
    6: {
      // A day later, so the cards answered above are due again.
      before: async (d) => {
        await d.page.clock.fastForward('30:00:00')
        await d.goto('/plan')
      },
      act: async (d) => {
        await d.cue('The plan puts it')
        await d.point(inMain(d).getByText('Opening Review', { exact: true }).first())
      },
    },
    7: closingScene('Next,', 'Opening practice'),
  },
}
