/**
 * Material balances as Syzygy names them: each side's pieces in the order KQRBNP, the
 * stronger side first (more pieces, then stronger pieces), e.g. `KRPvKR`. Dependency-free so
 * the download script can import it directly.
 */

/** Pieces in Syzygy's order, strongest first. */
export const PIECE_ORDER = 'KQRBNP'

/** One side's pieces in Syzygy's order. */
export const sortSide = (side: string): string =>
  [...side].toSorted((a, b) => PIECE_ORDER.indexOf(a) - PIECE_ORDER.indexOf(b)).join('')

/** Negative when `a` names the stronger side by Syzygy's rule: more pieces, then stronger pieces. */
function compareSides(a: string, b: string): number {
  if (a.length !== b.length) return b.length - a.length
  for (let i = 0; i < a.length; i++) {
    const difference = PIECE_ORDER.indexOf(a.charAt(i)) - PIECE_ORDER.indexOf(b.charAt(i))
    if (difference !== 0) return difference
  }
  return 0
}

/** The two sides of `material` (`KRvKP` → `['KR', 'KP']`), each sorted; throws on anything else. */
export function splitMaterial(material: string): [white: string, black: string] {
  const sides = material.split('v')
  const [white, black] = sides
  if (sides.length !== 2 || white === undefined || black === undefined) {
    throw new Error(`Not a material balance: ${material}`)
  }
  const sorted: [string, string] = [sortSide(white), sortSide(black)]
  for (const side of sorted) {
    if (!/^KQ*R*B*N*P*$/.test(side)) throw new Error(`Not a side: ${side}`)
  }
  return sorted
}

/** The table name for a material balance in either order, e.g. `KRvKRP` → `KRPvKR`. */
export function tableName(material: string): string {
  const [first, second] = splitMaterial(material).toSorted(compareSides)
  return `${first}v${second}`
}
