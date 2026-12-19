/**
 * Which colour a right-click draws in, from the keys held (the owner's request, 2026-11-26): six
 * combinations, six colours, for arrows and square highlights alike. chessground tells only four
 * apart (it treats Ctrl as Shift), so the board reads the keys itself and recolours what was drawn.
 */

/** Plain, Shift, Alt, Alt+Shift (chessground's own four), then Ctrl and Alt+Ctrl. */
export const DRAW_BRUSHES = ['green', 'red', 'blue', 'yellow', 'purple', 'pink'] as const
export type DrawBrush = (typeof DRAW_BRUSHES)[number]

export interface HeldKeys {
  shift: boolean
  ctrl: boolean
  alt: boolean
}

/** Ctrl counts before Shift, so Ctrl+Shift draws as Ctrl. */
export function brushFor({ shift, ctrl, alt }: HeldKeys): DrawBrush {
  if (ctrl) return alt ? 'pink' : 'purple'
  if (alt) return shift ? 'yellow' : 'blue'
  return shift ? 'red' : 'green'
}

export const heldKeys = (event: Pick<MouseEvent, 'shiftKey' | 'ctrlKey' | 'altKey'>): HeldKeys => ({
  shift: event.shiftKey,
  ctrl: event.ctrlKey,
  alt: event.altKey,
})

interface Shape {
  orig: string
  dest?: string | undefined
  brush?: string | undefined
}

const samePlace = (a: Shape, b: Shape) => a.orig === b.orig && a.dest === b.dest
const sameShape = (a: Shape, b: Shape) => samePlace(a, b) && a.brush === b.brush

/**
 * The shapes after one right-click drawing, decided by the board's own rule rather than
 * chessground's: the shape drawn takes `brush`; drawing it again in the same colour removes it, in
 * another colour recolours it. `next` is chessground's list, which only shows where the change was.
 */
export function redraw<T extends Shape>(previous: readonly T[], next: readonly T[], brush: DrawBrush): T[] {
  const changed =
    next.find((shape) => !previous.some((other) => sameShape(shape, other))) ??
    previous.find((shape) => !next.some((other) => sameShape(shape, other)))
  if (!changed) return [...next]
  const before = previous.find((shape) => samePlace(shape, changed))
  const others = previous.filter((shape) => !samePlace(shape, changed))
  return before?.brush === brush ? others : [...others, { ...changed, brush }]
}
