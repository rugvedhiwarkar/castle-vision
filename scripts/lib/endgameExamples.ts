/**
 * Finding real games for the endgame course's "how players at your level go wrong" examples
 * (docs/plans/endgame-course.md, "Sources"): games between two 800–1300 players from a Lichess
 * monthly database (CC0) that reached one of the course's endings, where a move threw the
 * result away.
 */

/** One game of a PGN file: its tag pairs and its movetext. */
export interface PgnGame {
  headers: Readonly<Record<string, string>>
  movetext: string
}

const TAG = /^\[(\w+) "(.*)"\]$/

/** Splits a PGN stream into games; Lichess writes tags, a blank line, then one line of moves. */
export async function* readPgnGames(
  lines: AsyncIterable<string> | Iterable<string>,
): AsyncGenerator<PgnGame> {
  let headers: Record<string, string> = {}
  let movetext: string[] = []
  for await (const raw of lines) {
    const line = raw.trim()
    const tag = TAG.exec(line)
    if (tag) {
      if (movetext.length) {
        yield { headers, movetext: movetext.join(' ') }
        headers = {}
        movetext = []
      }
      headers[tag[1] ?? ''] = tag[2] ?? ''
    } else if (line) {
      movetext.push(line)
    }
  }
  if (movetext.length) yield { headers, movetext: movetext.join(' ') }
}

/** The moves of a movetext, without numbers, comments, annotations or the result. */
export function sanMoves(movetext: string): string[] {
  return movetext
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\$\d+/g, ' ')
    .split(/\s+/)
    .filter((token) => token && !/^\d+\.+$/.test(token) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token))
    .map((token) => token.replace(/^\d+\.+/, '').replace(/[!?]+$/, ''))
    .filter(Boolean)
}

/** Speeds whose games show real thinking; bullet games mostly show the clock. */
const SPEEDS = /^Rated (Blitz|Rapid|Classical) game$/

/** A rated blitz, rapid or classical game between two players inside the band. */
export function playedAtLevel(headers: Readonly<Record<string, string>>, min = 800, max = 1300): boolean {
  const inBand = (elo: string | undefined) => {
    const rating = Number(elo)
    return Number.isFinite(rating) && rating >= min && rating <= max
  }
  return SPEEDS.test(headers['Event'] ?? '') && inBand(headers['WhiteElo']) && inBand(headers['BlackElo'])
}

const VALUES: Readonly<Record<string, number>> = { Q: 9, R: 5, B: 3, N: 3, P: 1 }

function sideMaterial(board: string, white: boolean): string {
  const pieces = [...board]
    .filter((c) => (white ? /[QRBNP]/ : /[qrbnp]/).test(c))
    .map((c) => c.toUpperCase())
    .toSorted((a, b) => (VALUES[b] ?? 0) - (VALUES[a] ?? 0))
  return `K${pieces.join('')}`
}

const worth = (side: string) => [...side].reduce((sum, piece) => sum + (VALUES[piece] ?? 0), 0)

/** The material in tablebase naming, stronger side first: "KRPvKR", "KPPvKP". */
export function materialKey(fen: string): string {
  const board = fen.split(' ')[0] ?? ''
  const sides = [sideMaterial(board, true), sideMaterial(board, false)]
  return sides.toSorted((a, b) => worth(b) - worth(a) || b.length - a.length || (a < b ? -1 : 1)).join('v')
}

/**
 * Whether the course teaches this material: kings with queens, rooks and pawns only, and at
 * most five pieces, so the local tables can judge every move.
 */
export const isCourseMaterial = (key: string): boolean =>
  key.replace('v', '').length <= 5 && /^K[QRP]*vK[QRP]*$/.test(key)

/** Win, draw or loss, with the fifty-move rule's cursed results counted as draws. */
export type Outcome = 'win' | 'draw' | 'loss'

export const outcomeOf = (wdl: number): Outcome => (wdl > 1 ? 'win' : wdl < -1 ? 'loss' : 'draw')

const RANK: Readonly<Record<Outcome, number>> = { loss: 0, draw: 1, win: 2 }

/** Whether a move changed the mover's result from `before` to something worse. */
export const throwsAway = (before: Outcome, after: Outcome): boolean => RANK[after] < RANK[before]
