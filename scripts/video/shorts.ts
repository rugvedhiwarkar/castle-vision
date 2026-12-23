/**
 * Filming aids for the short upright clips (docs/video/shorts-plan.md): the opening hook, the
 * closing address card, and moves played on the analysis board, where a clip can set up any
 * position and play both sides.
 */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import type { Director } from '../lib/videoDirector.ts'
import { closeSignInCards } from './app.ts'
import type { SceneFilm } from './film.ts'

/** Where the fingertip rests between moves, below the board and clear of the captions. */
export const REST = { x: 300, y: 470 }

/** A clip's first scene: no title card, the page itself from the first frame, then `act`. */
export function hookScene(path: string, act: (d: Director) => Promise<void> = async () => {}): SceneFilm {
  return {
    before: async (d) => {
      await d.goto(path)
      if (path === '/') await closeSignInCards(d)
    },
    act,
  }
}

/** A clip's last scene: the app's address on a card, while Viktor says it. */
export function endScene(): SceneFilm {
  return {
    // A dialog sits in the top layer, above the card: close any that is open.
    before: async (d) => {
      if ((await d.page.locator('dialog[open]').count()) > 0) await d.page.keyboard.press('Escape')
    },
    act: async (d) => {
      await d.wait(250)
      await d.card('castlevision.app', 'Free chess training, in your browser', 500)
    },
  }
}

/** The analysis board on a position, waiting for its board to be ready. */
export async function analyse(d: Director, fen: string) {
  await d.goto(`/analysis?fen=${encodeURIComponent(fen)}`)
  await d.page.locator('cg-board piece').first().waitFor()
  await d.wait(600)
}

/**
 * Plays moves given as from-to (e.g. "h8g7") one after another, both sides, on the board: with a
 * quicker hand than a single move, since a clip shows a whole line in a few seconds.
 */
export async function playLine(d: Director, moves: readonly string[], pause = 700) {
  for (const move of moves) {
    await d.point(await d.square(move.slice(0, 2)), 280)
    await d.page.mouse.down()
    await d.point(await d.square(move.slice(2, 4)), 300)
    await d.page.mouse.up()
    await d.wait(pause)
  }
}

/** Draws arrows (from-to pairs) on the board with right-drags, in the plain colour. */
export async function arrows(d: Director, pairs: readonly string[]) {
  for (const pair of pairs) await d.arrow(pair.slice(0, 2), pair.slice(2, 4))
}
