/**
 * Finding real games for the course Opening Principles: Foundation
 * (docs/plans/opening-principles-course.md, "Positions for exercises and tests"): which known
 * traps players at 800–1300 fall into, and how material swings after a move that breaks an
 * opening rule. Pure functions over SAN moves and FENs; the script supplies the games.
 */

export type Side = 'white' | 'black'

/** One way a trap can happen: moves that follow one another, from a given side's move. */
export interface TrapVariant {
  /** The side that falls into the trap. */
  victim: Side
  /** Whose move `pattern` starts with. */
  starter: Side
  /** Moves (SAN, any side) that must have been played before the pattern: the trap's setting. */
  setup?: readonly string[]
  /** Consecutive moves (SAN without + or #) that make the trap happen. */
  pattern: readonly string[]
  /** The pattern's last move must give mate. */
  mate?: boolean
  /** One of these must follow within {@link FOLLOW_UP_PLIES} plies of the pattern (the trap closing). */
  followedBy?: readonly string[]
}

export interface Trap {
  id: string
  name: string
  /** The pattern must start within this many plies of the start. */
  within: number
  variants: readonly TrapVariant[]
}

/** Plies after a pattern in which its `followedBy` moves are looked for. */
export const FOLLOW_UP_PLIES = 10

/**
 * The traps the course may teach, each defined by its moves (standard opening theory). The count
 * from real games decides which 6–8 chapter 10 teaches; Scholar's and Fool's mates have their own
 * chapters but are counted too.
 */
export const TRAPS: readonly Trap[] = [
  {
    id: 'scholars-mate',
    name: 'Scholar’s mate (and other queen mates on f7)',
    within: 24,
    variants: [
      { victim: 'black', starter: 'white', setup: ['Bc4'], pattern: ['Qxf7'], mate: true },
      { victim: 'white', starter: 'black', setup: ['Bc5'], pattern: ['Qxf2'], mate: true },
    ],
  },
  {
    id: 'fools-mate',
    name: 'Fool’s mate (queen mate on the e1–h4 diagonal)',
    within: 12,
    variants: [
      { victim: 'white', starter: 'black', setup: ['g4'], pattern: ['Qh4'], mate: true },
      { victim: 'black', starter: 'white', setup: ['g5'], pattern: ['Qh5'], mate: true },
    ],
  },
  {
    id: 'legals-mate',
    name: 'Légal’s mate',
    within: 30,
    variants: [{ victim: 'black', starter: 'black', pattern: ['Bxd1', 'Bxf7', 'Ke7', 'Nd5'], mate: true }],
  },
  {
    id: 'blackburne-shilling',
    name: 'Blackburne Shilling trap',
    within: 16,
    variants: [{ victim: 'white', starter: 'white', setup: ['Bc4', 'Nd4'], pattern: ['Nxe5', 'Qg5'] }],
  },
  {
    id: 'fried-liver',
    name: 'Fried Liver attack (…Nxd5 and Nxf7)',
    within: 16,
    variants: [
      { victim: 'black', starter: 'black', setup: ['Ng5', 'd5', 'exd5'], pattern: ['Nxd5', 'Nxf7'] },
    ],
  },
  {
    id: 'englund',
    name: 'Englund Gambit trap',
    within: 14,
    variants: [
      {
        victim: 'white',
        starter: 'white',
        setup: ['dxe5', 'Qe7'],
        pattern: ['Bf4', 'Qb4', 'Bd2', 'Qxb2'],
      },
    ],
  },
  {
    id: 'fishing-pole',
    name: 'Fishing Pole trap',
    within: 24,
    variants: [{ victim: 'white', starter: 'white', setup: ['Ng4', 'h3', 'h5'], pattern: ['hxg4', 'hxg4'] }],
  },
  {
    id: 'noahs-ark',
    name: 'Noah’s Ark trap (a bishop caught on b3)',
    within: 30,
    variants: [
      {
        victim: 'white',
        starter: 'black',
        setup: ['Bb3', 'a6', 'b5'],
        pattern: ['c4'],
        followedBy: ['axb3', 'cxb3'],
      },
    ],
  },
  {
    id: 'elephant',
    name: 'Elephant trap',
    within: 20,
    variants: [
      { victim: 'white', starter: 'white', setup: ['Bg5', 'Nbd7'], pattern: ['Nxd5', 'Nxd5', 'Bxd8', 'Bb4'] },
    ],
  },
  {
    id: 'damiano',
    name: 'Damiano Defence (2…f6, 3.Nxe5 fxe5 4.Qh5+)',
    within: 10,
    variants: [{ victim: 'black', starter: 'black', setup: ['Nf3'], pattern: ['f6', 'Nxe5', 'fxe5', 'Qh5'] }],
  },
  {
    id: 'petrov',
    name: 'Petrov trap (…Nxe4, Qe2 Nf6?? Nc6+)',
    within: 12,
    variants: [
      { victim: 'black', starter: 'black', setup: ['Nf6', 'Nxe5'], pattern: ['Nxe4', 'Qe2', 'Nf6', 'Nc6'] },
    ],
  },
  {
    id: 'caro-kann-smothered',
    name: 'Caro-Kann smothered mate (Qe2, …Ngf6?? Nd6#)',
    within: 14,
    variants: [
      { victim: 'black', starter: 'white', setup: ['Nd7'], pattern: ['Qe2', 'Ngf6', 'Nd6'], mate: true },
    ],
  },
  {
    id: 'wayward-queen-g6',
    name: 'Early queen fork (2.Qh5 g6?? 3.Qxe5+)',
    within: 8,
    variants: [{ victim: 'black', starter: 'black', setup: ['e5', 'Qh5'], pattern: ['g6', 'Qxe5'] }],
  },
  {
    id: 'kieninger',
    name: 'Kieninger trap (Budapest Gambit)',
    within: 20,
    variants: [
      { victim: 'white', starter: 'white', setup: ['Ngxe5', 'Bb4'], pattern: ['axb4', 'Nd3'], mate: true },
    ],
  },
  {
    id: 'lasker',
    name: 'Lasker trap (Albin Counter-Gambit)',
    within: 20,
    variants: [{ victim: 'white', starter: 'black', setup: ['dxe3', 'exf2'], pattern: ['fxg1=N'] }],
  },
]

/** SAN without check, mate and annotation marks, for matching. */
export const bareSan = (san: string): string => san.replace(/[+#!?]+$/, '')

const sideOfPly = (ply: number): Side => (ply % 2 === 0 ? 'white' : 'black')

/** Where `variant` happens in `sans` (the game's moves from the start): the ply of its first move. */
export function matchVariant(variant: TrapVariant, sans: readonly string[], within: number): number | null {
  const bare = sans.map(bareSan)
  const { pattern } = variant
  for (let ply = 0; ply < Math.min(within, bare.length); ply += 1) {
    if (sideOfPly(ply) !== variant.starter) continue
    if (!pattern.every((move, offset) => bare[ply + offset] === move)) continue
    const before = new Set(bare.slice(0, ply))
    if (!(variant.setup ?? []).every((move) => before.has(move))) continue
    const last = sans[ply + pattern.length - 1] ?? ''
    if (variant.mate && !last.endsWith('#')) continue
    if (variant.followedBy) {
      const after = new Set(bare.slice(ply + pattern.length, ply + pattern.length + FOLLOW_UP_PLIES))
      if (!variant.followedBy.some((move) => after.has(move))) continue
    }
    return ply
  }
  return null
}

export interface TrapHit {
  trap: string
  victim: Side
  /** Where the trap's moves start. */
  ply: number
  /** The victim's mistake: the trap's first move when the victim starts it, else the move before. */
  mistakePly: number
}

/** The traps a game fell into (at most one hit per trap). */
export function trapsIn(sans: readonly string[], traps: readonly Trap[] = TRAPS): TrapHit[] {
  return traps.flatMap((trap) => {
    for (const variant of trap.variants) {
      const ply = matchVariant(variant, sans, trap.within)
      if (ply !== null)
        return [
          {
            trap: trap.id,
            victim: variant.victim,
            ply,
            mistakePly: variant.starter === variant.victim ? ply : ply - 1,
          },
        ]
    }
    return []
  })
}

const VALUES: Readonly<Record<string, number>> = { q: 9, r: 5, b: 3, n: 3, p: 1 }

/** Material of `side` minus the other side's, in pawns, from a FEN's placement. */
export function materialBalance(fen: string, side: Side): number {
  let balance = 0
  for (const char of fen.split(' ')[0] ?? '') {
    const value = VALUES[char.toLowerCase()]
    if (value === undefined) continue
    const white = char !== char.toLowerCase()
    balance += white === (side === 'white') ? value : -value
  }
  return balance
}

/** Plies after a move in which it must be punished to count. */
export const PUNISH_PLIES = 6
/** Material the mover must have lost, in pawns, for the move to count as punished. */
export const PUNISH_PAWNS = 2

/**
 * Whether the move at `ply` was punished in the game: `fens[i]` is the position before ply `i`
 * (so `fens[ply]` before the move), and `mated` says whether the game ended in mate. Punished
 * means the mover was mated within {@link PUNISH_PLIES}, or stood {@link PUNISH_PAWNS} worse in
 * material after the opponent's move that many plies later.
 */
export function punished(fens: readonly string[], ply: number, mated: boolean): boolean {
  const mover = sideOfPly(ply)
  const start = fens[ply]
  if (start === undefined) return false
  const lastPly = fens.length - 1
  if (mated && lastPly - ply <= PUNISH_PLIES && sideOfPly(lastPly) === mover) return true
  const later = fens[ply + PUNISH_PLIES]
  if (later === undefined) return false
  return materialBalance(later, mover) <= materialBalance(start, mover) - PUNISH_PAWNS
}

/** A Lichess puzzle's rating and how sure Lichess is of it and of its quality. */
export interface PuzzleStats {
  rating: number
  deviation: number
  popularity: number
  plays: number
}

/**
 * The research report's tiered quality filter (docs/research/sourcing-non-opening-chess-courses.md):
 * strict from 1000, relaxed at 600–999, looser still below 600, where puzzles are scarce because
 * few people play them, not because they are poor. Popularity stays the real quality signal.
 */
export function goodPuzzle({ rating, deviation, popularity, plays }: PuzzleStats): boolean {
  if (rating >= 1000) return deviation <= 90 && popularity >= 85 && plays >= 1000
  if (rating >= 600) return deviation <= 100 && popularity >= 80 && plays >= 300
  return deviation <= 110 && popularity >= 80 && plays >= 100
}
