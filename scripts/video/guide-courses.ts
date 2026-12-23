/** On screen for the courses and lessons guide (docs/video/guide-courses-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { inMain, mainButton, navigate, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { chapterMoves, closingScene, playCourseMove, pointFirst, stepLesson, titleScene } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

const CENTRE = chapterMoves('principles/centre')
const course = (d: Director, id: string) => inMain(d).locator(`a[href="/courses/${id}"]`).first()
const summary = (d: Director) => d.page.locator('[class*="_summary_"]').first()
const waitingForMove = async (d: Director) => (await d.page.locator('.cg-wrap.manipulable').count()) > 0

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: titleScene('/courses', 'Courses and lessons'),
    2: {
      act: async (d) => {
        for (const category of ['Getting started', 'Openings', 'Middlegame', 'Endgames'])
          await d.click(mainButton(d, category), 450)
        await d.click(mainButton(d, 'All'), 300)
        await d.cue('First Moves')
        await d.point(course(d, 'first-moves'))
        await d.cue('Opening Principles: Foundation')
        await d.point(course(d, 'opening-principles'))
      },
    },
    3: {
      act: async (d) => {
        await d.click(course(d, 'opening-principles'), 900)
        await d.cue('A course is a list')
        await d.scroll(450, 1500)
        await d.cue('tests along the way')
        await d.scroll(450, 1500)
        await d.cue('Your progress')
        await d.point(
          inMain(d)
            .getByText(/moves learnt/)
            .first(),
        )
      },
    },
    4: {
      before: async (d) => {
        await d.goto('/courses/opening-principles/learn/centre')
        await d.wait(1200)
      },
      act: async (d) => {
        await d.point(
          inMain(d)
            .getByText(/first rule of the opening/)
            .first(),
        )
        await d.cue('I play the opponent')
        await stepLesson(d, CENTRE, () => waitingForMove(d))
        await d.cue('press next')
        await d.point(d.page.locator('[data-action-bar]').first())
      },
    },
    5: {
      act: async (d) => {
        await d.point(d.page.locator('cg-board').first())
        await d.cue('then you play it')
        await playCourseMove(d, CENTRE, 1200)
        await stepLesson(d, CENTRE, () => waitingForMove(d))
        await playCourseMove(d, CENTRE, 900)
      },
    },
    6: {
      before: async (d) => {
        await stepLesson(d, CENTRE, () =>
          d.page
            .getByText(/Now the big moment/)
            .first()
            .isVisible(),
        )
      },
      act: async (d) => {
        await d.point(d.page.getByText(/Now the big moment/).first())
        await d.cue("play the move you'd choose")
        await playCourseMove(d, CENTRE, 1200)
      },
    },
    7: {
      before: async (d) => {
        await stepLesson(d, CENTRE, () => summary(d).isVisible())
      },
      act: async (d) => {
        await d.point(summary(d))
        await d.cue('Read it once more')
        await d.scroll(250, 1200)
      },
    },
    8: {
      before: async (d) => {
        await d.goto('/courses/opening-principles')
      },
      act: async (d) => {
        await pointFirst(d, inMain(d).getByText(/^Final test/))
        await d.cue('many chapters come with practice')
        await navigate(d, '/courses/endgame-fundamentals?chapter=ladder')
        await pointFirst(
          d,
          inMain(d).getByText('Drills', { exact: true }),
          inMain(d).getByText('Play out', { exact: true }),
        )
      },
    },
    9: closingScene('Next,', 'The daily review'),
  },
}
