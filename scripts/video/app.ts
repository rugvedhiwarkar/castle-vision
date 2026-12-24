/**
 * Filming aids that know the app: getting past the welcome, reading what a board shows, solving
 * the puzzle on screen, stepping a lesson to its next move, importing the Opera Game. Shared by
 * the videos' film files.
 */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { readFile } from 'node:fs/promises'
import { Chess, type Square } from 'chess.js'
import type { Director } from '../lib/videoDirector.ts'
import { threePieceMateDistance } from '../../src/lib/chess/endgame/threePiece.ts'
import { OPERA_GAME_PGN } from './operaGame.ts'

/** In the page: the pieces on the first board, from chessground's piece elements and their cgKey. */
const BOARD_PIECES = `(() => {
  const letters = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' }
  const pieces = {}
  for (const piece of document.querySelector('cg-board')?.querySelectorAll('piece') ?? []) {
    if (!piece.cgKey || piece.classList.contains('ghost') || piece.classList.contains('fading')) continue
    const role = Object.keys(letters).find((name) => piece.classList.contains(name))
    if (role) pieces[piece.cgKey] = piece.classList.contains('white') ? letters[role].toUpperCase() : letters[role]
  }
  return pieces
})()`

/** In the page: the puzzle trainer's `line` prop, walking up the board's React fibres. */
const PUZZLE_LINE = `(() => {
  const host = document.querySelector('cg-board')?.closest('.cg-wrap')?.parentElement
  if (!host) throw new Error('No board on screen')
  const key = Object.keys(host).find((name) => name.startsWith('__reactFiber'))
  for (let fiber = key && host[key]; fiber; fiber = fiber.return) {
    const line = fiber.memoizedProps?.line
    if (line && Array.isArray(line.solution)) return line
  }
  throw new Error('No puzzle on screen')
})()`

export const button = (d: Director, name: string | RegExp) => d.page.getByRole('button', { name }).first()
export const link = (d: Director, name: string | RegExp) => d.page.getByRole('link', { name }).first()
/** A radio button by its exact name, or by a pattern. */
export const radio = (d: Director, name: string | RegExp) =>
  d.page.getByRole('radio', { name, exact: typeof name === 'string' }).first()

/** The game review's Best, with or without its key; a move marked "best" in the list begins with the word too. */
export const bestButton = (d: Director) => button(d, /^Best\s*B?$/)

export const inMain = (d: Director) => d.page.locator('main')
/** A button in the page by its exact text, whatever role it has (the filters are radios). */
export const mainButton = (d: Director, text: string) =>
  inMain(d)
    .locator('button')
    .filter({ hasText: new RegExp(`^${text}$`) })
    .first()
/** A theme to train, in the theme menu and a new Woodpecker set: a link with one theme, a toggle with several. */
export const themeButton = (d: Director, name: string) =>
  inMain(d)
    .locator('li')
    .locator('a, button')
    .filter({ hasText: new RegExp(`^${name}$`) })
    .first()
export const rowHeader = (d: Director, name: string) =>
  d.page.getByRole('rowheader', { name, exact: true }).first()

/** Clicks the square Coordinates asks for. */
export async function answerCoordinate(d: Director) {
  // The prompt also holds a label for screen readers; the square is its last word.
  const prompt = await d.page.locator('[class*="_prompt_"]').first().innerText()
  const square = /([a-h][1-8])\s*$/.exec(prompt)?.[1]
  if (!square) throw new Error(`No square in the prompt "${prompt}"`)
  await d.click(await d.square(square), 450)
}

/** Skips the welcome, so the profile is set up with the app's defaults. */
export async function skipWelcome(d: Director) {
  await d.goto('/welcome')
  await button(d, 'Skip setup').click()
  await d.page.waitForURL((url) => url.pathname === '/')
}

/** Dismisses Home's sign-in cards: the cloud save they offer is not live yet. */
export async function closeSignInCards(d: Director) {
  const close = d.page.getByRole('button', { name: 'Not now' }).first()
  for (let card = 0; card < 4 && (await close.isVisible().catch(() => false)); card += 1) {
    await close.click()
    await d.wait(200)
  }
}

/**
 * Puts Maia in the app's model cache, so no scene shows its one-time 44 MB download. The address
 * and cache name are the app's own (src/features/play/engine/index.ts).
 */
export async function cacheMaia(d: Director) {
  const engine = await readFile('src/features/play/engine/index.ts', 'utf8')
  const sha = /MODEL_SHA256 = '([0-9a-f]{64})'/.exec(engine)?.[1]
  if (!sha) throw new Error('Maia’s model digest was not found in src/features/play/engine/index.ts')
  await d.goto('/')
  await d.page.evaluate(
    `caches.open('castle-vision-models').then((cache) => cache.add('/models/maia3.onnx?v=${sha.slice(0, 12)}'))`,
  )
}

/** Opens a top-bar menu (Train, Analyse) and clicks one of its pages, as a player would. */
export async function openFromMenu(d: Director, menu: string, page: RegExp) {
  // The top bar comes first; a page may have a button of the same name (the explorer's Analyse).
  await d.click(d.page.getByRole('button', { name: menu, exact: true }).first(), 450)
  await d.click(d.page.getByRole('link', { name: page }).first(), 200)
  // On camera, so not for long: a download in the background may never let the page go quiet.
  await d.page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => undefined)
}

/** The pieces on the first board, square by square, from chessground's own piece elements. */
export async function boardPieces(d: Director): Promise<Record<string, string>> {
  return d.page.evaluate<Record<string, string>>(BOARD_PIECES)
}

/** A FEN of the board on screen; castling and en passant are not shown there, so they are left out. */
export async function boardFen(d: Director, turn: 'w' | 'b'): Promise<string> {
  const pieces = await boardPieces(d)
  const rows: string[] = []
  for (let rank = 8; rank >= 1; rank -= 1) {
    let row = ''
    let empty = 0
    for (const file of 'abcdefgh') {
      const piece = pieces[`${file}${rank}`]
      if (piece) {
        row += (empty || '') + piece
        empty = 0
      } else empty += 1
    }
    rows.push(row + (empty || ''))
  }
  return `${rows.join('/')} ${turn} - - 0 1`
}

/** Plays the first of `candidates` (from-to, e.g. "g1f3") that is legal on the board. */
export async function playFirstLegal(
  d: Director,
  turn: 'w' | 'b',
  candidates: readonly string[],
  pause = 600,
) {
  const chess = new Chess(await boardFen(d, turn), { skipValidation: true })
  const legal = new Set(chess.moves({ verbose: true }).map((move) => move.from + move.to))
  const move = candidates.find((candidate) => legal.has(candidate))
  if (!move) throw new Error(`None of ${candidates.join(', ')} is legal here`)
  await d.move(move.slice(0, 2), move.slice(2, 4), undefined, pause)
  return move
}

/**
 * The fastest mate with king and queen (or rook) against a lone king, from the app's own
 * three-piece solver, so endgame drills on camera get the answer right.
 */
export function fastestMate(fen: string): string {
  const chess = new Chess(fen, { skipValidation: true })
  let best: { move: string; plies: number } | undefined
  for (const move of chess.moves({ verbose: true })) {
    chess.move(move)
    const distance = chess.isCheckmate() ? { result: 'loss', plies: 0 } : threePieceMateDistance(chess.fen())
    chess.undo()
    if (distance?.result === 'loss' && (!best || distance.plies < best.plies))
      best = { move: move.from + move.to, plies: distance.plies }
  }
  if (!best) throw new Error(`No winning move in ${fen}`)
  return best.move
}

/** Plays a move given as from-to, e.g. "e2e4". */
export async function play(d: Director, move: string, pause = 600) {
  await d.move(move.slice(0, 2), move.slice(2, 4), undefined, pause)
}

/**
 * Moves to another page the way the app's own links do, through React Router's history, so the
 * recording shows no blank frame of a full page load.
 */
export async function navigate(d: Director, path: string, pause = 700) {
  await d.page.evaluate(
    `history.pushState(null, '', ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent('popstate'))`,
  )
  await d.page.waitForURL((url) => url.pathname + url.search === path)
  await d.wait(pause)
}

/** Opens pages with a board once off camera, so a scene that moves to them does not wait for their files. */
export async function warm(d: Director, paths: readonly string[]) {
  for (const path of paths) {
    await d.goto(path)
    await d.page.locator('cg-board piece').first().waitFor({ timeout: 60_000 })
  }
}

/** Loads Maia off camera and comes back to `path`: the page keeps her ready until it is loaded anew. */
export async function maiaReady(d: Director, path: string) {
  await navigate(d, '/play')
  await d.page.getByText('Maia is ready').first().waitFor({ timeout: 120_000 })
  await navigate(d, path)
}

/** Scrolls back to the page's top, where a phone shows the coach's words over the whole board. */
export async function toTop(d: Director) {
  await d.page.evaluate('scrollTo(0, 0)')
  await d.wait(300)
}

interface PuzzleLine {
  player: 'white' | 'black'
  solution: { from: string; to: string }[]
}

/**
 * The puzzle on screen, read from the board's React props: the trainer keeps the solution there
 * and nowhere else on the page. Only a filming aid; the app never reads it this way.
 */
export async function puzzleLine(d: Director): Promise<PuzzleLine> {
  return d.page.evaluate<PuzzleLine>(PUZZLE_LINE)
}

/** Waits for the opponent's setup move, then plays the player's moves of the solution. */
export async function solvePuzzle(d: Director, pause = 700) {
  await d.page.locator('.cg-wrap.manipulable').first().waitFor()
  await d.wait(900)
  const line = await puzzleLine(d)
  for (const [index, move] of line.solution.entries()) {
    if (index % 2 === 1) {
      await d.wait(650)
      continue
    }
    await d.move(move.from, move.to, undefined, pause)
  }
}

/** Presses Next in a lesson until it waits for the player's move. */
export async function stepToMove(d: Director, limit = 16) {
  for (let step = 0; step < limit; step += 1) {
    const next = d.page.getByRole('button', { name: /^(Next|Skip)/ }).first()
    if (!(await next.isVisible().catch(() => false))) return
    await d.page.keyboard.press('Enter')
    await d.wait(500)
  }
  throw new Error('The lesson never asked for a move')
}

/** Imports the Opera Game, analyses it and lets Maia estimate the game ratings; returns its review address. */
export async function importOperaGame(d: Director): Promise<string> {
  await d.goto('/games')
  await d.page.getByPlaceholder('Paste one or more games in PGN').fill(OPERA_GAME_PGN)
  await d.page
    .getByRole('region', { name: 'Import PGN' })
    .getByRole('button', { name: 'Import', exact: true })
    .click()
  return analyseFirstGame(d)
}

/** Opens the newest imported game, has Stockfish analyse it and Maia rate it; returns its review address. */
export async function analyseFirstGame(d: Director): Promise<string> {
  const review = d.page.locator('a[href^="/games/"]').first()
  await review.waitFor()
  const href = (await review.getAttribute('href')) as string
  await d.goto(href)
  await button(d, 'Analyse it now').click()
  await button(d, 'Start review').waitFor({ timeout: 240_000 })
  // The rating estimate is offered a moment after the analysis; the summary then shows its row.
  const estimate = button(d, 'Estimate game ratings')
  const rated = d.page.getByRole('rowheader', { name: 'Game rating', exact: true })
  await estimate.or(rated).first().waitFor({ timeout: 60_000 })
  if (await estimate.isVisible()) await estimate.click()
  await rated.waitFor({ timeout: 240_000 })
  return href
}

export type { Square }
