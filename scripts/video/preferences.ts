/** On screen for the preferences video (docs/video/preferences-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import type { Locator } from 'playwright'
import type { Director } from '../lib/videoDirector.ts'
import { button, closeSignInCards, radio, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'

/** A section of the Preferences page: its heading opens it, and its settings sit in `<id>-settings`. */
const section = (d: Director, id: string) => d.page.locator(`#${id}-settings`)

async function openSection(d: Director, title: string, id: string) {
  const heading = d.page.getByRole('button', { name: title, exact: true }).first()
  if ((await heading.getAttribute('aria-expanded')) === 'true') await d.point(heading)
  else await d.click(heading, 500)
  await section(d, id).waitFor()
}

/** On the Preferences page, so a scene filmed on its own starts where the video has it. */
async function onPreferences(d: Director) {
  if (new URL(d.page.url()).pathname !== '/preferences') await d.goto('/preferences')
}

/** Drags a slider's thumb from one fraction of its track to another. */
async function slide(d: Director, slider: Locator, from: number, to: number) {
  await slider.scrollIntoViewIfNeeded()
  const box = await slider.boundingBox()
  if (!box) throw new Error('The slider is not on screen')
  const at = (fraction: number) => ({ x: box.x + box.width * fraction, y: box.y + box.height / 2 })
  await d.point(at(from))
  await d.page.mouse.down()
  await d.point(at(to), 700)
  await d.page.mouse.up()
  await d.wait(250)
}

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: {
      before: async (d) => {
        await d.goto('/')
        await closeSignInCards(d)
        await d.card('Make it yours', 'Your profile and preferences', 0)
      },
      act: async (d) => {
        await d.wait(2200)
        await d.uncard()
        await d.point(d.page.getByRole('button', { name: /profile and preferences/ }))
      },
    },
    2: {
      act: async (d) => {
        await d.click(d.page.getByRole('button', { name: /profile and preferences/ }), 400)
        await d.click(d.page.getByRole('link', { name: /^Profile/ }).first(), 700)
        await d.type(d.page.getByLabel('Name', { exact: true }).first(), 'Alex', 60)
        await d.cue('your colour')
        await d.click(radio(d, 'Teal'))
        await d.cue('Pick the level')
        await d.click(radio(d, 'Club player'))
        await d.cue('type your rating')
        await d.point(d.page.getByPlaceholder('For example 1100'))
        await d.cue('let me read it')
        await d.point(d.page.getByPlaceholder('Lichess username'))
        await d.cue('Your level tunes')
        await d.point(d.page.getByText(/Sets Maia’s strength/).first())
      },
    },
    3: {
      act: async (d) => {
        await d.type(d.page.getByPlaceholder('For example 1500'), '1600', 90)
        await d.cue('Sharing a computer')
        await d.click(button(d, 'Add a profile'), 300)
        await d.type(d.page.getByLabel('Name', { exact: true }).last(), 'Jo', 90)
        await d.cue('a backup')
        await d.point(button(d, 'Download a backup'))
      },
    },
    4: {
      before: async (d) => {
        await button(d, 'Cancel').click()
        await d.goto('/preferences')
      },
      act: async (d) => {
        await openSection(d, 'Theme', 'theme')
        const theme = section(d, 'theme')
        const THEME_AT_START =
          (await theme.locator('[data-id][aria-checked="true"]').getAttribute('data-id')) ?? 'dark'
        await d.cue('Follow your computer')
        await d.click(radio(d, 'Follow system'), 500)
        await d.cue('or choose from')
        await d.click(radio(d, 'Choose a theme'), 300)
        for (const name of ['dracula', 'catppuccin', 'aurora', THEME_AT_START])
          await d.click(theme.locator(`[data-id="${name}"]`), 450)
        await d.cue('Glass panels')
        await d.click(theme.getByRole('radio', { name: 'Off', exact: true }).first(), 500)
        await d.click(theme.getByRole('radio', { name: 'On', exact: true }).first(), 300)
        await d.cue('a gradient')
        await d.click(radio(d, 'Gradient'), 900)
        await d.cue('your own picture')
        await d.point(radio(d, 'My image'))
        await d.cue('never leaves')
        await d.click(radio(d, 'Default'), 300)
      },
    },
    5: {
      before: onPreferences,
      act: async (d) => {
        const theme = section(d, 'theme')
        await d.click(theme.getByText('Blue', { exact: true }), 500)
        await d.click(theme.getByText('Castle wood', { exact: true }), 300)
        await d.cue('a piece set')
        await d.click(theme.getByText('Merida', { exact: true }), 500)
        await d.click(theme.getByText('Castle', { exact: true }), 300)
        await d.cue('the preview shows')
        await d.point(d.page.locator('cg-board').first())
        await d.cue('Under board')
        await openSection(d, 'Board', 'board')
        await slide(d, d.page.getByLabel('Board size'), 0.5, 0.75)
        await d.cue('sounds')
        await d.point(d.page.getByLabel('Sound volume'))
        await d.cue('how fast the pieces glide')
        await d.click(radio(d, 'Slow'), 300)
        await d.click(radio(d, 'Normal'), 200)
      },
    },
    6: {
      before: onPreferences,
      act: async (d) => {
        await openSection(d, 'Arrows', 'arrows')
        const board = d.page.locator('cg-board').first()
        await d.arrow('g1', 'f3', [], board)
        await d.cue('Hold Shift')
        await d.arrow('d2', 'd4', ['Shift'], board)
        await d.arrow('c1', 'g5', ['Alt'], board)
        await d.arrow('b1', 'c3', ['Control'], board)
        await d.cue('change the plain colour')
        await d.click(section(d, 'arrows').getByRole('radio', { name: 'Blue', exact: true }), 300)
        await d.cue('how see-through')
        await slide(d, d.page.getByLabel('Arrow opacity'), 0.8, 0.45)
        await d.cue('how thick')
        await slide(d, d.page.getByLabel('Arrow thickness'), 0.5, 0.8)
      },
    },
    7: {
      before: onPreferences,
      act: async (d) => {
        await openSection(d, 'Training', 'training')
        const training = section(d, 'training')
        await d.click(training.getByRole('radio', { name: 'Off', exact: true }), 500)
        await d.click(training.getByRole('radio', { name: 'On', exact: true }), 300)
        await d.cue('lite starts')
        await d.point(radio(d, /^lite/))
        await d.cue('full strength')
        await d.point(radio(d, /^full/))
      },
    },
    8: {
      before: onPreferences,
      act: async (d) => {
        await openSection(d, 'AI coach', 'coach')
        await d.point(d.page.getByText(/With a key, Viktor writes|the coach's ai/i).first())
        await d.cue('With a Gemini or Claude key')
        await d.click(radio(d, 'Claude'), 700)
        await d.click(radio(d, /^Gemini/), 400)
        await d.cue('The guide shows')
        await d.point(d.page.getByText(/Choose “Create API key”/).first())
      },
    },
    9: {
      before: onPreferences,
      act: async (d) => {
        await openSection(d, 'Reset', 'reset')
        await d.point(button(d, 'reset to defaults'))
        await d.cue('Now, let')
        await d.card('castlevision.app', 'Free, in your browser')
      },
    },
  },
}
