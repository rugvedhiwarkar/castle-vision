/** On screen for the short "e5. Where is it?" (docs/video/short-find-e5-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { answerCoordinate, button, radio, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { endScene } from './shorts.ts'

const summary = (d: Parameters<typeof answerCoordinate>[0]) =>
  d.page.getByRole('region', { name: 'Round summary' })

export const film: VideoFilm = {
  format: 'tall',
  setup: async (d) => {
    await skipWelcome(d)
    await d.goto('/coordinates')
    await radio(d, 'Find').click()
    await radio(d, '30s').click()
  },
  scenes: {
    1: {
      before: async (d) => {
        await d.goto('/coordinates')
      },
      act: async (d) => {
        await d.click(button(d, /^Start/), 500)
        await answerCoordinate(d)
        await d.cue('Most players')
        await answerCoordinate(d)
      },
    },
    2: {
      act: async (d) => {
        while (d.remaining() > 1.2 && !(await summary(d).isVisible())) await answerCoordinate(d)
      },
    },
    3: {
      // The rest of the round runs out off camera.
      before: async (d) => {
        await summary(d).waitFor({ timeout: 45_000 })
      },
      act: async (d) => {
        await d.point(summary(d))
      },
    },
    4: endScene(),
  },
}
