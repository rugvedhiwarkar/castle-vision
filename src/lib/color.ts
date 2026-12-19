/**
 * Colour helpers for theming: parsing, mixing and WCAG 2 contrast. Colours are
 * #rgb / #rrggbb (alpha is ignored) and results are #rrggbb.
 */

export type Rgb = readonly [r: number, g: number, b: number]

export function parseHex(hex: string): Rgb {
  const digits = hex.replace('#', '')
  const full =
    digits.length <= 4
      ? digits
          .slice(0, 3)
          .split('')
          .map((d) => d + d)
          .join('')
      : digits.slice(0, 6)
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new SyntaxError(`Not a hex colour: "${hex}"`)
  return [0, 2, 4].map((offset) => Number.parseInt(full.slice(offset, offset + 2), 16)) as unknown as Rgb
}

export const toHex = (rgb: Rgb): string =>
  `#${rgb
    .map((channel) =>
      Math.round(Math.min(255, Math.max(0, channel)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`

/** `amount` of `to` mixed into `from` (0 = `from`, 1 = `to`), in sRGB like CSS `color-mix`. */
export function mix(from: string, to: string, amount: number): string {
  const a = parseHex(from)
  const b = parseHex(to)
  return toHex(a.map((channel, i) => channel + ((b[i] ?? 0) - channel) * amount) as unknown as Rgb)
}

/** Relative luminance (WCAG 2) of channels 0–255. */
export function rgbLuminance(rgb: Rgb): number {
  const linear = rgb.map((channel) => {
    const value = channel / 255
    return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0)
}

/** Relative luminance (WCAG 2). */
export const luminance = (hex: string): number => rgbLuminance(parseHex(hex))

/** Hue in degrees (0–360), with saturation and lightness 0–1. */
export function rgbToHsl(rgb: Rgb): readonly [hue: number, saturation: number, lightness: number] {
  const [r, g, b] = rgb.map((channel) => channel / 255) as unknown as Rgb
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const chroma = max - min
  const lightness = (max + min) / 2
  if (chroma === 0) return [0, 0, lightness]
  const sector =
    max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4
  return [sector * 60, chroma / (1 - Math.abs(2 * lightness - 1)), lightness]
}

export function hslToHex(hue: number, saturation: number, lightness: number): string {
  const amplitude = saturation * Math.min(lightness, 1 - lightness)
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12
    return (lightness - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255
  }
  return toHex([channel(0), channel(8), channel(4)])
}

/** WCAG contrast ratio, 1–21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].toSorted((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

/** The lowest contrast `color` has against any of `backgrounds`. */
export const minContrast = (color: string, backgrounds: readonly string[]): number =>
  Math.min(...backgrounds.map((background) => contrast(color, background)))

/**
 * `color` if it reaches `ratio` against every background; otherwise the same colour
 * moved towards black or white (whichever the backgrounds contrast with) just far
 * enough to reach it, keeping its hue as far as possible.
 */
export function ensureContrast(color: string, backgrounds: readonly string[], ratio: number): string {
  if (minContrast(color, backgrounds) >= ratio) return color
  const target =
    minContrast('#ffffff', backgrounds) >= minContrast('#000000', backgrounds) ? '#ffffff' : '#000000'
  for (let step = 1; step <= 20; step++) {
    const candidate = mix(color, target, step / 20)
    if (minContrast(candidate, backgrounds) >= ratio) return candidate
  }
  return target
}

/** Whichever of `candidates` contrasts most with `background`. */
export const mostContrasting = (background: string, candidates: readonly string[]): string =>
  candidates.reduce((best, candidate) =>
    contrast(candidate, background) > contrast(best, background) ? candidate : best,
  )
