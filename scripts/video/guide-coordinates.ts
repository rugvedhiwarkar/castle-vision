/** On screen for the coordinates guide (docs/video/guide-coordinates-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { answerCoordinate, button, radio, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { answerPathQuestion, closingScene, pointFirst, titleScene } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

/** Ends the round, unless its clock ran out during the narration and it ended itself. */
async function endRound(d: Director) {
  const end = button(d, /^End round/)
  if (await end.isVisible()) await d.click(end, 600)
}

/** Starts a short round of `drill`, lets one question show, and ends it. */
async function glimpse(d: Director, drill: string) {
  await d.click(radio(d, drill), 300)
  await d.click(button(d, /^Start/), 1300)
  await endRound(d)
}

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: titleScene('/coordinates', 'Coordinates', async (d) => {
      await d.cue('If e5')
      await d.point(await d.square('e5'))
    }),
    2: {
      act: async (d) => {
        await d.cue('the beginner path')
        await d.point(button(d, /^Files/))
        await d.cue('then the ranks')
        await d.point(button(d, /^Ranks/))
        await d.cue('each quarter')
        await d.point(button(d, /^Quarter a1/), 400)
        await d.point(button(d, /^Quarter e5/), 700)
        await d.cue('the whole board')
        await d.point(button(d, /^Whole board/))
        await d.cue('Fifteen questions')
        await d.point(d.page.getByText(/Each step is 15 questions/).first())
      },
    },
    3: {
      act: async (d) => {
        await d.click(button(d, /^Files/), 900)
        for (let question = 0; question < 9; question += 1) await answerPathQuestion(d)
      },
    },
    4: {
      before: async (d) => {
        await d.goto('/coordinates')
      },
      act: async (d) => {
        await d.cue('In Find')
        await d.point(radio(d, 'Find'))
        await d.click(button(d, /^Start/), 600)
        for (let question = 0; question < 9; question += 1) await answerCoordinate(d)
      },
    },
    5: {
      before: async (d) => {
        // A run of only the later scenes starts away from the trainer.
        if (!d.page.url().includes('/coordinates')) await d.goto('/coordinates')
        await endRound(d)
      },
      act: async (d) => {
        await d.cue('Hear speaks')
        await d.point(radio(d, 'Hear'))
        await d.cue('Name and Choice')
        await glimpse(d, 'Name')
        await d.point(radio(d, 'Choice'))
        await d.cue('Moves asks')
        await glimpse(d, 'Moves')
        await d.cue('Write asks')
        await d.point(radio(d, 'Write'))
        await d.cue('Blind asks')
        await d.point(radio(d, 'Blind'))
        await d.click(radio(d, 'Find'), 300)
      },
    },
    6: {
      act: async (d) => {
        await d.point(radio(d, '30s'))
        await d.cue('or a minute')
        await d.point(radio(d, '60s'))
        await d.cue('untimed practice')
        await d.point(radio(d, 'Untimed'))
        await d.cue('In survival')
        await d.click(radio(d, 'Survival'), 500)
      },
    },
    7: {
      act: async (d) => {
        await d.click(radio(d, 'Black'), 1200)
        await d.cue('the board looks')
        await d.point(await d.square('e4'))
        await d.click(radio(d, '30s'), 300)
      },
    },
    8: {
      act: async (d) => {
        await d.click(radio(d, 'Weak'), 400)
        await d.cue('As you learn them')
        await d.click(button(d, /^Start/), 600)
        for (let question = 0; question < 6; question += 1) await answerCoordinate(d)
      },
    },
    9: {
      // The 30-second round runs out off camera.
      before: async (d) => {
        await d.page.getByRole('region', { name: 'Round summary' }).waitFor({ timeout: 45_000 })
      },
      act: async (d) => {
        await d.point(d.page.getByRole('region', { name: 'Round summary' }))
        await d.cue("whether it's a new personal best")
        await pointFirst(
          d,
          d.page.getByText('New personal best'),
          d.page.getByRole('region', { name: 'Round summary' }),
        )
        await d.cue('the squares to work on')
        await pointFirst(
          d,
          d.page.getByRole('list', { name: 'Squares to work on' }),
          d.page.getByRole('region', { name: 'Round summary' }),
        )
      },
    },
    10: closingScene('Next up', 'Puzzles'),
  },
}
