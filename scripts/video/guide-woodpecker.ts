/** On screen for the Woodpecker Method guide (docs/video/guide-woodpecker-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { button, inMain, radio, skipWelcome, themeButton } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, nextPuzzle, pointFirst, quickSolve, solveSeveral, titleScene } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

const WARM_UP = 'Warm-up set'
/** A level of the new set; its name also holds its rating range. */
const level = (d: Director, name: string) => radio(d, new RegExp(`^${name}`))

export const film: VideoFilm = {
  // A small set, its first cycle solved but for the last puzzle, for scenes 7 to 9.
  setup: async (d) => {
    await skipWelcome(d)
    await d.goto('/puzzles/woodpecker/new')
    await d.page.getByLabel('Name').first().fill(WARM_UP)
    await d.page.getByRole('radio', { name: '50', exact: true }).nth(0).click()
    // Fifty a day, so today's goal never stops the cycle.
    await radio(d, 'Schedule').click()
    await d.page.getByRole('radio', { name: '50', exact: true }).nth(1).click()
    await button(d, 'Create').click()
    // Every puzzle but the last, read from the session's own counter ("Puzzle 50/50").
    // Headless Edge's tab crashes after a few dozen puzzles on one page, so the set is reopened now and then.
    let solved = 0
    let last = 0
    for (let number = await puzzleNumber(d); number < 50; number = await puzzleNumber(d)) {
      // A puzzle the quick clicks cannot finish (a promotion, say) is shown and passed.
      if (number === last) await button(d, /^Show solution/).click()
      else await quickSolve(d)
      last = number
      await d.wait(500)
      await nextPuzzle(d)
      solved += 1
      if (solved % 8 === 0) {
        console.log(`  Woodpecker setup: puzzle ${number} of 50`)
        await d.goto('/puzzles/woodpecker')
        await d.page
          .getByRole('link', { name: 'Continue', exact: true })
          .or(button(d, 'Continue'))
          .first()
          .click()
      }
    }
  },
  scenes: {
    1: titleScene('/puzzles/woodpecker', 'The Woodpecker Method'),
    2: {
      act: async (d) => {
        await d.cue('You take one fixed set')
        await d.point(inMain(d).getByText(WARM_UP, { exact: true }).first())
        await d.cue('each time trying to go faster')
        await pointFirst(d, inMain(d).getByText(/cycle/i))
      },
    },
    3: {
      act: async (d) => {
        await d.click(pointNew(d), 900)
        await d.cue('First choose a level')
        await d.point(level(d, 'Developing'))
        await d.cue('so pick a level below')
        await d.point(
          level(d, 'Developing')
            .getByText(/\d+–\d+/)
            .first(),
        )
      },
    },
    4: {
      act: async (d) => {
        await d.click(level(d, 'Foundation'), 300)
        await d.cue('Developing suits')
        await d.click(level(d, 'Developing'), 300)
        await d.cue('Intermediate brings')
        await d.click(level(d, 'Intermediate'), 300)
        await d.cue('and Advanced')
        await d.click(level(d, 'Advanced'), 300)
        await d.cue('Or set your own')
        await d.click(level(d, 'Custom'), 600)
        await d.click(level(d, 'Developing'), 300)
      },
    },
    5: {
      act: async (d) => {
        await d.point(radio(d, '300'))
        await d.cue('a hundred is a good first set')
        await d.click(radio(d, '100'), 400)
        await d.cue('keep to certain themes')
        await d.click(radio(d, 'Motifs'), 300)
        await d.click(themeButton(d, 'Fork'), 500)
        await d.click(themeButton(d, 'Fork'), 200)
        await d.cue('from your own mistakes')
        await d.point(radio(d, 'Mistakes'))
      },
    },
    6: {
      act: async (d) => {
        await d.click(radio(d, 'Schedule'), 400)
        await d.click(radio(d, '20'), 400)
        await d.cue('on which days')
        await d.point(d.page.getByRole('button', { name: 'Monday' }).or(radio(d, /^Mon/)).first())
        await d.point(d.page.getByRole('button', { name: 'Saturday' }).or(radio(d, /^Sat/)).first(), 900)
        await d.cue('gets through')
        await pointFirst(d, inMain(d).getByText(/cycle 1 takes/))
        await d.click(button(d, 'Create'), 900)
      },
    },
    7: {
      before: async (d) => {
        await d.goto('/puzzles/woodpecker')
        await d.page
          .getByRole('link', { name: 'Continue', exact: true })
          .or(button(d, 'Continue'))
          .first()
          .click()
        await d.page.waitForLoadState('networkidle')
      },
      act: async (d) => {
        await d.point(
          inMain(d)
            .getByText(/^puzzle$/i)
            .first(),
        )
        await d.cue('easiest first')
        await d.point(d.page.locator('cg-board').first())
        await d.cue("Today's goal")
        await pointFirst(d, inMain(d).getByText(/today/i), inMain(d).getByText(/^time$/i))
        await solveSeveral(d, 1)
      },
    },
    8: {
      act: async (d) => {
        await pointFirst(d, inMain(d).getByText(/accura/i), inMain(d).getByText(/cycle 1/i))
        await d.cue('how long it took')
        await pointFirst(d, inMain(d).getByText(/^time$/i))
        await d.cue("The next cycle's target")
        await pointFirst(d, inMain(d).getByText(/target/i))
      },
    },
    9: {
      act: async (d) => {
        await pointFirst(d, d.page.getByRole('list', { name: /week/i }), inMain(d).getByText(/^Mon$/))
        await d.cue('the history')
        await pointFirst(d, inMain(d).getByRole('table'), inMain(d).getByText(/^cycles$/i))
        await d.cue('Seven cycles')
        await pointFirst(d, inMain(d).getByText(/\/7/))
      },
    },
    10: closingScene('Next,', 'Courses and lessons'),
  },
}

function pointNew(d: Director) {
  return d.page.getByRole('link', { name: 'New set' }).or(button(d, 'New set')).first()
}

/** The number of the puzzle on screen in a Woodpecker session. */
async function puzzleNumber(d: Director): Promise<number> {
  await d.page.locator('.cg-wrap.manipulable').first().waitFor()
  const text = await d.page.locator('main').innerText()
  return Number(/puzzle\s*(\d+)\s*\/\s*\d+/i.exec(text)?.[1] ?? 0)
}
