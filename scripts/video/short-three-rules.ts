/** On screen for the short "Three opening rules" (docs/video/short-three-rules-script.md). */
import { inMain, link, playFirstLegal, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { playerSide, pointFirst } from './guides.ts'
import { endScene, hookScene } from './shorts.ts'

export const film: VideoFilm = {
  format: 'tall',
  setup: skipWelcome,
  scenes: {
    1: hookScene('/opening-practice', async (d) => {
      await d.point(inMain(d).getByRole('heading').first())
    }),
    2: {
      act: async (d) => {
        await d.cue('put a pawn')
        await d.point(inMain(d).getByText('A pawn in the centre', { exact: true }).first())
        await d.cue('bring out')
        await d.point(inMain(d).getByText('Develop', { exact: true }).first())
        await d.cue('castle,')
        await d.point(inMain(d).getByText('Castle', { exact: true }).first())
      },
    },
    3: {
      act: async (d) => {
        await d.click(link(d, /^Exercises/), 1200)
        await d.page.locator('.cg-wrap.manipulable').first().waitFor()
        const side = await playerSide(d)
        const rim = side === 'w' ? ['a2a3', 'h2h3', 'a2a4', 'h2h4'] : ['a7a6', 'h7h6', 'a7a5', 'h7h5']
        await playFirstLegal(d, side, rim, 1500)
        await d.cue('and why')
        await pointFirst(
          d,
          inMain(d).getByText(/Better was/),
          inMain(d).getByText(/not quite|playable|right/i),
          d.page.locator('cg-board'),
        )
      },
    },
    4: endScene(),
  },
}
