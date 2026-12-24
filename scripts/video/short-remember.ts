/** On screen for the short "Do you still know it?" (docs/video/short-remember-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { chapterMoves, playCourseMove, pointFirst, stepLesson } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'
import { endScene } from './shorts.ts'

const GAMBIT = chapterMoves('vienna/gambit-ng8')
const waitingForMove = async (d: Director) => (await d.page.locator('.cg-wrap.manipulable').count()) > 0

export const film: VideoFilm = {
  format: 'tall',
  // As in the daily review guide: a chapter learnt, then the clock moved on until its cards are due.
  setup: async (d) => {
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
    await d.page.clock.fastForward('11:00')
    await d.goto('/openings/review')
    await d.page.locator('cg-board').first().waitFor({ timeout: 15_000 })
    await d.wait(800)
  },
  scenes: {
    1: {
      act: async (d) => {
        await d.point(d.page.locator('cg-board').first())
      },
    },
    2: {
      act: async (d) => {
        await playCourseMove(d, GAMBIT, 900)
        await d.cue('The daily review')
        await playCourseMove(d, GAMBIT, 900)
        await d.cue('then a week')
        await playCourseMove(d, GAMBIT, 900)
      },
    },
    3: {
      before: async (d) => {
        for (let card = 0; card < 12; card += 1) {
          await d.wait(800)
          if ((await d.page.getByText(/right first time/).count()) > 0 || !(await waitingForMove(d))) break
          await playCourseMove(d, GAMBIT, 500)
        }
      },
      act: async (d) => {
        await pointFirst(d, d.page.getByText(/right first time/), d.page.locator('main'))
      },
    },
    4: endScene(),
  },
}
