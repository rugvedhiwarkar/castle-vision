/** On screen for the short "The Opera Game in forty seconds" (docs/video/short-opera-game-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { button, importOperaGame, skipWelcome, toTop } from './app.ts'
import type { VideoFilm } from './film.ts'
import type { Director } from '../lib/videoDirector.ts'
import { endScene } from './shorts.ts'

/** Steps the review on by `plies` half-moves, spread over `ms`. */
async function step(d: Director, plies: number, ms: number) {
  for (let ply = 0; ply < plies; ply += 1) await d.press('ArrowRight', ms / plies)
}

export const film: VideoFilm = {
  format: 'tall',
  setup: async (d) => {
    await skipWelcome(d)
    await importOperaGame(d)
    await button(d, 'Start review').click()
    await d.wait(800)
    await toTop(d)
  },
  scenes: {
    1: {
      act: async (d) => {
        await d.point(d.page.locator('cg-board').first())
      },
    },
    2: {
      // 1.e4 e5 2.Nf3 d6 3.d4 Bg4 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 8.Nc3 c6
      act: async (d) => {
        await step(d, 6, 2400)
        await d.cue('They give up')
        await step(d, 4, 2000)
        await d.cue('and Morphy develops')
        await step(d, 6, 2600)
      },
    },
    3: {
      // 9.Bg5 b5 10.Nxb5 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7
      act: async (d) => {
        await step(d, 3, 1200)
        await d.cue('to open the b-file')
        await d.wait(900)
        await step(d, 6, 2400)
        await d.cue('and a rook')
        await d.wait(900)
        await step(d, 5, 2200)
      },
    },
    4: {
      // 16.Qb8+ Nxb8 17.Rd8#
      act: async (d) => {
        await d.cue('Queen to b8')
        await step(d, 1, 900)
        await d.cue('The knight has to take')
        await step(d, 1, 900)
        await d.cue('and the rook mates')
        await step(d, 1, 900)
      },
    },
    5: endScene(),
  },
}
