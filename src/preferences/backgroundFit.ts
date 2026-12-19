export interface Size {
  width: number
  height: number
}

/**
 * The CSS size at which a background picture shows whole and sharp: one image pixel per
 * device pixel, shrunk to fit the viewport if it is larger, never enlarged. Enlarging is
 * what makes a picture look zoomed and soft, so a small picture stays small instead.
 */
export function fittedBackgroundSize(image: Size, viewport: Size, devicePixelRatio: number): Size {
  const native = { width: image.width / devicePixelRatio, height: image.height / devicePixelRatio }
  const scale = Math.min(1, viewport.width / native.width, viewport.height / native.height)
  return { width: native.width * scale, height: native.height * scale }
}

export interface Rect extends Size {
  x: number
  y: number
}

/**
 * Where a background picture lies in the viewport: centred, and either covering it
 * (`fill`, CSS `cover`) or at its fitted size (`fit`), as global.css draws it.
 */
export function pictureRect(
  image: Size,
  viewport: Size,
  fit: 'fit' | 'fill',
  devicePixelRatio: number,
): Rect {
  const cover = Math.max(viewport.width / image.width, viewport.height / image.height)
  const size =
    fit === 'fit'
      ? fittedBackgroundSize(image, viewport, devicePixelRatio)
      : { width: image.width * cover, height: image.height * cover }
  return { x: (viewport.width - size.width) / 2, y: (viewport.height - size.height) / 2, ...size }
}
