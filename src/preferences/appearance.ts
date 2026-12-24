import { getBlob } from '@/lib/storage/blobStore'
import type { PersistentStore } from '@/lib/storage/persistentStore'
import { fittedBackgroundSize, type Size } from './backgroundFit'
import { OUR_ARTWORK, OUR_ARTWORK_VERSION, type BoardTheme } from './catalog'
import {
  DEFAULT_PREFERENCES,
  boardThemeById,
  pieceSetById,
  type BackgroundFit,
  type Preferences,
} from './model'
import { pictureThemeStore } from './persistence'
import { pictureSource, pictureThemeColors, readPicturePixels } from './pictureTheme'
import { syncTitleBar } from './titleBar'
import {
  BACKGROUND_GRADIENTS,
  PICTURE_THEME_ID,
  THEME_VARIABLE_NAMES,
  appThemeById,
  themeVariables,
  type BackgroundGradientId,
  type ThemeColors,
} from './themes'

export const PIECE_CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'] as const
export type PieceCode = (typeof PIECE_CODES)[number]

/** The built-in background picture (scripts/build-default-background.ps1). */
export const defaultBackgroundUrl = (base = '/'): string => `${base}backgrounds/default.jpg`

/** IndexedDB key of the uploaded background image. */
export const BACKGROUND_BLOB_KEY = 'background-image'

/** Our own artwork may still be redrawn; the rest never changes, so its saved copies stay valid. */
const versionQuery = (author: string): string => (author === OUR_ARTWORK ? `?v=${OUR_ARTWORK_VERSION}` : '')

export function pieceImageUrl(setId: string, code: PieceCode, base = '/'): string {
  const { format, author } = pieceSetById(setId)
  return `${base}pieces/${setId}/${code}.${format}${versionQuery(author)}`
}

export const boardImageUrl = ({ file, author }: Pick<BoardTheme, 'file' | 'author'>, base = '/'): string =>
  `${base}boards/${file}${versionQuery(author)}`

const gradientCss = (id: BackgroundGradientId): string =>
  (BACKGROUND_GRADIENTS.find((gradient) => gradient.id === id) ?? BACKGROUND_GRADIENTS[0]).css

/** Quotes a URL for use inside CSS `url()`. */
const cssUrl = (url: string): string => `url("${url.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}")`

/**
 * CSS custom properties that skin every board: the board image, coordinate colours and
 * one image per piece. Consumed by Chessboard.css; pure so it can be unit-tested.
 */
export function appearanceVariables(
  preferences: Pick<Preferences, 'boardTheme' | 'pieceSet'>,
  base = '/',
): Record<string, string> {
  const theme = boardThemeById(preferences.boardTheme)
  const variables: Record<string, string> = {
    '--board-image': cssUrl(boardImageUrl(theme, base)),
    // Approximate square colours, for UI drawn over the board (promotion picker, samples).
    '--board-light': theme.coordOnDark,
    '--board-dark': theme.coordOnLight,
    '--coord-on-light': theme.coordOnLight,
    '--coord-on-dark': theme.coordOnDark,
  }
  for (const code of PIECE_CODES) {
    variables[`--piece-${code}`] = cssUrl(pieceImageUrl(preferences.pieceSet, code, base))
  }
  return variables
}

/** The page pane's look over a background (AppLayout.module.css); pure so it can be unit-tested. */
export function panelVariables(
  preferences: Pick<Preferences, 'panelOpacity' | 'panelBlur'>,
): Record<string, string> {
  return {
    '--panel-opacity': `${Math.round(preferences.panelOpacity * 100)}%`,
    '--panel-blur': `${preferences.panelBlur}px`,
  }
}

/** Object URL of the uploaded background currently in use, revoked when replaced. */
let uploadedUrl: string | null = null
/** Guards against an older async load finishing after a newer one. */
let backgroundRequest = 0
/** The background last applied, so unrelated preference changes do not reload the image. */
let appliedBackground: string | null = null
/** Pixel size of the background picture in use; null for gradients or while it loads. */
let pictureSize: Size | null = null
let pictureFit: BackgroundFit = 'fit'
let pictureBlur = 0
let pictureDim = 0
let glassOn = false
/** The picture behind the app, for the theme that takes its colours from it. */
let pictureUrl: string | null = null
let currentPictureSource: string | null = null
/** The background request whose picture was last read for colours. */
let readForThemeRequest = 0
let activeAppTheme: string | null = null

function release() {
  if (uploadedUrl) URL.revokeObjectURL(uploadedUrl)
  uploadedUrl = null
}

/**
 * Sizes a picture background. `fill` leaves the stylesheet's `cover`; `fit` sets an
 * explicit size and position, rounded to whole device pixels so an unblurred picture is
 * drawn pixel for pixel rather than resampled.
 */
function sizePicture(root: HTMLElement) {
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  // A window not laid out yet (hidden, minimised) reports 0 × 0; cover until it resizes.
  if (!pictureSize || pictureFit === 'fill' || viewport.width === 0 || viewport.height === 0) {
    root.style.removeProperty('--app-background-size')
    root.style.removeProperty('--app-background-position')
    return
  }
  const ratio = window.devicePixelRatio || 1
  const snap = (value: number) => Math.round(value * ratio) / ratio
  const size = fittedBackgroundSize(pictureSize, viewport, ratio)
  const width = snap(size.width)
  const height = snap(size.height)
  // The layer overscans by twice the blur radius on each side (global.css).
  const overscan = pictureBlur * 2
  root.style.setProperty('--app-background-size', `${width}px ${height}px`)
  root.style.setProperty(
    '--app-background-position',
    `${snap(overscan + (viewport.width - width) / 2)}px ${snap(overscan + (viewport.height - height) / 2)}px`,
  )
}

/** Colours the installed app's title bar to match the top of the page as it now looks. */
const refreshTitleBar = () => syncTitleBar({ pictureUrl, fit: pictureFit, dim: pictureDim, glass: glassOn })

/** Resizing, browser zoom and moving to a screen of another pixel density all resize the viewport. */
function resizePicture() {
  sizePicture(document.documentElement)
  refreshTitleBar()
}

/**
 * Reads a picture's pixel size, then sizes the background to it. The load event suffices:
 * dimensions are known by then, and `decode()` would stall while the page is hidden. A
 * picture that fails to load is left to CSS as it stands.
 */
function measurePicture(url: string, request: number, root: HTMLElement) {
  const image = new Image()
  image.addEventListener(
    'load',
    () => {
      if (request !== backgroundRequest || image.naturalWidth === 0) return
      pictureSize = { width: image.naturalWidth, height: image.naturalHeight }
      sizePicture(root)
    },
    { once: true },
  )
  image.src = url
}

function setBackground(root: HTMLElement, image: string | null) {
  if (image) {
    root.dataset.background = ''
    root.style.setProperty('--app-background', image)
  } else {
    delete root.dataset.background
    root.style.removeProperty('--app-background')
  }
}

function applyBackground(preferences: Preferences, root: HTMLElement, force = false) {
  root.style.setProperty('--app-background-blur', `${preferences.backgroundBlur}px`)
  root.style.setProperty('--app-background-dim', String(preferences.backgroundDim))
  pictureFit = preferences.backgroundFit
  pictureBlur = preferences.backgroundBlur
  pictureDim = preferences.backgroundDim
  sizePicture(root)

  const key = `${preferences.backgroundKind}|${preferences.backgroundGradient}|${preferences.backgroundUrl}`
  if (!force && key === appliedBackground) return
  appliedBackground = key
  const request = ++backgroundRequest
  pictureSize = null
  pictureUrl = null
  currentPictureSource = pictureSource(preferences)
  sizePicture(root)

  switch (preferences.backgroundKind) {
    case 'none':
      release()
      setBackground(root, null)
      break
    case 'gradient':
      release()
      setBackground(root, gradientCss(preferences.backgroundGradient))
      break
    case 'default': {
      release()
      const url = defaultBackgroundUrl(import.meta.env.BASE_URL)
      setBackground(root, cssUrl(url))
      measurePicture(url, request, root)
      pictureUrl = url
      break
    }
    case 'url': {
      release()
      const url = preferences.backgroundUrl.trim()
      setBackground(root, url ? cssUrl(url) : null)
      if (url) measurePicture(url, request, root)
      pictureUrl = url || null
      break
    }
    case 'upload':
      void getBlob(BACKGROUND_BLOB_KEY).then((blob) => {
        if (request !== backgroundRequest) return
        release()
        uploadedUrl = blob ? URL.createObjectURL(blob) : null
        setBackground(root, uploadedUrl ? cssUrl(uploadedUrl) : null)
        if (uploadedUrl) measurePicture(uploadedUrl, request, root)
        pictureUrl = uploadedUrl
        adaptThemeToPicture(root)
        refreshTitleBar()
      })
      break
  }
}

/** The picture theme's colours: the current picture's if known, else the default theme's. */
function pictureThemeOrDefault(): ThemeColors | undefined {
  const saved = pictureThemeStore.get()
  return saved && saved.source === currentPictureSource
    ? saved.colors
    : appThemeById(DEFAULT_PREFERENCES.appTheme)?.colors
}

function applyTheme(appTheme: string, root: HTMLElement) {
  activeAppTheme = appTheme
  for (const name of THEME_VARIABLE_NAMES) root.style.removeProperty(name)
  if (appTheme === 'system') {
    delete root.dataset.theme
    return
  }
  if (appTheme === 'dark' || appTheme === 'light') {
    root.dataset.theme = appTheme
    return
  }
  const colors = appTheme === PICTURE_THEME_ID ? pictureThemeOrDefault() : appThemeById(appTheme)?.colors
  if (!colors) {
    delete root.dataset.theme
    return
  }
  root.dataset.theme = 'custom'
  for (const [name, value] of Object.entries(themeVariables(colors))) root.style.setProperty(name, value)
}

/**
 * Reads the current picture's colours once, when the picture theme is on. Saved colours
 * already show meanwhile; a picture that cannot be read leaves the theme as it is.
 */
function adaptThemeToPicture(root: HTMLElement) {
  const request = backgroundRequest
  const url = pictureUrl
  const source = currentPictureSource
  if (activeAppTheme !== PICTURE_THEME_ID || !url || !source || readForThemeRequest === request) return
  readForThemeRequest = request
  void readPicturePixels(url).then((pixels) => {
    if (request !== backgroundRequest || !pixels) return
    const colors = pictureThemeColors(pixels)
    if (!colors) return
    pictureThemeStore.set({ source, colors })
    if (activeAppTheme !== PICTURE_THEME_ID) return
    applyTheme(PICTURE_THEME_ID, root)
    refreshTitleBar()
  })
}

/** Applies theme, background, board size and board skin to the document root. */
export function applyAppearance(
  preferences: Preferences,
  root: HTMLElement = document.documentElement,
): void {
  // The background first: the picture theme depends on which picture is chosen.
  applyBackground(preferences, root)
  applyTheme(preferences.appTheme, root)
  adaptThemeToPicture(root)
  if (preferences.glass) root.dataset.glass = ''
  else delete root.dataset.glass
  glassOn = preferences.glass
  root.dataset.panel = preferences.panelSize
  for (const [name, value] of Object.entries(panelVariables(preferences))) root.style.setProperty(name, value)

  if (preferences.boardSize === null) root.style.removeProperty('--board-size')
  else root.style.setProperty('--board-size', `${preferences.boardSize}px`)

  for (const [name, value] of Object.entries(appearanceVariables(preferences, import.meta.env.BASE_URL))) {
    root.style.setProperty(name, value)
  }
  refreshTitleBar()
}

/** Re-reads the uploaded background image, e.g. after a new one was saved. */
export function refreshBackground(preferences: Preferences): void {
  const root = document.documentElement
  applyBackground(preferences, root, true)
  adaptThemeToPicture(root)
  refreshTitleBar()
}

/**
 * Restricted piece sets are git-ignored and only exist after `npm run data:lichess`.
 * If the chosen set's images are missing, fall back to the default set.
 */
function ensurePieceSetAvailable(store: PersistentStore<Preferences>) {
  const { pieceSet } = store.get()
  const probe = new Image()
  probe.addEventListener(
    'error',
    () => {
      if (store.get().pieceSet !== pieceSet) return
      console.error(`Piece set "${pieceSet}" is not installed (run npm run data:lichess); using the default.`)
      store.set((current) => ({ ...current, pieceSet: 'cburnett' }))
    },
    { once: true },
  )
  probe.src = pieceImageUrl(pieceSet, 'wN', import.meta.env.BASE_URL)
}

/** Applies the stored appearance now and whenever it changes; returns an unsubscribe function. */
export function bindAppearance(store: PersistentStore<Preferences>): () => void {
  applyAppearance(store.get())
  ensurePieceSetAvailable(store)
  let previous = store.get()
  window.addEventListener('resize', resizePicture)
  // The system theme follows the device's light or dark mode, which can change at any time.
  const colorScheme = window.matchMedia('(prefers-color-scheme: light)')
  colorScheme.addEventListener('change', refreshTitleBar)
  const unsubscribe = store.subscribe(() => {
    const next = store.get()
    applyAppearance(next)
    if (next.pieceSet !== previous.pieceSet) ensurePieceSetAvailable(store)
    previous = next
  })
  return () => {
    window.removeEventListener('resize', resizePicture)
    colorScheme.removeEventListener('change', refreshTitleBar)
    unsubscribe()
  }
}
