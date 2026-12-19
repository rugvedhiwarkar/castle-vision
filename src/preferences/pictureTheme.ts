import { hslToHex, rgbLuminance, rgbToHsl } from '@/lib/color'
import type { BackgroundKind } from './model'
import type { ThemeColors } from './themes'

/** Side of the small copy a picture is read at: plenty for its colours, and quick. */
const SAMPLE_SIZE = 64
const HUE_BINS = 24
/** Mean luminance above which a picture gets a light theme; ordinary photos stay dark. */
const LIGHT_PICTURE = 0.42
/** Below this typical colourfulness a picture counts as black and white: the accent stays neutral. */
const MIN_VIVID_CHROMA = 0.08

/** The hue with the most weight, averaged with its neighbours so a peak split over two bins counts whole. */
function peakHue(bins: readonly number[]): number {
  const at = (index: number) => bins[(index + HUE_BINS) % HUE_BINS] ?? 0
  let peak = 0
  let best = -1
  for (let index = 0; index < HUE_BINS; index += 1) {
    const weight = at(index) + (at(index - 1) + at(index + 1)) / 2
    if (weight > best) [peak, best] = [index, weight]
  }
  let x = 0
  let y = 0
  for (let index = peak - 1; index <= peak + 1; index += 1) {
    const angle = ((index + 0.5) / HUE_BINS) * 2 * Math.PI
    x += Math.cos(angle) * at(index)
    y += Math.sin(angle) * at(index)
  }
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/**
 * A colour theme drawn from a picture's RGBA pixels: its overall brightness picks dark or
 * light, the hue covering most of it tints the page and panels, and its most vivid hue
 * becomes the accent. Lightness stays fixed, as in a designed theme, and resolveTheme makes
 * the result readable like any other. Null when no pixel is visible.
 */
export function pictureThemeColors(rgba: ArrayLike<number>): ThemeColors | null {
  const areaBins = Array<number>(HUE_BINS).fill(0)
  const vividBins = Array<number>(HUE_BINS).fill(0)
  let count = 0
  let totalLuminance = 0
  let totalChroma = 0
  let totalVivid = 0

  for (let offset = 0; offset + 3 < rgba.length; offset += 4) {
    if ((rgba[offset + 3] ?? 0) < 128) continue
    const rgb = [rgba[offset] ?? 0, rgba[offset + 1] ?? 0, rgba[offset + 2] ?? 0] as const
    const chroma = (Math.max(...rgb) - Math.min(...rgb)) / 255
    const bin = Math.floor(rgbToHsl(rgb)[0] / (360 / HUE_BINS)) % HUE_BINS
    areaBins[bin] = (areaBins[bin] ?? 0) + chroma
    // Cubed, so a small vivid subject outweighs a large dull area.
    vividBins[bin] = (vividBins[bin] ?? 0) + chroma ** 3
    count += 1
    totalLuminance += rgbLuminance(rgb)
    totalChroma += chroma
    totalVivid += chroma * chroma
  }
  if (count === 0) return null

  const dark = totalLuminance / count <= LIGHT_PICTURE
  const baseHue = peakHue(areaBins)
  const tint = Math.min(0.28, (totalChroma / count) * 2.5)
  const vivid = totalChroma > 0 && totalVivid / totalChroma >= MIN_VIVID_CHROMA

  return {
    bg: hslToHex(baseHue, tint, dark ? 0.13 : 0.92),
    subAlt: hslToHex(baseHue, tint, dark ? 0.1 : 0.96),
    main: hslToHex(vivid ? peakHue(vividBins) : baseHue, vivid ? 0.72 : 0.12, dark ? 0.62 : 0.4),
    sub: hslToHex(baseHue, Math.min(tint, 0.2), dark ? 0.66 : 0.38),
    text: hslToHex(baseHue, Math.min(tint, 0.12), dark ? 0.88 : 0.16),
    error: dark ? '#f2555a' : '#c13f4c',
  }
}

/** Identifies the chosen picture; null for backgrounds that are not one. */
export function pictureSource(background: {
  backgroundKind: BackgroundKind
  backgroundUrl: string
}): string | null {
  switch (background.backgroundKind) {
    case 'default':
    case 'upload':
      return background.backgroundKind
    case 'url': {
      const url = background.backgroundUrl.trim()
      return url ? `url:${url}` : null
    }
    case 'none':
    case 'gradient':
      return null
  }
}

/**
 * A picture's pixels at sample size, or null if they cannot be read: the picture failed to
 * load, or it is on another site that does not let pages read it.
 */
export function readPicturePixels(url: string): Promise<Uint8ClampedArray | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.addEventListener('error', () => resolve(null), { once: true })
    image.addEventListener(
      'load',
      () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = SAMPLE_SIZE
          canvas.height = SAMPLE_SIZE
          const context = canvas.getContext('2d', { willReadFrequently: true })
          context?.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
          resolve(context?.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data ?? null)
        } catch {
          resolve(null)
        }
      },
      { once: true },
    )
    image.src = url
  })
}
