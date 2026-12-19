/**
 * Draws knight-move arrows as an "L" (two squares along, one across) instead of a
 * straight diagonal.
 *
 * chessground renders every drawn arrow as an SVG <line> in a square-unit coordinate
 * space (1 = one square) and shortens it at the head by a small margin so the
 * arrowhead lands inside the target square. We recognise knight-move lines by their
 * direction and replace them with an equivalent L-shaped <path>, keeping the stroke,
 * opacity and arrowhead marker so brush colours and highlights are preserved.
 */

const KNIGHT_LENGTH = Math.sqrt(5)
/** How far a line's direction may deviate (in squares) from an exact knight vector. */
const DIRECTION_TOLERANCE = 0.05

type Point = readonly [x: number, y: number]

const round = (value: number): number => Math.round(value * 1e4) / 1e4

/**
 * SVG path data for the L-shaped version of a chessground arrow line from (x1, y1) to
 * (x2, y2), or `null` if the line is not a knight move.
 */
export function knightArrowPath(x1: number, y1: number, x2: number, y2: number): string | null {
  const length = Math.hypot(x2 - x1, y2 - y1)
  if (!Number.isFinite(length) || length === 0 || length > KNIGHT_LENGTH) return null

  // Undo chessground's head margin by stretching the line to a full knight hop.
  const scale = KNIGHT_LENGTH / length
  const fx = (x2 - x1) * scale
  const fy = (y2 - y1) * scale
  const ox = Math.round(fx)
  const oy = Math.round(fy)
  const isKnightVector =
    (Math.abs(ox) === 1 && Math.abs(oy) === 2) || (Math.abs(ox) === 2 && Math.abs(oy) === 1)
  if (!isKnightVector || Math.hypot(fx - ox, fy - oy) > DIRECTION_TOLERANCE) return null

  const margin = KNIGHT_LENGTH - length
  // The long (two-square) leg comes first, then the one-square turn into the target.
  const corner: Point = Math.abs(ox) === 2 ? [x1 + ox, y1] : [x1, y1 + oy]
  const target: Point = [x1 + ox, y1 + oy]
  const tip: Point = [
    target[0] - Math.sign(target[0] - corner[0]) * margin,
    target[1] - Math.sign(target[1] - corner[1]) * margin,
  ]

  return `M${round(x1)} ${round(y1)} L${round(corner[0])} ${round(corner[1])} L${round(tip[0])} ${round(tip[1])}`
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const LINE_GEOMETRY = new Set(['x1', 'y1', 'x2', 'y2'])

function bendIfKnightMove(line: SVGLineElement): void {
  const read = (name: string) => Number(line.getAttribute(name))
  const d = knightArrowPath(read('x1'), read('y1'), read('x2'), read('y2'))
  if (!d) return

  const path = document.createElementNS(SVG_NS, 'path')
  for (const { name, value } of line.attributes) {
    if (!LINE_GEOMETRY.has(name)) path.setAttribute(name, value)
  }
  path.setAttribute('d', d)
  path.setAttribute('fill', 'none')
  path.setAttribute('stroke-linejoin', 'round')
  line.replaceWith(path)
}

function bendWithin(node: Node): void {
  if (node instanceof SVGLineElement) {
    if (node.closest('svg.cg-shapes')) bendIfKnightMove(node)
  } else if (node instanceof Element) {
    node.querySelectorAll<SVGLineElement>('svg.cg-shapes line').forEach(bendIfKnightMove)
  }
}

/**
 * Keeps knight-move arrows L-shaped under `root` (a chessground host), including the
 * arrow being dragged. Mutation callbacks run before paint, so straight lines never show.
 * Returns a function that stops observing.
 */
export function observeKnightArrows(root: HTMLElement): () => void {
  bendWithin(root)
  const observer = new MutationObserver((records) => {
    for (const record of records) record.addedNodes.forEach(bendWithin)
  })
  observer.observe(root, { childList: true, subtree: true })
  return () => observer.disconnect()
}
