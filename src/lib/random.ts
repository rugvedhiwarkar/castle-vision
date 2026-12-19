/** A source of uniformly distributed numbers in [0, 1). Injected so logic stays deterministic under test. */
export type Rng = () => number

export const defaultRng: Rng = Math.random

/** Returns a uniformly random element of a non-empty list. */
export function pick<T>(items: readonly T[], rng: Rng): T {
  const item = items[Math.floor(rng() * items.length)]
  if (item === undefined) throw new RangeError('pick() requires a non-empty list')
  return item
}

/**
 * Deterministic PRNG (mulberry32). Used by tests and anywhere a reproducible
 * sequence is needed, e.g. seeded puzzle sets.
 */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A uniformly shuffled copy (Fisher–Yates). */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const a = result[i] as T
    result[i] = result[j] as T
    result[j] = a
  }
  return result
}
