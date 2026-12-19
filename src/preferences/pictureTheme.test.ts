import { describe, expect, it } from 'vitest'
import { contrast, hslToHex, minContrast, parseHex, rgbToHsl, type Rgb } from '@/lib/color'
import { pictureSource, pictureThemeColors } from './pictureTheme'
import {
  GLASS_MIN_TEXT_CONTRAST,
  MIN_CONTRAST,
  PICTURE_THEME_ID,
  glassBackdrops,
  glassPanel,
  glassTint,
  isKnownAppTheme,
  resolveTheme,
} from './themes'

/** RGBA pixels: each colour repeated `count` times. */
const picture = (...parts: readonly (readonly [Rgb, number])[]): number[] =>
  parts.flatMap(([rgb, count]) => Array.from({ length: count }, () => [...rgb, 255]).flat())

const hueOf = (hex: string) => rgbToHsl(parseHex(hex))[0]
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b))

const colorsOf = (pixels: readonly number[]) => {
  const colors = pictureThemeColors(pixels)
  if (!colors) throw new Error('No colours')
  return colors
}

describe('colour conversion', () => {
  it('goes from RGB to HSL and back', () => {
    expect(rgbToHsl([255, 0, 0])).toEqual([0, 1, 0.5])
    expect(rgbToHsl([128, 128, 128])[1]).toBe(0)
    expect(hslToHex(120, 1, 0.5)).toBe('#00ff00')
    expect(hslToHex(240, 1, 0.5)).toBe('#0000ff')
  })
})

describe('pictureThemeColors', () => {
  it('makes a dark theme from a dark picture and a light one from a bright picture', () => {
    expect(resolveTheme(colorsOf(picture([[10, 20, 50], 100]))).dark).toBe(true)
    expect(resolveTheme(colorsOf(picture([[240, 235, 220], 100]))).dark).toBe(false)
  })

  it('tints the page with the main hue and takes the accent from the most vivid one', () => {
    const colors = colorsOf(picture([[20, 35, 70], 900], [[250, 120, 20], 40]))
    expect(hueGap(hueOf(colors.bg), 222)).toBeLessThan(20)
    expect(hueGap(hueOf(colors.main), 26)).toBeLessThan(20)
  })

  it('keeps black and white pictures neutral', () => {
    const colors = colorsOf(picture([[20, 20, 20], 50], [[200, 200, 200], 50]))
    expect(rgbToHsl(parseHex(colors.bg))[1]).toBe(0)
    expect(rgbToHsl(parseHex(colors.main))[1]).toBeLessThan(0.2)
  })

  it('ignores transparent pixels and gives nothing for an invisible picture', () => {
    expect(pictureThemeColors([255, 0, 0, 0])).toBeNull()
    expect(pictureThemeColors([])).toBeNull()
  })

  it('stays readable for pictures of every hue and brightness', () => {
    const failures: string[] = []
    for (let hue = 0; hue < 360; hue += 15) {
      for (const saturation of [0, 0.3, 1]) {
        for (const lightness of [0.05, 0.3, 0.5, 0.7, 0.95]) {
          const main = parseHex(hslToHex(hue, saturation, lightness))
          const theme = resolveTheme(colorsOf(picture([main, 90], [[hue % 256, 200, 40], 10])))
          const grounds = [theme.bg, theme.surface, theme.surfaceRaised]
          const panels = glassBackdrops(theme).map((backdrop) =>
            glassPanel(theme, glassTint(theme), backdrop),
          )
          const check = (name: string, ratio: number, min: number) => {
            if (ratio < min) failures.push(`${hue}/${saturation}/${lightness} ${name} ${ratio.toFixed(2)}`)
          }
          check('text', minContrast(theme.text, grounds), MIN_CONTRAST.text)
          check('muted', minContrast(theme.muted, [theme.bg, theme.surface]), MIN_CONTRAST.muted)
          check('accent', minContrast(theme.accent, grounds), MIN_CONTRAST.accent)
          check('on-accent', contrast(theme.onAccent, theme.accent), MIN_CONTRAST.onAccent)
          check('glass', minContrast(theme.text, panels), GLASS_MIN_TEXT_CONTRAST)
        }
      }
    }
    expect(failures).toEqual([])
  })
})

const of = (backgroundKind: Parameters<typeof pictureSource>[0]['backgroundKind'], backgroundUrl = '') =>
  pictureSource({ backgroundKind, backgroundUrl })

describe('pictureSource', () => {
  it('names pictures and nothing else', () => {
    expect(of('default')).toBe('default')
    expect(of('upload')).toBe('upload')
    expect(of('url', ' https://example.com/a.jpg ')).toBe('url:https://example.com/a.jpg')
    expect(of('url', '  ')).toBeNull()
    expect(of('gradient')).toBeNull()
    expect(of('none')).toBeNull()
  })

  it('belongs to a theme the preferences accept', () => {
    expect(isKnownAppTheme(PICTURE_THEME_ID)).toBe(true)
  })
})
