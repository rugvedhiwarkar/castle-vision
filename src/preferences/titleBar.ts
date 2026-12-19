import { toHex } from '@/lib/color'
import { pictureRect } from './backgroundFit'
import type { BackgroundFit } from './model'

/**
 * The installed app's title bar takes its colour from `<meta name="theme-color">`. It is
 * set to what the top bar shows just below it, the picture's top edge seen through the
 * dimming and the frosted bar, so the title bar reads as part of the page.
 */

/** Height of the band read: the top bar's (AppLayout.module.css, `--top-bar-height`). */
const BAND_HEIGHT = 56
/** The band is drawn this many times smaller: an average needs no detail. */
const DOWNSCALE = 8
/** Glass panels saturate what lies behind them (tokens.css, `--glass-saturate`). */
const GLASS_SATURATE = 'saturate(170%)'

export interface TitleBarScene {
  /** URL of the background picture, or null for none, a gradient or while it loads. */
  pictureUrl: string | null
  fit: BackgroundFit
  dim: number
  glass: boolean
}

/** Mean colour of RGBA pixels, ignoring transparent ones; null when none is visible. */
export function averageColor(rgba: ArrayLike<number>): string | null {
  const sum = [0, 0, 0]
  let count = 0
  for (let offset = 0; offset + 3 < rgba.length; offset += 4) {
    if ((rgba[offset + 3] ?? 0) < 128) continue
    for (let channel = 0; channel < 3; channel += 1)
      sum[channel] = (sum[channel] ?? 0) + (rgba[offset + channel] ?? 0)
    count += 1
  }
  if (count === 0) return null
  return toHex([(sum[0] ?? 0) / count, (sum[1] ?? 0) / count, (sum[2] ?? 0) / count])
}

/** A theme colour as the browser resolves it, so canvas can paint `color-mix()` tokens. */
function resolvedColor(variable: string): string {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  probe.style.color = `var(${variable})`
  document.body.append(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
}

/**
 * The current picture, loaded once for reading: same-origin pictures always, others if
 * their site allows. Only one is kept, as an uploaded picture's URL dies when replaced.
 */
let readable: { url: string; image: Promise<HTMLImageElement | null> } | null = null

function loadReadable(url: string): Promise<HTMLImageElement | null> {
  if (readable?.url !== url) {
    const image = new Promise<HTMLImageElement | null>((resolve) => {
      const element = new Image()
      element.crossOrigin = 'anonymous'
      element.addEventListener('load', () => resolve(element.naturalWidth > 0 ? element : null), {
        once: true,
      })
      element.addEventListener('error', () => resolve(null), { once: true })
      element.src = url
    })
    readable = { url, image }
  }
  return readable.image
}

/**
 * Paints the band behind the top bar as the page layers it (global.css, AppLayout) and
 * averages it. Null where canvas is unavailable, or the picture's site forbids reading it.
 */
function paintBand(scene: TitleBarScene, picture: HTMLImageElement | null): string | null {
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  if (viewport.width === 0 || viewport.height === 0) return null
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width / DOWNSCALE)
  canvas.height = Math.ceil(BAND_HEIGHT / DOWNSCALE)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.scale(1 / DOWNSCALE, 1 / DOWNSCALE)

  const bg = resolvedColor('--color-bg')
  context.fillStyle = bg
  context.fillRect(0, 0, viewport.width, BAND_HEIGHT)
  if (picture) {
    const { x, y, width, height } = pictureRect(
      { width: picture.naturalWidth, height: picture.naturalHeight },
      viewport,
      scene.fit,
      window.devicePixelRatio || 1,
    )
    context.drawImage(picture, x, y, width, height)
    context.globalAlpha = scene.dim
    context.fillRect(0, 0, viewport.width, BAND_HEIGHT)
    context.globalAlpha = 1
  }
  if (scene.glass) {
    context.save()
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.filter = GLASS_SATURATE
    context.drawImage(canvas, 0, 0)
    context.restore()
  }
  context.fillStyle = resolvedColor('--color-surface')
  context.fillRect(0, 0, viewport.width, BAND_HEIGHT)

  try {
    return averageColor(context.getImageData(0, 0, canvas.width, canvas.height).data)
  } catch {
    // A picture from a site that does not allow reading it taints the canvas.
    return null
  }
}

function setThemeColor(color: string) {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.append(meta)
  }
  if (meta.content !== color) meta.content = color
}

/** Guards against an older picture finishing its load after a newer scene. */
let request = 0

/**
 * Colours the title bar for `scene`. Call it again after anything that changes the top of
 * the page: the theme, the background or its settings, or the window's size.
 */
export function syncTitleBar(scene: TitleBarScene): void {
  const current = ++request
  const paint = (picture: HTMLImageElement | null) => {
    if (current !== request) return
    const color = paintBand(scene, picture) ?? (picture ? paintBand(scene, null) : null)
    if (color) setThemeColor(color)
  }
  if (!scene.pictureUrl) {
    paint(null)
    return
  }
  void loadReadable(scene.pictureUrl).then(paint)
}
