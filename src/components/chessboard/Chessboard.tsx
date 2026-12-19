import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { Config } from 'chessground/config'
import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import { isSquare, type Color, type Square } from '@/lib/chess/square'
import { useLatest } from '@/hooks/useLatest'
import { animationMs, arrowColorById, type Preferences } from '@/preferences/model'
import { usePreferences } from '@/preferences/usePreferences'
import 'chessground/assets/chessground.base.css'
// Interaction colours (move dots, selection, check); square colours and pieces come from Chessboard.css.
import 'chessground/assets/chessground.brown.css'
import { arrowBrushes } from './arrowBrushes'
import { brushFor, heldKeys, redraw, type HeldKeys } from './drawColours'
import { observeKnightArrows } from './knightArrows'
import { withoutUnchangedPosition } from './positionUpdate'
import { markClass, splitCircles, toggleMarks, type SquareMarks } from './squareMarks'
import { useBoardResize } from './useBoardResize'
import { moveSound } from '@/sound/moveSound'
import { sounds } from '@/sound/soundPlayer'
import './Chessboard.css'

export const EMPTY_BOARD_FEN = '8/8/8/8/8/8/8/8'

/**
 * Square highlight variants; mapped to `square--<variant>` classes in Chessboard.css.
 * `mention`: a square a coach is talking about. `centre`: the centre, shaded in opening lessons.
 */
export type SquareHighlight = 'target' | 'correct' | 'wrong' | 'hint' | 'mention' | 'centre'

export interface MovableConfig {
  color: Color
  dests: ReadonlyMap<Square, readonly Square[]>
}

/**
 * A programmatic arrow in one of the drawing brushes, or, with `svg`, a picture drawn over
 * the `orig` square in a 100×100 box. Without `dest` or `svg` (a PGN `[%csl]` circle, say)
 * the square is tinted in the brush's colour, the way right-click marks are.
 */
export interface BoardShape {
  orig: Square
  dest?: Square
  brush?: ShapeBrush
  svg?: string
}

type ShapeBrush = 'green' | 'red' | 'blue' | 'yellow'
type ShapeTints = ReadonlyMap<Square, ShapeBrush>

const isTint = (shape: BoardShape): boolean => shape.dest === undefined && shape.svg === undefined

const shapeTints = (shapes: readonly BoardShape[] | undefined): ShapeTints =>
  new Map((shapes ?? []).filter(isTint).map(({ orig, brush = 'green' }) => [orig, brush]))

export interface ChessboardProps {
  /** Full FEN or just its piece-placement field. */
  fen?: string
  orientation: Color
  turnColor?: Color
  /** Overrides the player's coordinates preference for this board. */
  showCoordinates?: boolean
  lastMove?: readonly [Square, Square] | null
  /** Highlights the king of `turnColor` as in check. */
  check?: boolean
  highlights?: ReadonlyMap<Square, SquareHighlight>
  /** When set, the given side may move pieces to the listed destinations. */
  movable?: MovableConfig | null
  onMove?: (from: Square, to: Square) => void
  /** Bump to force the board back to `fen`, e.g. after the caller rejects or cancels a move. */
  revision?: number
  onSquareSelect?: (square: Square) => void
  label?: string
  /** Arrows drawn by the app (not the player); styled with the player's arrow preferences. */
  shapes?: readonly BoardShape[]
  /** Rendered above the board, e.g. a promotion picker. */
  overlay?: ReactNode
  /** Shows the corner handle that resizes every practice board (off for previews). */
  resizable?: boolean
  /** Off where positions don't follow from each other, so pieces don't fly between them. */
  animated?: boolean
}

const NO_MARKS: SquareMarks = new Map()

/** Square classes: right-click marks, overridden by the app's tinted squares, then its training highlights. */
const toSquareClasses = (
  highlights: ReadonlyMap<Square, SquareHighlight> | undefined,
  marks: SquareMarks,
  tints: ShapeTints,
): Map<Key, string> =>
  new Map<Key, string>([
    ...[...marks].map(([square, brush]): [Key, string] => [square, markClass(brush)]),
    ...[...tints].map(([square, brush]): [Key, string] => [square, `square--shape-${brush}`]),
    ...[...(highlights ?? [])].map(([square, variant]): [Key, string] => [square, `square--${variant}`]),
  ])

const toDests = (movable: MovableConfig | null): Map<Key, Key[]> =>
  new Map([...(movable?.dests ?? [])].map(([from, to]) => [from, [...to]]))

type DynamicProps = Required<Pick<ChessboardProps, 'fen' | 'turnColor' | 'check' | 'lastMove' | 'movable'>> &
  Pick<ChessboardProps, 'highlights'> & { marks: SquareMarks; tints: ShapeTints }

/** Board state that changes as a position is played, as opposed to static presentation. */
const dynamicConfig = ({
  fen,
  turnColor,
  check,
  lastMove,
  movable,
  highlights,
  marks,
  tints,
}: DynamicProps): Config => ({
  fen,
  turnColor,
  check,
  lastMove: lastMove ? [...lastMove] : undefined,
  movable: { color: movable?.color, dests: toDests(movable) },
  draggable: { enabled: movable !== null },
  highlight: { custom: toSquareClasses(highlights, marks, tints) },
})

/** Board behaviour the player controls on the Preferences page. */
const preferenceConfig = (preferences: Preferences, animated: boolean): Config => {
  const duration = animationMs(preferences.animationSpeed)
  return {
    animation: { enabled: animated && duration > 0, duration },
    movable: { showDests: preferences.showLegalMoves },
    highlight: { lastMove: preferences.highlightLastMove },
    drawable: {
      brushes: arrowBrushes({
        color: arrowColorById(preferences.arrowColor).color,
        opacity: preferences.arrowOpacity,
        thickness: preferences.arrowThickness,
      }),
    },
  }
}

/** chessground draws the arrows and pictures; tinted squares are square classes. */
const toDrawShapes = (shapes: readonly BoardShape[] | undefined): DrawShape[] =>
  (shapes ?? [])
    .filter((shape) => !isTint(shape))
    .map(({ orig, dest, brush = 'green', svg }) =>
      svg ? { orig, customSvg: { html: svg } } : { orig, dest, brush },
    )

/**
 * React binding for chessground (the Lichess board). The imperative instance is
 * created once; subsequent prop changes are applied through `api.set`.
 */
export function Chessboard({
  fen = EMPTY_BOARD_FEN,
  orientation,
  turnColor = 'white',
  showCoordinates: showCoordinatesProp,
  lastMove = null,
  check = false,
  highlights,
  movable = null,
  onMove,
  revision = 0,
  onSquareSelect,
  label = 'Chessboard',
  shapes,
  overlay,
  resizable = false,
  animated = true,
}: ChessboardProps) {
  const boardRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const resize = useBoardResize(boardRef)
  const apiRef = useRef<Api | null>(null)
  /** A right-button drawing under way: the keys held and the arrows before it. */
  const pendingDraw = useRef<{ keys: HeldKeys; before: DrawShape[] } | null>(null)
  const onSelectRef = useLatest(onSquareSelect)
  const onMoveRef = useLatest(onMove)
  const { preferences } = usePreferences()
  const showCoordinates = showCoordinatesProp ?? preferences.showCoordinates
  const fenRef = useLatest(fen)

  // Right-click marks belong to the position they were made in: any move clears them.
  const [markState, setMarkState] = useState<{ fen: string; marks: SquareMarks }>(() => ({
    fen,
    marks: NO_MARKS,
  }))
  const marks = markState.fen === fen ? markState.marks : NO_MARKS
  const tints = useMemo(() => shapeTints(shapes), [shapes])

  const initialRef = useRef({
    tints,
    preferences,
    fen,
    turnColor,
    check,
    lastMove,
    movable,
    highlights,
    orientation,
    showCoordinates,
    shapes,
    animated,
    marks: NO_MARKS,
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const initial = initialRef.current
    const base = dynamicConfig(initial)
    const prefs = preferenceConfig(initial.preferences, initial.animated)
    const api = Chessground(host, {
      ...base,
      orientation: initial.orientation,
      coordinates: initial.showCoordinates,
      animation: prefs.animation,
      movable: {
        ...base.movable,
        ...prefs.movable,
        free: false,
        events: {
          after: (from, to) => {
            if (isSquare(from) && isSquare(to)) onMoveRef.current?.(from, to)
          },
        },
      },
      premovable: { enabled: false },
      drawable: {
        ...prefs.drawable,
        enabled: true,
        visible: true,
        autoShapes: toDrawShapes(initial.shapes),
        // What was drawn takes the colour of the keys held (see drawColours), and a right-clicked
        // square becomes a highlight under the piece instead of a circle.
        onChange: (drawn) => {
          const pending = pendingDraw.current
          pendingDraw.current = null
          const brush = pending ? brushFor(pending.keys) : null
          const { circles, others } = splitCircles(drawn)
          const arrows = brush && pending ? redraw(pending.before, others, brush) : others
          if (brush || circles.length > 0) apiRef.current?.setShapes(arrows)
          if (circles.length === 0) return
          const coloured = brush ? circles.map((circle) => ({ ...circle, brush })) : circles
          const position = fenRef.current
          setMarkState((current) => ({
            fen: position,
            marks: toggleMarks(current.fen === position ? current.marks : NO_MARKS, coloured),
          }))
        },
      },
      highlight: { ...base.highlight, ...prefs.highlight, check: true },
      events: {
        select: (key) => {
          if (isSquare(key)) onSelectRef.current?.(key)
        },
      },
    })
    apiRef.current = api
    // The keys held as a right-button drawing starts, and the arrows before it, read before
    // chessground handles the press (it tells Ctrl from Shift apart no more than its colours).
    const notePress = (event: MouseEvent) => {
      if (event.button !== 2) return
      pendingDraw.current = { keys: heldKeys(event), before: api.state.drawable.shapes.filter((s) => s.dest) }
    }
    host.addEventListener('mousedown', notePress, { capture: true })
    // Arrows drawn along a knight's move are bent into an L.
    const stopKnightArrows = observeKnightArrows(host)
    // chessground repositions pieces when the board resizes but not arrows, whose
    // coordinates are computed from the board's size. Arrows drawn before the first
    // layout (or before a resize) would otherwise stay misplaced. redraw() is debounced
    // to the next frame, after chessground has measured the new size.
    const resizeObserver = new ResizeObserver(() => api.state.dom.redraw())
    resizeObserver.observe(host)
    return () => {
      host.removeEventListener('mousedown', notePress, { capture: true })
      resizeObserver.disconnect()
      stopKnightArrows()
      api.destroy()
      apiRef.current = null
    }
  }, [onMoveRef, onSelectRef, fenRef])

  /** The position chessground was last given, so an update that keeps it does not erase arrows. */
  const shownFen = useRef<string | null>(fen)

  // Callers memoise `lastMove`, `movable` and `highlights` so this only runs on real changes.
  useEffect(() => {
    const config = dynamicConfig({ fen, turnColor, check, lastMove, movable, highlights, marks, tints })
    apiRef.current?.set(withoutUnchangedPosition(config, shownFen.current))
    shownFen.current = fen
  }, [fen, turnColor, check, lastMove, movable, highlights, marks, tints])

  /** A left click on the board clears the marks, as it clears drawn arrows. */
  const clearMarks = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    setMarkState((current) => (current.marks.size === 0 ? current : { ...current, marks: NO_MARKS }))
  }, [])

  useEffect(() => {
    apiRef.current?.set(preferenceConfig(preferences, animated))
  }, [preferences, animated])

  // A new last move (played, replied, or stepped to while reviewing) knocks on the board.
  // Nothing sounds for the position the board first shows.
  const shown = useRef<{ fen: string; move: string | null } | null>(null)
  useEffect(() => {
    const move = lastMove ? `${lastMove[0]}${lastMove[1]}` : null
    const previous = shown.current
    shown.current = { fen, move }
    if (!previous || move === null || fen === previous.fen) return
    sounds.play(moveSound(previous.fen, fen, check))
  }, [fen, lastMove, check])

  // Arrowheads are cached SVG markers, so a new arrow style needs a full redraw.
  const arrowStyle = `${preferences.arrowColor}|${preferences.arrowOpacity}|${preferences.arrowThickness}`
  const drawnArrowStyle = useRef(arrowStyle)
  useEffect(() => {
    if (drawnArrowStyle.current === arrowStyle) return
    drawnArrowStyle.current = arrowStyle
    apiRef.current?.redrawAll()
  }, [arrowStyle])

  useEffect(() => {
    apiRef.current?.setAutoShapes(toDrawShapes(shapes))
  }, [shapes])

  // A bumped revision means the caller rejected or cancelled a move chessground already drew.
  useEffect(() => {
    if (revision > 0) apiRef.current?.set({ fen: fenRef.current })
  }, [revision, fenRef])

  useEffect(() => {
    const api = apiRef.current
    if (!api) return
    // Orientation and coordinate labels are part of the board's static DOM.
    api.set({ orientation, coordinates: showCoordinates })
    api.redrawAll()
  }, [orientation, showCoordinates])

  return (
    <div ref={boardRef} className="chessboard" role="application" aria-label={label}>
      <div ref={hostRef} className="chessboard__host" onPointerDown={clearMarks} />
      {overlay}
      {resizable && (
        <button
          type="button"
          className="chessboard__resize"
          aria-label="Resize board (drag, or use the arrow keys; double-click to reset)"
          title="Drag to resize · double-click to reset"
          onPointerDown={resize.onPointerDown}
          onKeyDown={resize.onKeyDown}
          onDoubleClick={resize.reset}
        />
      )}
    </div>
  )
}
