/**
 * The endings offered for play-outs on the practice page (docs/plans/endgame-course.md). Each
 * says what the player must achieve and where its positions come from: placed at random and
 * kept when the tablebase gives the wanted result and difficulty, or fixed textbook positions
 * (standard theory, set up by us and checked against the tablebase in the tests).
 */

export type PlayoutGoal =
  /** Deliver mate. */
  | { kind: 'mate' }
  /** Promote the pawn with the win kept; the course does not teach queen against rook. */
  | { kind: 'promote' }
  /** Keep the draw for this many of your moves (or win the pawn, or reach stalemate). */
  | { kind: 'hold'; moves: number }
  /** Win the opponent's last pawn with the win kept (queen against pawn). */
  | { kind: 'capture' }

export type PositionSource =
  | {
      kind: 'random'
      /** White's pieces besides the king (`Q`, `RR`, `P`, …). */
      pieces: string
      /** Black's pieces besides the king; none by default. */
      blackPieces?: string
      /** The side to move, which is the player's side; White by default. */
      toMove?: 'white' | 'black'
      /** What the side to move must be able to achieve: a win (the default) or a draw. */
      result?: 'win' | 'draw'
      /** For a win, the band of plies to mate (or to the next capture or pawn move where mate is unknown). */
      minPlies?: number
      maxPlies?: number
      /** At most this many legal moves keep the result: the critical moments. */
      maxGood?: number
      /** Pawns only on the rook files, or never on them. */
      pawnFiles?: 'rook' | 'not-rook'
      /** Pawns only on these ranks (1–8, inclusive); ranks 2–7 by default. */
      pawnRanks?: readonly [number, number]
      /** White's king at least this many king moves from every pawn, so it cannot reach one at once. */
      kingFarFromPawn?: number
      trap?: PositionTrap
    }
  | { kind: 'fixed'; fens: readonly string[] }

/** A random position must also hold this trap: `stalemate`, some legal move stalemates. */
export type PositionTrap = 'stalemate'

/**
 * Where drill positions come from: random placements nearer the goal than a play-out's, or
 * the positions along a perfect line from the fixed starts (the key moments of a technique).
 */
export type DrillSource =
  | { kind: 'random'; minPlies?: number; maxPlies?: number; maxGood?: number }
  | { kind: 'line' }
  /** The fixed starting positions themselves, for endings where walking a line would take too long. */
  | { kind: 'start' }

export interface Ending {
  id: string
  title: string
  summary: string
  goal: PlayoutGoal
  source: PositionSource
  drills: DrillSource
  /** What Viktor says before the first move: the method in a few steps. */
  method: string
}

export const ENDINGS: readonly Ending[] = [
  {
    id: 'queen-mate',
    title: 'Queen mate',
    summary: 'King and queen against a lone king.',
    goal: { kind: 'mate' },
    source: { kind: 'random', pieces: 'Q', minPlies: 11, maxPlies: 19 },
    drills: { kind: 'random', minPlies: 1, maxPlies: 9 },
    method:
      'Use your queen to shrink my king’s box, a knight’s move away from it. Once I’m on the edge, bring your king up and mate me. And keep an eye out for stalemate.',
  },
  {
    id: 'rook-mate',
    title: 'Rook mate',
    summary: 'King and rook against a lone king.',
    goal: { kind: 'mate' },
    source: { kind: 'random', pieces: 'R', minPlies: 19, maxPlies: 31 },
    drills: { kind: 'random', minPlies: 1, maxPlies: 15 },
    method:
      'Your rook builds a box around my king, and your king pushes me back, facing mine. When the kings stand opposite each other, the rook checks along the edge. A quiet waiting move with the rook often sets that up.',
  },
  {
    id: 'ladder',
    title: 'The ladder',
    summary: 'Two rooks against a lone king.',
    goal: { kind: 'mate' },
    source: { kind: 'random', pieces: 'RR', minPlies: 3, maxPlies: 11 },
    drills: { kind: 'random', minPlies: 1, maxPlies: 7 },
    method:
      'Your rooks take turns: one checks, the other cuts off the next rank, and my king is pushed to the edge step by step. If my king gets close to a rook, move it to the far side of the board.',
  },
  {
    id: 'stalemate-traps',
    title: 'Stalemate traps',
    summary: 'Queen endings where one careless move gives stalemate.',
    goal: { kind: 'mate' },
    source: { kind: 'random', pieces: 'Q', minPlies: 5, maxPlies: 13, trap: 'stalemate' },
    drills: { kind: 'random', minPlies: 1, maxPlies: 7 },
    method:
      'Every one of these positions hides a stalemate. Before each move, ask: after it, does my king still have a square, or is it in check? If neither, find another move.',
  },
  {
    id: 'pawn-promotion',
    title: 'King and pawn',
    summary: 'Win with a single pawn: promote it and keep the win.',
    goal: { kind: 'promote' },
    source: { kind: 'random', pieces: 'P', minPlies: 21, maxPlies: 45 },
    drills: { kind: 'random', minPlies: 11, maxPlies: 41 },
    method:
      'Your king leads the way, in front of the pawn. Take the opposition, so my king has to give way, and push the pawn only when it is safe. Promote it, and keep the win.',
  },
  {
    id: 'square',
    title: 'The square of the pawn',
    summary: 'Catch a runaway pawn with your king.',
    goal: { kind: 'hold', moves: 8 },
    source: { kind: 'random', pieces: 'P', toMove: 'black', result: 'draw', maxGood: 2, kingFarFromPawn: 4 },
    drills: { kind: 'random' },
    method:
      'Picture the square from my pawn to its queening rank. If your king can step into that square, it catches the pawn. If not, the pawn runs away.',
  },
  {
    id: 'opposition',
    title: 'The opposition',
    summary: 'Hold the draw against king and pawn by facing the king.',
    goal: { kind: 'hold', moves: 10 },
    source: {
      kind: 'random',
      pieces: 'P',
      toMove: 'black',
      result: 'draw',
      maxGood: 1,
      pawnFiles: 'not-rook',
    },
    drills: { kind: 'random' },
    method:
      'Keep your king in front of my pawn. When my king comes closer, step to face it, one square between us, so mine is the king that has to give way.',
  },
  {
    id: 'key-squares',
    title: 'Key squares',
    summary: 'Win with king and pawn by reaching a key square.',
    goal: { kind: 'promote' },
    source: { kind: 'random', pieces: 'P', result: 'win', maxGood: 2, pawnFiles: 'not-rook' },
    drills: { kind: 'random' },
    method:
      'Put your king on a key square, two squares in front of your pawn or beside that, and the pawn promotes whoever is to move. Lead with the king, not the pawn.',
  },
  {
    id: 'rook-pawn',
    title: 'The rook pawn draw',
    summary: 'Hold the draw against a rook pawn by reaching the corner.',
    goal: { kind: 'hold', moves: 10 },
    source: { kind: 'random', pieces: 'P', toMove: 'black', result: 'draw', maxGood: 2, pawnFiles: 'rook' },
    drills: { kind: 'random' },
    method:
      'Head for the corner in front of my rook pawn. Once your king is there, nothing can shift it, and the most I can do is stalemate you.',
  },
  {
    id: 'more-pawns',
    title: 'More pawns',
    summary: 'Two pawns against one: use the outside passed pawn, and break through.',
    goal: { kind: 'promote' },
    source: { kind: 'random', pieces: 'PP', blackPieces: 'P', result: 'win', maxGood: 2 },
    drills: { kind: 'random' },
    method:
      'Count first: which pawn runs, which king is in whose square? An outside passed pawn pulls my king away while yours wins on the other side.',
  },
  {
    id: 'queen-v-pawn',
    title: 'Queen against a pawn',
    summary: 'Stop a pawn that is not yet on its seventh rank, and win it.',
    goal: { kind: 'capture' },
    source: {
      kind: 'random',
      pieces: 'Q',
      blackPieces: 'P',
      result: 'win',
      pawnRanks: [3, 5],
      kingFarFromPawn: 4,
    },
    // Nearly every queen move keeps the win (24 in a typical random position), so drills
    // come from the critical moments of perfect lines rather than from random placements.
    drills: { kind: 'line' },
    method:
      'Check my king, or pin my pawn, until my king has to stand in front of its own pawn. That gains a move for your king to come closer. Then win the pawn.',
  },
  {
    id: 'rook-v-pawn',
    title: 'Rook against a pawn',
    summary: 'Cut the king off from its pawn, bring your king, and win the pawn.',
    goal: { kind: 'capture' },
    source: {
      kind: 'random',
      pieces: 'R',
      blackPieces: 'P',
      result: 'win',
      pawnRanks: [3, 5],
      kingFarFromPawn: 3,
    },
    drills: { kind: 'random', maxGood: 2 },
    method:
      'Use your rook to keep my king away from its pawn, along a rank or a file, while your king walks over to collect it. Check that my king cannot simply walk round the cut.',
  },
  {
    id: 'rook-behind',
    title: 'Rook behind the passed pawn',
    summary: 'Rook endings with a passed pawn: put the rook behind it, and push.',
    goal: { kind: 'promote' },
    source: {
      kind: 'fixed',
      fens: [
        'r7/6k1/6p1/P7/8/6P1/6K1/R7 w - - 0 1',
        '7r/1k6/1p6/7P/8/1P6/1K6/7R w - - 0 1',
        'r7/5k2/5p2/P7/8/5P2/5K2/R7 w - - 0 1',
      ],
    },
    drills: { kind: 'start' },
    method:
      'Your rook stands behind your passed pawn, mine in front of it. Push the pawn: your rook guards it from behind, and mine can only wait. When my king comes to help, yours goes the other way and wins my pawns.',
  },
  {
    id: 'lucena',
    title: 'Lucena',
    summary: 'Rook and pawn against rook: build a bridge and promote.',
    goal: { kind: 'promote' },
    source: {
      kind: 'fixed',
      fens: [
        '2K5/2P1k3/8/8/8/8/1r6/3R4 w - - 0 1',
        '1K6/1P1k4/8/8/8/8/r7/4R3 w - - 0 1',
        '4K3/4P1k1/8/8/8/8/r7/3R4 w - - 0 1',
      ],
    },
    drills: { kind: 'line' },
    method:
      'Keep my king cut off with your rook. Bring your rook to the fourth rank, then walk your king out from in front of the pawn. When my rook checks, your rook steps in between: that is the bridge.',
  },
  {
    id: 'philidor',
    title: 'Philidor',
    summary: 'Rook against rook and pawn: hold the draw.',
    goal: { kind: 'hold', moves: 12 },
    source: {
      kind: 'fixed',
      fens: [
        '4k3/R7/1r6/4K3/4P3/8/8/8 b - - 0 1',
        '3k4/7R/2r5/3K4/3P4/8/8/8 b - - 0 1',
        '5k2/1R6/4r3/5K2/5P2/8/8/8 b - - 0 1',
        '2k5/6R1/3r4/2K5/2P5/8/8/8 b - - 0 1',
      ],
    },
    drills: { kind: 'line' },
    method:
      'Your king stays on my pawn’s queening square, and your rook guards your third rank, so my king cannot come forward. When my pawn steps onto that rank, your rook goes to the far end and checks me from behind.',
  },
]

export const endingById = (id: string): Ending | undefined => ENDINGS.find((ending) => ending.id === id)

/** What the player must do, in a few words. */
export function goalText(goal: PlayoutGoal): string {
  switch (goal.kind) {
    case 'mate':
      return 'Mate the king'
    case 'promote':
      return 'Promote the pawn and keep the win'
    case 'hold':
      return `Hold the draw for ${goal.moves} moves`
    case 'capture':
      return 'Win the pawn and keep the win'
  }
}
