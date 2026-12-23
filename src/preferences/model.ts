import {
  BOARD_THEMES,
  PIECE_SETS,
  type BoardTheme,
  type BoardThemeId,
  type PieceSet,
  type PieceSetId,
} from './catalog'
import type { BackgroundGradientId } from './themes'

export { BOARD_THEMES, PIECE_SETS }
export type { BoardTheme, BoardThemeId, PieceSet, PieceSetId }

/** `system` follows the OS between Castle Vision dark and light; anything else names a theme in themes.ts. */
export type AppTheme = string

export interface ArrowColor {
  id: string
  label: string
  color: string
}

/** Colour of the default (unmodified) drawn arrow. Shift / Alt arrows keep their own colours. */
export const ARROW_COLORS = [
  { id: 'green', label: 'Green', color: '#15781b' },
  { id: 'orange', label: 'Orange', color: '#e68f00' },
  { id: 'gold', label: 'Gold', color: '#e2b714' },
  { id: 'blue', label: 'Blue', color: '#2f6fd6' },
  { id: 'red', label: 'Red', color: '#c23b3b' },
  { id: 'purple', label: 'Purple', color: '#8a4fc7' },
  { id: 'teal', label: 'Teal', color: '#14a3a3' },
] as const satisfies readonly ArrowColor[]
export type ArrowColorId = (typeof ARROW_COLORS)[number]['id']

export const arrowColorById = (id: ArrowColorId): ArrowColor =>
  ARROW_COLORS.find((color) => color.id === id) ?? ARROW_COLORS[0]

/** Arrow opacity range (fraction) and thickness range (chessground line-width units, 64 per square). */
export const ARROW_OPACITY = { min: 0.2, max: 1, step: 0.05 } as const
export const ARROW_THICKNESS = { min: 4, max: 18, step: 1 } as const

export const ANIMATION_SPEEDS = ['off', 'fast', 'normal', 'slow'] as const
export type AnimationSpeed = (typeof ANIMATION_SPEEDS)[number]

/** Stockfish builds: `lite` is small and fast to load, `full` is full strength but ~99 MB. */
export const ENGINE_STRENGTHS = ['lite', 'full'] as const
export type EngineStrength = (typeof ENGINE_STRENGTHS)[number]

const ANIMATION_MS: Record<AnimationSpeed, number> = { off: 0, fast: 120, normal: 200, slow: 320 }

export const animationMs = (speed: AnimationSpeed): number => ANIMATION_MS[speed]

/**
 * What sits behind the app: nothing, the built-in picture (public/backgrounds),
 * a built-in gradient, an uploaded image or an image link.
 */
export const BACKGROUND_KINDS = ['none', 'default', 'gradient', 'upload', 'url'] as const
export type BackgroundKind = (typeof BACKGROUND_KINDS)[number]

/** `fit`: the whole picture at no more than its own resolution. `fill`: cover the screen, cropping edges. */
export const BACKGROUND_FITS = ['fit', 'fill'] as const
export type BackgroundFit = (typeof BACKGROUND_FITS)[number]

export const BACKGROUND_BLUR = { min: 0, max: 24, step: 1 } as const
export const BACKGROUND_DIM = { min: 0, max: 0.85, step: 0.05 } as const

/**
 * The pane the pages rest on over a background: `framed` floats inside the window with a margin and rounded corners,
 * `full` reaches every edge under the top bar. The pages inside keep their width either way.
 */
export const PANEL_SIZES = ['framed', 'full'] as const
export type PanelSize = (typeof PANEL_SIZES)[number]

/** How much of the theme colour the pane holds; below a half, text over a bright picture would lose its contrast. */
export const PANEL_OPACITY = { min: 0.5, max: 1, step: 0.05 } as const
export const PANEL_BLUR = { min: 0, max: 48, step: 2 } as const

/** Board width the player can drag to, in CSS pixels (never wider than the space available). */
export const BOARD_SIZE = { min: 240, max: 1000 } as const

export interface Preferences {
  appTheme: AppTheme
  boardTheme: BoardThemeId
  pieceSet: PieceSetId
  showCoordinates: boolean
  showLegalMoves: boolean
  highlightLastMove: boolean
  animationSpeed: AnimationSpeed
  arrowColor: ArrowColorId
  arrowOpacity: number
  arrowThickness: number
  /** Woodpecker: load the next puzzle automatically after a solve. */
  autoAdvance: boolean
  /** Board width in px chosen with the resize handle; `null` fits the board to the page. */
  boardSize: number | null
  backgroundKind: BackgroundKind
  backgroundGradient: BackgroundGradientId
  /** Image link used when `backgroundKind` is `url`. */
  backgroundUrl: string
  /** How a picture (uploaded or linked) is sized to the screen. */
  backgroundFit: BackgroundFit
  /** Blur radius in px applied to the background. */
  backgroundBlur: number
  /** How strongly the theme colour is laid over the background, 0–1. */
  backgroundDim: number
  /** Frosted, see-through panels (Lichess's transparent look). */
  glass: boolean
  /** The pane under the pages over a background: its size, how solid it is (0.5–1) and its frost in px. */
  panelSize: PanelSize
  panelOpacity: number
  panelBlur: number
  /** Wooden move, capture and check sounds. */
  sound: boolean
  /** Sound volume, 0–1. */
  soundVolume: number
  /** Which Stockfish build analyses positions. */
  engineStrength: EngineStrength
}

export const DEFAULT_PREFERENCES: Preferences = {
  appTheme: 'castle_vision_green',
  boardTheme: 'castle-wood',
  pieceSet: 'castle',
  showCoordinates: true,
  showLegalMoves: true,
  highlightLastMove: true,
  animationSpeed: 'normal',
  arrowColor: 'orange',
  arrowOpacity: 0.9,
  arrowThickness: 6,
  autoAdvance: true,
  boardSize: null,
  backgroundKind: 'gradient',
  backgroundGradient: 'mist',
  backgroundUrl: '',
  backgroundFit: 'fill',
  backgroundBlur: 0,
  backgroundDim: 0.1,
  glass: false,
  panelSize: 'full',
  panelOpacity: 0.6,
  panelBlur: 8,
  sound: true,
  soundVolume: 0.7,
  engineStrength: 'lite',
}

const DEFAULT_BOARD = BOARD_THEMES.find((theme) => theme.id === DEFAULT_PREFERENCES.boardTheme) as BoardTheme

export const boardThemeById = (id: string): BoardTheme =>
  BOARD_THEMES.find((theme) => theme.id === id) ?? DEFAULT_BOARD

export const pieceSetById = (id: string): PieceSet => PIECE_SETS.find((set) => set.id === id) ?? PIECE_SETS[0]
