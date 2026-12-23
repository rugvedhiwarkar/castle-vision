/** On screen for the opening practice guide (docs/video/guide-opening-practice-script.md). */
import { Chess } from 'chess.js'
import { boardFen, cacheMaia, inMain, link, navigate, play, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, nextPuzzle, playerSide, pointFirst, titleScene } from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

/** A pawn move to the centre for the side to move, the d-pawn or the e-pawn as asked. */
async function centrePawn(d: Director, file: 'd' | 'e'): Promise<string> {
  await d.page.locator('.cg-wrap.manipulable').first().waitFor()
  await d.wait(500)
  const chess = new Chess(await boardFen(d, await playerSide(d)), { skipValidation: true })
  const moves = chess
    .moves({ verbose: true })
    .filter(({ piece, to }) => piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(to))
  const move = moves.find(({ to }) => to.startsWith(file)) ?? moves[0]
  if (!move) throw new Error('No pawn move to the centre here')
  return move.from + move.to
}

export const film: VideoFilm = {
  setup: async (d) => {
    await skipWelcome(d)
    await cacheMaia(d)
  },
  scenes: {
    1: titleScene('/opening-practice', 'Opening practice'),
    2: {
      act: async (d) => {
        await d.cue('Put a pawn in the centre')
        await d.point(inMain(d).getByText('A pawn in the centre', { exact: true }).first())
        await d.cue('Develop your knights')
        await d.point(inMain(d).getByText('Develop', { exact: true }).first())
        await d.cue('Get your king safe')
        await d.point(inMain(d).getByText('Castle', { exact: true }).first())
        await d.cue('Each one has its own practice')
        await d.point(link(d, /^Exercises/))
      },
    },
    3: {
      act: async (d) => {
        await d.click(link(d, /^Exercises/), 1200)
        await d.cue('Here, pawn to d5')
        await play(d, await centrePawn(d, 'd'), 1200)
      },
    },
    4: {
      before: nextPuzzle,
      act: async (d) => {
        await play(d, await centrePawn(d, 'e'), 1500)
        await d.cue('and I tell you')
        await pointFirst(d, inMain(d).getByText(/Better was/), inMain(d).getByText(/pawn/).first())
      },
    },
    5: {
      act: async (d) => {
        await pointFirst(d, inMain(d).getByText(/Position \d+ of \d+/))
        await d.cue('A hint counts')
        await pointFirst(
          d,
          d.page.getByRole('button', { name: /^(Hint|Next position)/ }),
          d.page.locator('cg-board'),
        )
      },
    },
    6: {
      // Off camera: Maia loads, and the play-out opens ready for a move.
      before: async (d) => {
        await d.goto('/opening-practice/centre-pawn/play')
        await d.page.getByText(/Loading Maia/).waitFor({ state: 'hidden', timeout: 120_000 })
        await d.page.locator('.cg-wrap.manipulable').first().waitFor({ timeout: 30_000 })
      },
      act: async (d) => {
        await d.point(d.page.locator('cg-board').first())
        await d.cue('Break a principle')
        // A rook's pawn forward: a move that puts no pawn in the centre.
        await play(d, (await playerSide(d)) === 'w' ? 'a2a3' : 'a7a6', 2500)
        await d.cue('Get through all twelve')
        await pointFirst(d, inMain(d).getByText(/Your moves: \d+ of 12/))
      },
    },
    7: {
      act: async (d) => {
        await navigate(d, '/opening-practice')
        await pointFirst(d, inMain(d).getByText(/come back for review/))
      },
    },
    8: closingScene('Next,', 'The opening explorer'),
  },
}
