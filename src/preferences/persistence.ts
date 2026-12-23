import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { LEGACY_BOARD_THEMES } from './catalog'
import {
  ANIMATION_SPEEDS,
  ENGINE_STRENGTHS,
  ARROW_COLORS,
  ARROW_OPACITY,
  ARROW_THICKNESS,
  BACKGROUND_BLUR,
  BACKGROUND_DIM,
  BACKGROUND_FITS,
  BACKGROUND_KINDS,
  BOARD_SIZE,
  BOARD_THEMES,
  DEFAULT_PREFERENCES as D,
  PANEL_BLUR,
  PANEL_OPACITY,
  PANEL_SIZES,
  PIECE_SETS,
  type ArrowColorId,
  type BoardThemeId,
  type PieceSetId,
} from './model'
import { BACKGROUND_GRADIENTS, isKnownAppTheme, type BackgroundGradientId } from './themes'

const ids = <T extends string>(items: readonly { id: T }[]) => items.map((item) => item.id) as [T, ...T[]]

/** Older board ids are carried over to their closest Lichess board. */
const boardTheme = z.preprocess(
  (value) => (typeof value === 'string' ? (LEGACY_BOARD_THEMES[value] ?? value) : value),
  z.enum(ids<BoardThemeId>(BOARD_THEMES)),
)

/**
 * Every field falls back to its default on its own, so adding, removing or renaming an
 * option never resets a player's other choices.
 */
export const preferencesSchema = z.object({
  appTheme: z.string().refine(isKnownAppTheme).catch(D.appTheme),
  boardTheme: boardTheme.catch(D.boardTheme),
  pieceSet: z.enum(ids<PieceSetId>(PIECE_SETS)).catch(D.pieceSet),
  showCoordinates: z.boolean().catch(D.showCoordinates),
  showLegalMoves: z.boolean().catch(D.showLegalMoves),
  highlightLastMove: z.boolean().catch(D.highlightLastMove),
  animationSpeed: z.enum(ANIMATION_SPEEDS).catch(D.animationSpeed),
  arrowColor: z.enum(ids<ArrowColorId>(ARROW_COLORS)).catch(D.arrowColor),
  arrowOpacity: z.number().min(ARROW_OPACITY.min).max(ARROW_OPACITY.max).catch(D.arrowOpacity),
  arrowThickness: z.number().int().min(ARROW_THICKNESS.min).max(ARROW_THICKNESS.max).catch(D.arrowThickness),
  autoAdvance: z.boolean().catch(D.autoAdvance),
  boardSize: z.number().int().min(BOARD_SIZE.min).max(BOARD_SIZE.max).nullable().catch(D.boardSize),
  backgroundKind: z.enum(BACKGROUND_KINDS).catch(D.backgroundKind),
  backgroundGradient: z.enum(ids<BackgroundGradientId>(BACKGROUND_GRADIENTS)).catch(D.backgroundGradient),
  backgroundUrl: z.string().max(2048).catch(D.backgroundUrl),
  backgroundFit: z.enum(BACKGROUND_FITS).catch(D.backgroundFit),
  backgroundBlur: z.number().min(BACKGROUND_BLUR.min).max(BACKGROUND_BLUR.max).catch(D.backgroundBlur),
  backgroundDim: z.number().min(BACKGROUND_DIM.min).max(BACKGROUND_DIM.max).catch(D.backgroundDim),
  glass: z.boolean().catch(D.glass),
  panelSize: z.enum(PANEL_SIZES).catch(D.panelSize),
  panelOpacity: z.number().min(PANEL_OPACITY.min).max(PANEL_OPACITY.max).catch(D.panelOpacity),
  panelBlur: z.number().min(PANEL_BLUR.min).max(PANEL_BLUR.max).catch(D.panelBlur),
  sound: z.boolean().catch(D.sound),
  soundVolume: z.number().min(0).max(1).catch(D.soundVolume),
  engineStrength: z.enum(ENGINE_STRENGTHS).catch(D.engineStrength),
})

export const preferencesStore = createPersistentStore({
  key: 'preferences',
  cloud: true,
  version: 1,
  schema: preferencesSchema,
  fallback: D,
})

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i)

/**
 * The colours last taken from the background picture and which picture gave them, so the
 * page starts in them at once instead of flashing another theme while the picture loads.
 */
export const pictureThemeStore = createPersistentStore({
  key: 'ui.pictureTheme',
  cloud: false,
  version: 1,
  schema: z
    .object({
      source: z.string(),
      colors: z.object({
        bg: hexColor,
        main: hexColor,
        sub: hexColor,
        subAlt: hexColor,
        text: hexColor,
        error: hexColor,
      }),
    })
    .nullable(),
  fallback: null,
})
