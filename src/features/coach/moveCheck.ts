import type { GameFacts, WeekFacts } from './facts'

/**
 * Catches chess the AI made up: any move in its text that the facts do not contain. Only
 * unmistakable moves are checked (piece moves, captures, checks, promotions, castling);
 * a bare square such as "d5" is far more often a square than a pawn move.
 */

const MOVE =
  /(?<![\w-])(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][18]=[QRBN])[+#]?(?![\w-])/g

/** The moves written in `text`, checks and mates stripped, in order of appearance. */
export function movesIn(text: string): string[] {
  return [...text.matchAll(MOVE)].map((match) => match[0].replace(/[+#]$/, ''))
}

const strip = (san: string) => san.replace(/[+#!?]+$/, '')

/** Every move the facts mention, in the form {@link movesIn} returns. */
export function allowedMoves(facts: GameFacts | WeekFacts): Set<string> {
  if (facts.kind === 'week') return new Set()
  return new Set(
    [
      ...facts.allMoves,
      ...facts.moments.flatMap((moment) => [
        ...moment.engineLine,
        moment.better ?? '',
        moment.nextBest?.move ?? '',
        moment.punish?.move ?? '',
        ...(moment.punish?.line ?? []),
      ]),
    ].map(strip),
  )
}

/** Moves in `text` outside `allowed` (SAN, checks and marks ignored); empty when safe to show. */
export function movesOutside(text: string, allowed: Iterable<string>): string[] {
  const known = new Set([...allowed].map(strip))
  return [...new Set(movesIn(text).filter((move) => !known.has(move)))]
}

/** Moves in `text` that are not in the facts; empty when the text is safe to show. */
export const inventedMoves = (text: string, facts: GameFacts | WeekFacts): string[] =>
  movesOutside(text, allowedMoves(facts))
