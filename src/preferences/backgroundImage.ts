import type { Size } from './backgroundFit'

/**
 * Pixels a stored background needs along each side: enough to cover the largest screen
 * the picture is likely to meet (this one, in either orientation, and at least 4K) one
 * image pixel per device pixel. More than that can never reach the screen.
 */
export function backgroundTargetEdge(screen: Size, devicePixelRatio: number): number {
  const longest = Math.max(screen.width, screen.height) * devicePixelRatio
  return Math.max(3840, Math.ceil(longest))
}

/**
 * The scale (≤ 1) at which a picture still covers a `target`-pixel square: enough for
 * `fill` (which covers the screen) and therefore for `fit` too. 1 means keep it as it is.
 */
export function backgroundScale(image: Size, target: number): number {
  return Math.min(1, Math.max(target / image.width, target / image.height))
}

/** Reads a picture's pixel size without decoding its pixels. */
function measure(file: Blob): Promise<Size> {
  const url = URL.createObjectURL(file)
  const image = new Image()
  return new Promise<Size>((resolve, reject) => {
    image.addEventListener(
      'load',
      () => resolve({ width: image.naturalWidth, height: image.naturalHeight }),
      {
        once: true,
      },
    )
    image.addEventListener('error', () => reject(new Error('The picture could not be read.')), { once: true })
    image.src = url
  }).finally(() => URL.revokeObjectURL(url))
}

export interface PreparedBackground {
  blob: Blob
  original: Size
  stored: Size
}

/**
 * Readies an uploaded picture for storage. One that already fits the target is kept
 * byte for byte. A larger one is scaled down once, with the browser's high-quality
 * filter, and saved as lossless PNG: nothing visible is lost, while every page load
 * decodes a screen-sized picture instead of hundreds of megapixels.
 */
export async function prepareBackgroundImage(file: Blob, target: number): Promise<PreparedBackground> {
  const original = await measure(file)
  const scale = backgroundScale(original, target)
  if (scale === 1) return { blob: file, original, stored: original }

  const stored = {
    width: Math.max(1, Math.round(original.width * scale)),
    height: Math.max(1, Math.round(original.height * scale)),
  }
  const bitmap = await createImageBitmap(file, {
    resizeWidth: stored.width,
    resizeHeight: stored.height,
    resizeQuality: 'high',
  })
  try {
    const canvas = document.createElement('canvas')
    canvas.width = stored.width
    canvas.height = stored.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No 2D canvas available.')
    context.drawImage(bitmap, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('The picture could not be encoded.')
    return { blob, original, stored }
  } finally {
    bitmap.close()
  }
}
