import { isSquare, type Square } from './square'

export const PROMOTION_PIECES = ['q', 'r', 'b', 'n'] as const
export type PromotionPiece = (typeof PROMOTION_PIECES)[number]

/** A move in coordinate form, e.g. e2e4 or e7e8q. */
export interface UciMove {
  from: Square
  to: Square
  promotion?: PromotionPiece
}

const isPromotionPiece = (value: string): value is PromotionPiece =>
  (PROMOTION_PIECES as readonly string[]).includes(value)

export function parseUci(uci: string): UciMove {
  const from = uci.slice(0, 2)
  const to = uci.slice(2, 4)
  const promotion = uci.slice(4)
  if (uci.length < 4 || uci.length > 5 || !isSquare(from) || !isSquare(to)) {
    throw new SyntaxError(`Invalid UCI move: "${uci}"`)
  }
  if (promotion === '') return { from, to }
  if (!isPromotionPiece(promotion)) throw new SyntaxError(`Invalid promotion in UCI move: "${uci}"`)
  return { from, to, promotion }
}

export const toUci = ({ from, to, promotion }: UciMove): string => `${from}${to}${promotion ?? ''}`

export const sameMove = (a: UciMove, b: UciMove): boolean =>
  a.from === b.from && a.to === b.to && (a.promotion ?? null) === (b.promotion ?? null)
