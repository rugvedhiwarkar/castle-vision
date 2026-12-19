import type { Config } from 'chessground/config'

/**
 * chessground erases every drawn arrow whenever it is given a position, even the one it
 * already shows. A board update that only changes highlights (a right-clicked square, a
 * hint) must therefore leave the position out, or it wipes the player's arrows. Arrows
 * still clear when the position really changes, since they belong to the old one.
 */
export function withoutUnchangedPosition(config: Config, shownFen: string | null): Config {
  if (config.fen === undefined || config.fen !== shownFen) return config
  const { fen: _unchanged, ...rest } = config
  return rest
}
