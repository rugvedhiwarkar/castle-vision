/** On screen for the short "The Woodpecker Method" (docs/video/short-woodpecker-script.md). */
import { button, inMain, navigate, radio, skipWelcome, solvePuzzle } from './app.ts'
import type { VideoFilm } from './film.ts'
import { pointFirst } from './guides.ts'
import { endScene } from './shorts.ts'

const SET = 'Warm-up set'

export const film: VideoFilm = {
  format: 'tall',
  setup: async (d) => {
    await skipWelcome(d)
    await d.goto('/puzzles/woodpecker/new')
    await d.page.getByLabel('Name').first().fill(SET)
    await d.page.getByRole('radio', { name: '50', exact: true }).nth(0).click()
    await button(d, 'Create').click()
    await d.page.locator('.cg-wrap.manipulable').first().waitFor()
    // The session opens scrolled as far as the form's Create button was.
    await d.page.evaluate('scrollTo(0, 0)')
  },
  scenes: {
    1: {
      act: async (d) => {
        await solvePuzzle(d, 400)
      },
    },
    2: {
      act: async (d) => {
        await navigate(d, '/puzzles/woodpecker', 400)
        await d.cue('One fixed set')
        await d.point(inMain(d).getByText(SET, { exact: true }).first())
        await d.cue('then solve it again')
        await pointFirst(d, inMain(d).getByText(/cycle/i))
      },
    },
    3: {
      act: async (d) => {
        await d.click(d.page.getByRole('link', { name: 'New set' }).or(button(d, 'New set')).first(), 700)
        await d.point(radio(d, /^Developing/))
        await d.cue('keep a daily schedule')
        await d.click(radio(d, 'Schedule'), 400)
        await pointFirst(d, inMain(d).getByText(/cycle 1 takes/))
        await d.cue('about half the time')
        await pointFirst(d, inMain(d).getByText(/target|half/i), inMain(d).getByText(/cycle 1 takes/))
      },
    },
    4: endScene(),
  },
}
