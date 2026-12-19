/** Woodpecker lives under Puzzles; old `/woodpecker` links redirect here. */
export const WOODPECKER_PATH = '/puzzles/woodpecker'

export const NEW_SET_PATH = `${WOODPECKER_PATH}/new`

export const setPath = (setId: string): string => `${WOODPECKER_PATH}/${setId}`

export interface NewSetPrefill {
  name?: string
  themes: readonly string[]
  range: readonly [min: number, max: number]
}

/** The new-set form, filled in: a course part starts a set of its motifs this way. */
export function newSetPath({ name, themes, range }: NewSetPrefill): string {
  const query = new URLSearchParams()
  if (name) query.set('name', name)
  for (const theme of themes) query.append('theme', theme)
  query.set('min', String(range[0]))
  query.set('max', String(range[1]))
  return `${NEW_SET_PATH}?${query.toString()}`
}

/** Reads what {@link newSetPath} wrote; null when the address carries no usable range. */
export function readNewSetPrefill(params: URLSearchParams): NewSetPrefill | null {
  const min = Number(params.get('min'))
  const max = Number(params.get('max'))
  if (
    !params.has('min') ||
    !params.has('max') ||
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min >= max
  )
    return null
  return {
    ...(params.has('name') ? { name: params.get('name') ?? '' } : {}),
    themes: params.getAll('theme'),
    range: [min, max],
  }
}
