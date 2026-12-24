/** On screen for the endgame practice guide (docs/video/guide-endgames-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { boardFen, button, fastestMate, inMain, navigate, play, skipWelcome } from './app.ts'
import type { VideoFilm } from './film.ts'
import {
  closingScene,
  drawingMove,
  missedCard,
  nextPuzzle,
  playerSide,
  pointFirst,
  slowerWin,
  titleScene,
} from './guides.ts'
import type { Director } from '../lib/videoDirector.ts'

const ending = (d: Director, id: string) => inMain(d).locator(`a[href="/endgames?ending=${id}"]`).first()

/** Unfolds a part of the list; the first one is open already. */
const openPart = (d: Director, title: string) =>
  d.click(inMain(d).locator('summary', { hasText: title }).first(), 400)

async function whiteToMove(d: Director): Promise<string> {
  await d.page.locator('.cg-wrap.manipulable').first().waitFor()
  await d.page.locator('cg-board piece').first().waitFor()
  await d.wait(500)
  return boardFen(d, 'w')
}

/** The losing move found off camera for scene 6. */
let throwAway = ''

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: titleScene('/endgames', 'Endgame practice'),
    2: {
      act: async (d) => {
        await d.cue('the basic mates')
        await d.point(ending(d, 'queen-mate'))
        await d.point(ending(d, 'rook-mate'), 500)
        await d.cue('king and pawn endings')
        await openPart(d, 'King and pawn')
        await d.point(ending(d, 'opposition'))
        await d.cue('Lucena and Philidor')
        await openPart(d, 'Rook endings')
        await d.point(ending(d, 'lucena'))
        await d.point(ending(d, 'philidor'), 500)
        await d.cue('Each one is taught')
        await d.scroll(-2000, 900)
      },
    },
    3: {
      act: async (d) => {
        await d.click(ending(d, 'queen-mate'), 400)
        await d.click(inMain(d).getByRole('link', { name: 'Drills', exact: true }), 900)
        await play(d, fastestMate(await whiteToMove(d)), 600)
        await d.cue('Here, any move')
        await nextPuzzle(d)
        await play(d, fastestMate(await whiteToMove(d)), 1200)
      },
    },
    4: {
      before: nextPuzzle,
      act: async (d) => {
        await play(d, slowerWin(await whiteToMove(d)), 1500)
        await d.cue("but I'll point out")
        await pointFirst(d, inMain(d).getByText(/quicker|faster|slower/i), d.page.locator('cg-board'))
      },
    },
    5: {
      // Off camera, so the scene opens on the play-out itself.
      before: async (d) => {
        await d.goto('/endgames/queen-mate')
      },
      act: async (d) => {
        for (let move = 0; move < 14; move += 1) {
          // Stop with the narration: the whole mate would leave half a minute of silence.
          if (d.remaining() < 2.5 || (await d.page.getByText(/checkmate|mated/i).count()) > 0) break
          await play(d, fastestMate(await whiteToMove(d)), 500)
        }
      },
    },
    6: {
      // Off camera: an ending whose start can be thrown away in one move (in some, every move wins).
      before: async (d) => {
        for (const path of ['key-squares', 'square', 'pawn-promotion', 'rook-mate', 'queen-mate']) {
          await d.goto(`/endgames/${path}`)
          await d.page.locator('cg-board piece').first().waitFor()
          // Only an ending you play to win, as White.
          if ((await playerSide(d)) !== 'w' || (await d.page.getByText(/hold the draw/i).count()) > 0)
            continue
          try {
            throwAway = drawingMove(await whiteToMove(d))
            return
          } catch {
            // Every move wins here: try the next ending.
          }
        }
        throw new Error('No ending to throw away')
      },
      act: async (d) => {
        await play(d, throwAway, 1500)
        await d.cue('so you can try again')
        await pointFirst(d, button(d, /^Try again/), button(d, /^Start again/))
      },
    },
    7: {
      before: async (d) => {
        await missedCard(d, 'endgames.cards', 'queen-mate')
        await d.goto('/endgames')
      },
      act: async (d) => {
        await d.point(inMain(d).locator('a[href="/endgames/review"]').first())
        await d.cue('The endgame review')
        await d.click(inMain(d).locator('a[href="/endgames/review"]').first(), 900)
        await d.point(d.page.locator('cg-board').first())
      },
    },
    8: {
      act: async (d) => {
        await navigate(d, '/courses/endgame-fundamentals')
        await pointFirst(d, inMain(d).getByText(/^Final test/))
      },
    },
    9: closingScene('Next,', 'Playing Maia and Viktor'),
  },
}
