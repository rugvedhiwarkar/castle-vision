import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PIECE_CODES, appearanceVariables, defaultBackgroundUrl, panelVariables } from './appearance'
import { OUR_ARTWORK, OUR_ARTWORK_VERSION, offeredPieceSets } from './catalog'
import { BOARD_THEMES, DEFAULT_PREFERENCES, PIECE_SETS, animationMs } from './model'
import { preferencesSchema } from './persistence'
import { contrast, ensureContrast, minContrast, mix } from '@/lib/color'
import {
  BUILT_IN_THEMES,
  appThemeById,
  COLOR_THEMES,
  GLASS_MIN_TEXT_CONTRAST,
  glassBackdrops,
  glassPanel,
  glassTint,
  isDarkTheme,
  isKnownAppTheme,
  MIN_CONTRAST,
  resolveTheme,
  themeVariables,
} from './themes'

describe('preferencesSchema', () => {
  it('accepts the defaults unchanged', () => {
    expect(preferencesSchema.parse(DEFAULT_PREFERENCES)).toEqual(DEFAULT_PREFERENCES)
  })

  it('repairs invalid or missing fields individually, keeping valid choices', () => {
    const parsed = preferencesSchema.parse({ pieceSet: 'merida', boardTheme: 'neon', animationSpeed: 3 })
    expect(parsed).toEqual({ ...DEFAULT_PREFERENCES, pieceSet: 'merida' })
  })

  it('carries old board choices over to the closest Lichess board', () => {
    expect(preferencesSchema.parse({ boardTheme: 'graphite' }).boardTheme).toBe('grey')
    expect(preferencesSchema.parse({ boardTheme: 'ocean' }).boardTheme).toBe('blue3')
    expect(preferencesSchema.parse({ boardTheme: 'wood4' }).boardTheme).toBe('castle-wood')
  })

  it('gives players of a removed piece set the default pieces', () => {
    const parsed = preferencesSchema.parse({ pieceSet: 'maestro', boardTheme: 'blue' })
    expect(parsed).toMatchObject({ pieceSet: 'castle', boardTheme: 'blue' })
  })

  it('accepts any known colour theme and rejects unknown ones', () => {
    expect(preferencesSchema.parse({ appTheme: 'serika_dark' }).appTheme).toBe('serika_dark')
    expect(preferencesSchema.parse({ appTheme: 'no-such-theme' }).appTheme).toBe(DEFAULT_PREFERENCES.appTheme)
  })

  it('keeps board sizes within range and allows auto', () => {
    expect(preferencesSchema.parse({ boardSize: 720 }).boardSize).toBe(720)
    expect(preferencesSchema.parse({ boardSize: 10 }).boardSize).toBeNull()
    expect(preferencesSchema.parse({ boardSize: null }).boardSize).toBeNull()
  })

  it('keeps the page pane readable: framed or full, at least half solid', () => {
    const saved = { panelSize: 'framed', panelOpacity: 0.55, panelBlur: 10 }
    expect(preferencesSchema.parse(saved)).toMatchObject(saved)
    const broken = preferencesSchema.parse({ panelSize: 'huge', panelOpacity: 0.2, panelBlur: 99 })
    expect(broken).toMatchObject({ panelSize: 'full', panelOpacity: 0.6, panelBlur: 8 })
  })
})

describe('panelVariables', () => {
  it('gives the pane its opacity as a percentage and its blur in pixels', () => {
    expect(panelVariables({ panelOpacity: 0.85, panelBlur: 12 })).toEqual({
      '--panel-opacity': '85%',
      '--panel-blur': '12px',
    })
  })
})

describe('appearanceVariables', () => {
  it('maps a board to its image and coordinate colours', () => {
    const blue = BOARD_THEMES.find((theme) => theme.id === 'blue')
    expect(appearanceVariables({ boardTheme: 'blue', pieceSet: 'cburnett' }, '/app/')).toMatchObject({
      '--board-image': 'url("/app/boards/blue.png")',
      '--coord-on-light': blue?.coordOnLight,
      '--coord-on-dark': blue?.coordOnDark,
    })
  })

  it('points every piece at the selected set, honouring the base path and file format', () => {
    const variables = appearanceVariables({ boardTheme: 'brown', pieceSet: 'merida' }, '/app/')
    const pieces = Object.entries(variables).filter(([name]) => name.startsWith('--piece-'))
    expect(pieces).toHaveLength(12)
    expect(variables['--piece-wN']).toBe('url("/app/pieces/merida/wN.svg")')
    expect(appearanceVariables({ boardTheme: 'brown', pieceSet: 'sbs-wood' })['--piece-bP']).toBe(
      'url("/pieces/sbs-wood/bP.webp")',
    )
  })

  it('addresses our own artwork by its version, so a redrawn set is never mixed with saved old pieces', () => {
    const variables = appearanceVariables({ boardTheme: 'castle-wood', pieceSet: 'castle' })
    expect(variables['--board-image']).toBe(`url("/boards/castle-wood.webp?v=${OUR_ARTWORK_VERSION}")`)
    for (const code of PIECE_CODES) {
      expect(variables[`--piece-${code}`]).toBe(`url("/pieces/castle/${code}.svg?v=${OUR_ARTWORK_VERSION}")`)
    }
  })
})

describe('themes', () => {
  it('computes WCAG contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21)
    expect(contrast('#777', '#777')).toBe(1)
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  })

  it('nudges a colour only as far as needed', () => {
    expect(ensureContrast('#ffffff', ['#000000'], 7)).toBe('#ffffff')
    const nudged = ensureContrast('#646669', ['#323437'], 4.5)
    expect(contrast(nudged, '#323437')).toBeGreaterThanOrEqual(4.5)
    expect(nudged).not.toBe('#ffffff')
  })

  it('tells dark themes from light ones', () => {
    expect(isDarkTheme({ bg: '#323437' })).toBe(true)
    expect(isDarkTheme({ bg: '#eeebe2' })).toBe(false)
  })

  it('turns theme colours into the app’s design tokens', () => {
    const variables = themeVariables({
      bg: '#323437',
      main: '#e2b714',
      sub: '#646669',
      subAlt: '#2c2e31',
      text: '#d1d0c5',
      error: '#ca4754',
    })
    expect(variables).toMatchObject({
      '--color-bg': '#323437',
      '--color-accent': '#e2b714',
      '--surface-solid': '#2c2e31',
      'color-scheme': 'dark',
    })
  })

  it('keeps every theme readable', () => {
    const failures: string[] = []
    for (const { id, colors } of [...BUILT_IN_THEMES, ...COLOR_THEMES]) {
      const theme = resolveTheme(colors)
      const grounds = [theme.bg, theme.surface, theme.surfaceRaised]
      const check = (name: string, ratio: number, min: number) => {
        if (ratio < min) failures.push(`${id} ${name} ${ratio.toFixed(2)}`)
      }
      check('text', minContrast(theme.text, grounds), MIN_CONTRAST.text)
      check('muted', minContrast(theme.muted, [theme.bg, theme.surface]), MIN_CONTRAST.muted)
      check('accent', minContrast(theme.accent, grounds), MIN_CONTRAST.accent)
      check('on-accent', contrast(theme.onAccent, theme.accent), MIN_CONTRAST.onAccent)
      check('danger', minContrast(theme.danger, grounds), MIN_CONTRAST.status)
      check('on-danger', contrast(theme.onDanger, theme.danger), MIN_CONTRAST.onAccent)
      check('success', minContrast(theme.success, [theme.bg, theme.surface]), MIN_CONTRAST.status)
    }
    expect(failures).toEqual([])
  })

  it('keeps body text readable on glass panels, tinted as strongly as that allows', () => {
    const failures: string[] = []
    for (const { id, colors } of [...BUILT_IN_THEMES, ...COLOR_THEMES]) {
      const theme = resolveTheme(colors)
      const tint = glassTint(theme)
      const panels = glassBackdrops(theme).map((backdrop) => glassPanel(theme, tint, backdrop))
      const ratio = minContrast(theme.text, panels)
      if (ratio < GLASS_MIN_TEXT_CONTRAST) failures.push(`${id} ${ratio.toFixed(2)}`)
    }
    expect(failures).toEqual([])
  })

  it('tints the built-in themes’ glass as tokens.css says', () => {
    for (const { colors } of BUILT_IN_THEMES) expect(glassTint(resolveTheme(colors))).toBe(0.1)
  })

  it('leaves the built-in themes (mirrored in tokens.css) unchanged', () => {
    for (const { colors } of BUILT_IN_THEMES) {
      const theme = resolveTheme(colors)
      expect([theme.text, theme.muted, theme.accent, theme.danger]).toEqual([
        colors.text,
        colors.sub,
        colors.main,
        colors.error,
      ])
    }
  })

  it('knows every bundled theme', () => {
    expect(COLOR_THEMES.length).toBeGreaterThan(150)
    for (const theme of [...BUILT_IN_THEMES, ...COLOR_THEMES]) expect(isKnownAppTheme(theme.id)).toBe(true)
    expect(isKnownAppTheme('system')).toBe(true)
  })
})

describe('catalogues', () => {
  it('has unique ids', () => {
    for (const items of [BOARD_THEMES, PIECE_SETS, [...BUILT_IN_THEMES, ...COLOR_THEMES]]) {
      expect(new Set(items.map((item) => item.id)).size).toBe(items.length)
    }
  })

  it('orders animation speeds by duration', () => {
    expect([animationMs('off'), animationMs('fast'), animationMs('normal'), animationMs('slow')]).toEqual([
      0, 120, 200, 320,
    ])
  })
})

// Runs once the artwork has been fetched (`npm run data:lichess`).
describe.skipIf(!existsSync('public/boards'))('artwork on disk', () => {
  it('has every board and piece image the catalogue names', () => {
    const missing: string[] = []
    for (const theme of BOARD_THEMES) {
      if (!existsSync(`public/boards/${theme.file}`)) missing.push(theme.file)
      if (theme.thumbnail && !existsSync(`public/boards/thumbnails/${theme.thumbnail}`))
        missing.push(theme.thumbnail)
    }
    for (const set of PIECE_SETS) {
      for (const code of ['wK', 'bP']) {
        const file = `public/pieces/${set.id}/${code}.${set.format}`
        if (!existsSync(file)) missing.push(file)
      }
    }
    expect(missing).toEqual([])
  })

  it('has a new version for our own pieces and boards whenever their files change', () => {
    const files = [
      ...PIECE_SETS.filter((set) => set.author === OUR_ARTWORK).flatMap((set) =>
        PIECE_CODES.map((code) => `public/pieces/${set.id}/${code}.${set.format}`),
      ),
      ...BOARD_THEMES.filter((theme) => theme.author === OUR_ARTWORK).map(
        (theme) => `public/boards/${theme.file}`,
      ),
    ]
    expect(files.length).toBeGreaterThan(PIECE_CODES.length)
    const hash = createHash('sha256')
    for (const file of files) hash.update(readFileSync(file))
    expect(OUR_ARTWORK_VERSION).toBe(hash.digest('hex').slice(0, 12))
  })
})

describe('offeredPieceSets', () => {
  it('leaves sets licensed for personal use only out of a shared build', () => {
    const shared = offeredPieceSets(true)
    expect(shared.some((set) => set.redistribution === 'restricted')).toBe(false)
    // The app may charge money, so no set it ships may forbid commercial use.
    expect(shared.filter((set) => /\bNC\b|non-?commercial|personal/i.test(set.licence))).toEqual([])
    expect(shared.map((set) => set.id)).toContain(DEFAULT_PREFERENCES.pieceSet)
    expect(offeredPieceSets(false)).toHaveLength(PIECE_SETS.length)
  })
})

describe('defaults for a new visitor', () => {
  it('start with the logo’s green over Mist, and our own Castle board and pieces', () => {
    expect(DEFAULT_PREFERENCES.appTheme).toBe('castle_vision_green')
    expect(DEFAULT_PREFERENCES.boardTheme).toBe('castle-wood')
    expect(DEFAULT_PREFERENCES.pieceSet).toBe('castle')
    expect(BOARD_THEMES.some((theme) => theme.id === 'castle-wood')).toBe(true)
    expect(PIECE_SETS.find((set) => set.id === 'castle')?.redistribution).toBe('free')
    expect(DEFAULT_PREFERENCES).toMatchObject({ backgroundKind: 'gradient', backgroundGradient: 'mist' })
    expect(DEFAULT_PREFERENCES.glass).toBe(false)
  })

  it('keep text on the page pane readable over the lightest part of Mist', () => {
    const colors = appThemeById(DEFAULT_PREFERENCES.appTheme)?.colors
    if (!colors) throw new Error('The default theme is missing')
    const { bg, text, muted } = resolveTheme(colors)
    // Mist's lightest corner (BACKGROUND_GRADIENTS), then the dim and the pane laid over it.
    const dimmed = mix(mix(bg, muted, 0.35), bg, DEFAULT_PREFERENCES.backgroundDim)
    const pane = mix(dimmed, bg, DEFAULT_PREFERENCES.panelOpacity)
    expect(contrast(text, pane)).toBeGreaterThanOrEqual(MIN_CONTRAST.text)
    expect(contrast(muted, pane)).toBeGreaterThanOrEqual(MIN_CONTRAST.muted)
  })

  it('leave a player’s saved look alone', () => {
    const saved = { appTheme: 'dev', backgroundKind: 'default', glass: true }
    expect(preferencesSchema.parse(saved)).toMatchObject(saved)
    expect(existsSync(`public${defaultBackgroundUrl()}`)).toBe(true)
  })
})
