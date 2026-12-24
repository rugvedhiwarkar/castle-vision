/**
 * Filming aids for the feature guides (docs/video/feature-guides-plan.md): the title and closing
 * scenes every guide shares, answering the trainers on camera, and the opening explorer's Lichess
 * answers served from the tree tool's cache.
 */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { threePieceMateDistance } from '../../src/lib/chess/endgame/threePiece.ts'
import { review } from '../../src/features/openings/srs.ts'
import type { Locator } from 'playwright'
import { explorer, readToken } from '../lib/lichess.ts'
import type { Director } from '../lib/videoDirector.ts'
import { boardFen, button, closeSignInCards, play, puzzleLine, solvePuzzle } from './app.ts'
import type { SceneFilm } from './film.ts'

/** Where the pointer rests: below the top bar's menus, which stay open while it is on them. */
export const REST = { x: 640, y: 590 }

/**
 * Makes `id` a card missed two days ago in a feature's store of concept cards (its key and shape are
 * src/features/cards/conceptCards.ts's), so its review has one due: in the app that takes a whole session.
 */
export async function missedCard(d: Director, store: 'endgames.cards' | 'principles.cards', id: string) {
  const missedAt = Date.now() - 2 * 86_400_000
  const cards = { [id]: review(undefined, 'again', missedAt) }
  await d.page.evaluate(
    `localStorage.setItem('castle-vision:${store}', ${JSON.stringify(JSON.stringify({ v: 1, data: cards }))})`,
  )
}

/** A guide's first scene: its title card over `path`, fading into the page, then `then`. */
export function titleScene(path: string, title: string, then?: (d: Director) => Promise<void>): SceneFilm {
  return {
    before: async (d) => {
      await d.goto(path)
      if (path === '/') await closeSignInCards(d)
      await d.card(title, 'A Castle Vision guide', 0)
    },
    act: async (d) => {
      await d.wait(2000)
      await d.uncard()
      await then?.(d)
    },
  }
}

/** A guide's last scene: a card naming the guide to watch next, or the app's address after the last. */
export function closingScene(cue: string, next: string | null): SceneFilm {
  return {
    // A dialog sits in the top layer, above the card: close any that is open.
    before: async (d) => {
      if ((await d.page.locator('dialog[open]').count()) > 0) await d.page.keyboard.press('Escape')
    },
    act: async (d) => {
      await d.point(REST, 600)
      await d.cue(cue)
      if (next) await d.card(next, 'Next guide')
      else await d.card('castlevision.app', 'Free, in your browser')
    },
  }
}

/** Points at the first of `targets` that shows up; for screens whose wording depends on the data. */
export async function pointFirst(d: Director, ...targets: Locator[]) {
  const [first, ...rest] = targets
  if (!first) throw new Error('Nothing to point at')
  const any = rest.reduce((all, target) => all.or(target), first).first()
  await any.waitFor({ timeout: 5000 })
  await d.point(any)
}

/** Answers a beginner-path question: any square on the file or rank asked for, or the square. */
export async function answerPathQuestion(d: Director) {
  const prompt = await d.page.locator('[class*="_prompt_"]').first().innerText()
  const file = /\b([a-h])-file\b/.exec(prompt)?.[1]
  const rank = /\b([1-8])(?:st|nd|rd|th)? rank\b|\brank ([1-8])\b/.exec(prompt)
  const square = file
    ? `${file}${1 + Math.floor(Math.random() * 8)}`
    : rank
      ? `${'abcdefgh'[Math.floor(Math.random() * 8)]}${rank[1] ?? rank[2]}`
      : /([a-h][1-8])\s*$/.exec(prompt)?.[1]
  if (!square) throw new Error(`No square, file or rank in the prompt "${prompt}"`)
  await d.click(await d.square(square), 450)
}

/** Waits until a puzzle is waiting for the player's move. */
export async function puzzleReady(d: Director) {
  await d.page.locator('.cg-wrap.manipulable').first().waitFor()
  await d.wait(900)
}

/** The board's FEN once both kings are on it: mid-animation, a moving piece is briefly missing. */
async function settledFen(d: Director, turn: 'w' | 'b'): Promise<string> {
  for (let read = 0; read < 20; read += 1) {
    const fen = await boardFen(d, turn)
    const placement = fen.split(' ')[0] ?? ''
    if (placement.split('K').length === 2 && placement.split('k').length === 2) return fen
    await d.wait(150)
  }
  throw new Error('The board never settled')
}

/** Plays a legal move that is not the puzzle's answer, preferring a quiet pawn move. */
export async function missPuzzle(d: Director, pause = 900) {
  await puzzleReady(d)
  const line = await puzzleLine(d)
  const answer = line.solution[0]
  const chess = new Chess(await settledFen(d, line.player === 'white' ? 'w' : 'b'), { skipValidation: true })
  const moves = chess
    .moves({ verbose: true })
    .filter((move) => move.from !== answer?.from || move.to !== answer.to)
    .filter((move) => !move.san.includes('#'))
  const move = moves.find((candidate) => candidate.piece === 'p' && !candidate.captured) ?? moves[0]
  if (!move) throw new Error('No wrong move to play')
  await d.move(move.from, move.to, undefined, pause)
}

/** Moves on to the next puzzle, where the page waits for the player to ask. */
export async function nextPuzzle(d: Director) {
  const next = button(d, /^Next/)
  if (await next.isVisible().catch(() => false)) await d.press('Enter', 900)
}

/** A rated puzzle's stat tiles, by their label (shown in capitals). */
export const tile = (d: Director, label: string) =>
  d.page
    .locator('main')
    .getByText(new RegExp(`^${label}$`, 'i'))
    .first()

/**
 * Serves the opening explorer's Lichess answers from .cache/explorer, fetching (and caching) with
 * LICHESS_TOKEN from .env.local only what is not there yet: the page itself never sees a token.
 */
export async function serveExplorer(d: Director) {
  const token = await readToken()
  if (!token) throw new Error('The explorer guide needs LICHESS_TOKEN in .env.local')
  await d.page.context().route('https://explorer.lichess.org/**', async (route) => {
    const { data } = await explorer(route.request().url(), token)
    await route.fulfill({ json: data })
  })
}

/**
 * A stand-in Lichess connection for the filming profile: the explorer's answers come from
 * `serveExplorer`, so its token is never used, and the "Connected as" line is hidden so no
 * account name appears on screen.
 */
export async function connectStandIn(d: Director) {
  await d.page.evaluate(`localStorage.setItem('castle-vision:lichess.auth', JSON.stringify({
    v: 1,
    data: { token: 'video-stand-in', expiresAt: Date.now() + 30 * 86400000, username: 'video' },
  }))`)
  await d.page.context().addInitScript(`addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style')
    style.textContent = '[class*="_account_"] { visibility: hidden; }'
    document.head.append(style)
  })`)
}

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*'])
/** A position as the board shows it: placement and side to move. */
const positionKey = (fen: string) => fen.split(' ').slice(0, 2).join(' ')

/**
 * The course's move in each position of a chapter, line by line: a teaching chapter may answer
 * the same position differently in two lines (1.e4 in one, 1.d4 in the next).
 */
export type ChapterMoves = readonly Map<string, string>[]

export function chapterMoves(chapter: string): ChapterMoves {
  const games = readFileSync(`src/features/openings/courses/${chapter}.pgn`, 'utf8').split(/\n(?=\[Event )/)
  return games.map((game) => {
    const moves = new Map<string, string>()
    const text = game.replace(/\{[^}]*\}/g, ' ').replace(/^\[.*\]$/gm, ' ')
    let chess = new Chess()
    let before = chess.fen()
    const stack: { fen: string; before: string }[] = []
    for (const token of text.match(/[()]|[^\s()]+/g) ?? []) {
      if (token === '(') {
        // A variation replaces the move just played.
        stack.push({ fen: chess.fen(), before })
        chess = new Chess(before)
        continue
      }
      if (token === ')') {
        const outer = stack.pop()
        if (!outer) throw new Error(`Unbalanced variation in ${chapter}.pgn`)
        chess = new Chess(outer.fen)
        before = outer.before
        continue
      }
      const san = token.replace(/^\d+\.+/, '').replace(/[!?]+$/, '')
      if (san === '' || san.startsWith('$') || RESULTS.has(san)) continue
      before = chess.fen()
      const move = chess.move(san)
      const key = positionKey(before)
      if (!moves.has(key)) moves.set(key, move.from + move.to + (move.promotion ?? ''))
    }
    return moves
  })
}

/** The course's move here: from the line the lesson says it is on ("Line 2 of 4"), else any line. */
async function courseMove(d: Director, moves: ChapterMoves, fen: string): Promise<string | undefined> {
  const key = positionKey(fen)
  const counter = await d.page
    .getByText(/^Line \d+ of \d+/)
    .first()
    .textContent({ timeout: 300 })
    .catch(() => null)
  const line = counter ? Number(/^Line (\d+)/.exec(counter)?.[1]) - 1 : -1
  return moves[line]?.get(key) ?? moves.map((game) => game.get(key)).find(Boolean)
}

/** The side the board is turned to: the player's side in lessons, reviews and drills. */
export async function playerSide(d: Director): Promise<'w' | 'b'> {
  const black = await d.page.locator('.orientation-black').count()
  return black > 0 ? 'b' : 'w'
}

/** Plays the course's move in the position on the board, waiting for the board to take a move. */
export async function playCourseMove(d: Director, moves: ChapterMoves, pause = 900) {
  await d.page.locator('.cg-wrap.manipulable').first().waitFor()
  await d.wait(400)
  // Between two review cards the board briefly shows the last one's end: read it again.
  let fen = ''
  let move: string | undefined
  for (let read = 0; read < 12 && !move; read += 1) {
    if (read > 0) await d.wait(250)
    fen = await boardFen(d, await playerSide(d))
    move = await courseMove(d, moves, fen)
  }
  if (!move) throw new Error(`The course has no move in ${fen}`)
  await play(d, move, pause)
}

/** Steps a lesson on, pressing Next and playing the course's moves, until `done` says stop. */
export async function stepLesson(d: Director, moves: ChapterMoves, done: () => Promise<boolean>) {
  for (let step = 0; step < 300; step += 1) {
    if (await done()) return
    const next = d.page.getByRole('button', { name: /^(Next|Skip|Continue)/ }).first()
    if (await next.isVisible().catch(() => false)) await d.page.keyboard.press('Enter')
    else if ((await d.page.locator('.cg-wrap.manipulable').count()) > 0) await playCourseMove(d, moves, 300)
    await d.wait(350)
  }
  throw new Error('The lesson never got there')
}

/** Plays a legal move other than the course's, preferring a quiet pawn move: a wrong answer. */
export async function missCourseMove(d: Director, moves: ChapterMoves, pause = 1200) {
  await d.page.locator('.cg-wrap.manipulable').first().waitFor()
  await d.wait(400)
  const fen = await boardFen(d, await playerSide(d))
  const right = await courseMove(d, moves, fen)
  const legal = new Chess(fen, { skipValidation: true })
    .moves({ verbose: true })
    .filter((move) => move.from + move.to !== right?.slice(0, 4))
  const move = legal.find((candidate) => candidate.piece === 'p' && !candidate.captured) ?? legal[0]
  if (!move) throw new Error('No wrong move to play')
  await play(d, move.from + move.to, pause)
}

/** Solves `count` puzzles of a set or a trainer, moving on after each. */
export async function solveSeveral(d: Director, count: number, pause = 500) {
  for (let puzzle = 0; puzzle < count; puzzle += 1) {
    await solvePuzzle(d, pause)
    await d.wait(700)
    await nextPuzzle(d)
  }
}

/** Every legal move in a three-piece ending, with what it leaves the opponent: from the app's solver. */
function endingMoves(fen: string) {
  const chess = new Chess(fen, { skipValidation: true })
  return chess.moves({ verbose: true }).map((move) => {
    chess.move(move)
    const after = chess.isCheckmate()
      ? { result: 'loss' as const, plies: 0 }
      : threePieceMateDistance(chess.fen())
    chess.undo()
    return { uci: move.from + move.to, after }
  })
}

/** A winning move a few plies slower than the fastest: one a drill still counts, with a word. */
export function slowerWin(fen: string): string {
  const wins = endingMoves(fen)
    .flatMap(({ uci, after }) => (after?.result === 'loss' ? [{ uci, plies: after.plies }] : []))
    .toSorted((a, b) => a.plies - b.plies)
  const fastest = wins[0]
  if (!fastest) throw new Error(`No winning move in ${fen}`)
  // Slower by more than two plies and at most eight: what the drills call right, but slower.
  const slower = wins.find(({ plies }) => plies > fastest.plies + 2 && plies <= fastest.plies + 8)
  return (slower ?? fastest).uci
}

/** A move that throws a won three-piece ending away. */
export function drawingMove(fen: string): string {
  const move = endingMoves(fen).find(({ after }) => after?.result !== 'loss')
  if (!move) throw new Error(`Every move still wins in ${fen}`)
  return move.uci
}

/** Solves the puzzle on screen with plain clicks and short waits: for setups, off camera. */
export async function quickSolve(d: Director) {
  await d.page.locator('.cg-wrap.manipulable').first().waitFor()
  // The opening move plays itself first, as in the trainer.
  await d.wait(900)
  const line = await puzzleLine(d)
  for (const [index, move] of line.solution.entries()) {
    if (index % 2 === 1) {
      // The opponent's reply plays itself.
      await d.wait(500)
      continue
    }
    for (const square of [move.from, move.to]) {
      const point = await d.square(square)
      await d.page.mouse.click(point.x, point.y)
    }
    await d.wait(200)
  }
}
