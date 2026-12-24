/** On screen for the short "This engine blunders. On purpose." (docs/video/short-maia-script.md). */
import { button, cacheMaia, inMain, play, playFirstLegal, radio, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { endScene } from './shorts.ts'

const controls = (d: Parameters<typeof play>[0]) => d.page.getByRole('group', { name: 'Game controls' })

export const film: VideoFilm = {
  format: 'tall',
  setup: async (d) => {
    await skipWelcome(d)
    await cacheMaia(d)
    await d.goto('/play')
    await radio(d, 'White').click()
    await button(d, /^Play Maia/).click()
    await d.page.locator('.cg-wrap.manipulable').first().waitFor({ timeout: 60_000 })
    await d.page.getByText(/^Downloading Maia/).waitFor({ state: 'hidden', timeout: 120_000 })
    await d.wait(800)
  },
  scenes: {
    1: {
      act: async (d) => {
        await play(d, 'e2e4', 1500)
      },
    },
    2: {
      act: async (d) => {
        await playFirstLegal(d, 'w', ['g1f3', 'd2d4', 'b1c3'], 1800)
        await d.cue('Pick one near yours')
        await playFirstLegal(d, 'w', ['f1c4', 'f1b5', 'b1c3', 'd2d4'], 1800)
        await playFirstLegal(d, 'w', ['e1g1', 'b1c3', 'd2d3', 'c2c3'], 1500)
      },
    },
    3: {
      act: async (d) => {
        await d.click(controls(d).getByRole('button', { name: 'Resign', exact: true }), 400)
        await d.click(controls(d).getByRole('button', { name: 'Confirm resign' }), 900)
        await d.point(d.page.getByRole('group', { name: 'Game over' }).or(inMain(d)).first())
      },
    },
    4: endScene(),
  },
}
