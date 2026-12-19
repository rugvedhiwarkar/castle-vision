/**
 * Glicko-2 (Glickman, "Example of the Glicko-2 system", 2013), the rating system
 * Lichess uses for puzzles. Each solve or miss is a game against the puzzle.
 */

export interface Glicko {
  rating: number
  deviation: number
  volatility: number
}

export interface GameResult {
  opponent: Pick<Glicko, 'rating' | 'deviation'>
  /** 1 win (solved), 0 loss (missed). */
  score: number
}

/** Lichess's starting values for a new puzzle player. */
export const DEFAULT_GLICKO: Glicko = { rating: 1500, deviation: 500, volatility: 0.09 }

/**
 * Where a player who told us their level starts: at that level, and surer of it than a
 * stranger, so the first puzzles stay near it while the rating still settles quickly.
 */
export const startingGlicko = (rating: number): Glicko => ({
  rating: Math.min(MAX_RATING, Math.max(MIN_RATING, rating)),
  deviation: KNOWN_LEVEL_DEVIATION,
  volatility: DEFAULT_GLICKO.volatility,
})

const KNOWN_LEVEL_DEVIATION = 250

/** Rating deviation assumed for pool puzzles (the pool only keeps puzzles with RD ≤ 90). */
export const PUZZLE_DEVIATION = 75

/** Constrains volatility change; Lichess uses 0.75. */
const TAU = 0.75
const SCALE = 173.7178
const CONVERGENCE = 0.000_001
const MIN_DEVIATION = 45
const MAX_DEVIATION = 500
const MIN_RATING = 400
const MAX_RATING = 4000

const g = (phi: number): number => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI))
const expected = (mu: number, muJ: number, phiJ: number): number => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)))

/** New volatility by the Illinois algorithm (step 5). */
function newVolatility(sigma: number, phi: number, v: number, delta: number, tau: number): number {
  const a = Math.log(sigma * sigma)
  const f = (x: number) => {
    const ex = Math.exp(x)
    const d = phi * phi + v + ex
    return (ex * (delta * delta - d)) / (2 * d * d) - (x - a) / (tau * tau)
  }
  let lower = a
  let upper: number
  if (delta * delta > phi * phi + v) {
    upper = Math.log(delta * delta - phi * phi - v)
  } else {
    let k = 1
    while (f(a - k * tau) < 0) k++
    upper = a - k * tau
  }
  let fLower = f(lower)
  let fUpper = f(upper)
  while (Math.abs(upper - lower) > CONVERGENCE) {
    const candidate = lower + ((lower - upper) * fLower) / (fUpper - fLower)
    const fCandidate = f(candidate)
    if (fCandidate * fUpper <= 0) {
      lower = upper
      fLower = fUpper
    } else {
      fLower /= 2
    }
    upper = candidate
    fUpper = fCandidate
  }
  return Math.exp(lower / 2)
}

/** Updates a rating after one rating period of `results` (unclamped, for verification). */
export function glicko2(player: Glicko, results: readonly GameResult[], tau = TAU): Glicko {
  const mu = (player.rating - 1500) / SCALE
  const phi = player.deviation / SCALE
  if (results.length === 0) {
    const grown = Math.sqrt(phi * phi + player.volatility * player.volatility)
    return { ...player, deviation: grown * SCALE }
  }

  const games = results.map(({ opponent, score }) => {
    const muJ = (opponent.rating - 1500) / SCALE
    const phiJ = opponent.deviation / SCALE
    return { gJ: g(phiJ), e: expected(mu, muJ, phiJ), score }
  })
  const v = 1 / games.reduce((sum, { gJ, e }) => sum + gJ * gJ * e * (1 - e), 0)
  const improvement = games.reduce((sum, { gJ, e, score }) => sum + gJ * (score - e), 0)
  const delta = v * improvement

  const sigma = newVolatility(player.volatility, phi, v, delta, tau)
  const phiStar = Math.sqrt(phi * phi + sigma * sigma)
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v)
  const muNew = mu + phiNew * phiNew * improvement

  return { rating: muNew * SCALE + 1500, deviation: phiNew * SCALE, volatility: sigma }
}

/** One puzzle attempt, with Lichess-style bounds on rating and deviation. */
export function ratePuzzleAttempt(player: Glicko, puzzleRating: number, solved: boolean): Glicko {
  const next = glicko2(player, [
    { opponent: { rating: puzzleRating, deviation: PUZZLE_DEVIATION }, score: solved ? 1 : 0 },
  ])
  return {
    rating: Math.min(MAX_RATING, Math.max(MIN_RATING, next.rating)),
    deviation: Math.min(MAX_DEVIATION, Math.max(MIN_DEVIATION, next.deviation)),
    volatility: next.volatility,
  }
}

/** Lichess shows a "?" after ratings it is not yet confident in. */
export const isProvisional = (glicko: Glicko): boolean => glicko.deviation > 110
