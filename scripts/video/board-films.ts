/**
 * What the board videos show (docs/video/content-plan.md, "The first batch"). The clips use the
 * narration of the older clips of the same subject, and the lesson uses the recordings of its
 * chapters in Opening Principles: Foundation, so none of them needs a new recording.
 */
import type { BoardMarks, Tone } from '../lib/socialArt.ts'
import type { VideoName } from '../lib/videoFiles.ts'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
/** Richard Réti's study (1921). */
const RETI = '7K/8/k1P5/7p/8/8/8/8 w - - 0 1'

export interface Step extends BoardMarks {
  /** The words this step starts with; the scene's start when left out. */
  cue?: string
  title?: string
  /** The end card, instead of the board. */
  end?: boolean
  /** Another position, shown at once. */
  fen?: string
  /** Moves played one after another (SAN), `every` seconds apart. */
  moves?: string
  every?: number
}

export interface ClipFilm {
  kind: 'clip'
  /** The video whose narration it speaks. */
  narration: VideoName
  tone: Tone
  /** By scene. */
  scenes: readonly (readonly Step[])[]
}

export interface LessonFilm {
  kind: 'lesson'
  tone: Tone
  /** Scenes of a clip's narration, spoken before the first part and after the last. */
  opening: { narration: VideoName; scenes: readonly number[]; steps: readonly (readonly Step[])[] }
  /** What the board shows while Viktor talks between the moves, by the words the talk starts with. */
  talks: readonly { starts: string; steps: readonly Step[] }[]
  closing: { narration: VideoName; scene: number }
  parts: readonly { title: string; course: string; chapter: string; segment: number }[]
}

const THREE_RULES: readonly Step[] = [
  { title: '1. A pawn in the centre', cue: 'put a pawn', moves: 'e4 e5', every: 0.9 },
  { title: '2. Knights and bishops out', cue: 'bring out', moves: 'Nf3 Nc6 Bc4 Bc5', every: 0.6 },
  { title: '3. Castle', cue: 'castle,', moves: 'O-O Nf6', every: 1 },
  { title: 'A good position', cue: 'Follow them', moves: 'd3 d6', every: 1.2 },
]

/** Knight and bishop are out, so White may castle. */
const BEFORE_CASTLING = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'

const arrowsFrom = (from: string, targets: string) => targets.split(' ').map((to) => ({ from, to }))

const AFTER_TWO_KNIGHTS = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'

const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1'
/** The black king has only b1 left, so Qc2 is stalemate. */
const LAST_SQUARE = '8/8/8/8/8/3K4/3Q4/k7 w - - 14 8'

export const BOARD_FILMS = {
  'three-rules': {
    kind: 'clip',
    narration: 'short-three-rules',
    tone: 'dark',
    scenes: [
      [{ fen: START, title: 'Stop memorising openings' }],
      THREE_RULES,
      // Bc4 brings a piece out, d3 is sound but brings none, and Ng5 loses the knight.
      [
        { fen: AFTER_TWO_KNIGHTS, title: 'Your move' },
        { cue: "it's right", title: 'Right', moves: 'Bc4' },
        { cue: 'playable', fen: AFTER_TWO_KNIGHTS, title: 'Playable' },
        { cue: 'able or', title: 'Playable', moves: 'd3' },
        { cue: 'not quite', fen: AFTER_TWO_KNIGHTS, title: 'Not quite' },
        { cue: 'quite,', title: 'Not quite', moves: 'Ng5 Qxg5', every: 0.7 },
      ],
      [{ end: true }],
    ],
  },
  'draw-or-win': {
    kind: 'clip',
    narration: 'short-draw-or-win',
    tone: 'light',
    scenes: [
      [
        { fen: RETI, title: 'White to move' },
        { cue: "Black's pawn", squares: ['h5'], arrows: [{ from: 'h5', to: 'h1' }] },
        { cue: 'the white king', squares: ['h8'] },
        { cue: 'Is this lost', title: 'Is this lost?' },
      ],
      [
        { title: 'It is a draw' },
        { cue: 'the black pawn', squares: ['h5'], arrows: [{ from: 'h8', to: 'h5' }] },
        { cue: 'the square in front', squares: ['c7'], arrows: [{ from: 'h8', to: 'c7' }] },
      ],
      [
        { title: 'Chase both pawns', moves: 'Kg7 h4 Kf6 Kb6 Ke5', every: 0.6 },
        { cue: 'If Black takes', title: 'If Black takes', moves: 'Kxc6 Kf4 h3 Kg3 h2 Kxh2', every: 0.55 },
        { cue: 'If Black runs', title: 'If Black runs', fen: '8/8/1kP5/4K3/7p/8/8/8 b - - 3 3' },
        { cue: 'Black runs', moves: 'h3 Kd6 h2 c7 h1=Q c8=Q', every: 0.5 },
        { cue: 'A draw.', title: 'A draw' },
      ],
      [
        { fen: RETI, title: 'Richard Réti, 1921' },
        { cue: 'at castlevision', end: true },
      ],
    ],
  },
  // Ends with the king really guarding the queen, as Viktor says; the older clip mated from a6.
  'queen-mate': {
    kind: 'clip',
    narration: 'short-queen-mate',
    tone: 'dark',
    scenes: [
      [{ fen: '8/8/8/3k4/8/8/8/Q3K3 w - - 0 1', title: 'A queen up. Now what?' }],
      [
        { title: "A knight's move away", moves: 'Qf6' },
        {
          cue: 'Every time I move',
          title: 'Make the box smaller',
          moves: 'Ke4 Qg5 Kd3 Qf4 Kc2 Qe3 Kb1 Qd2',
          every: 0.6,
        },
      ],
      [
        { title: 'On the edge: stop' },
        { cue: 'Bring your king', title: 'Bring your king', moves: 'Ka1 Ke2 Kb1 Kd3 Ka1', every: 0.4 },
        { cue: 'Take my last', title: 'Too early', moves: 'Qc2' },
        { cue: 'Stalemate.', title: 'Stalemate', squares: ['a2', 'b1', 'b2'] },
      ],
      [
        { fen: LAST_SQUARE, title: 'King first', moves: 'Kc3 Kb1', every: 0.6 },
        { cue: 'with your king', title: 'Checkmate', moves: 'Qb2#' },
      ],
      [{ end: true }],
    ],
  },
  'find-e5': {
    kind: 'clip',
    narration: 'short-find-e5',
    tone: 'light',
    scenes: [
      [{ fen: EMPTY, title: 'Where is e5?' }],
      [
        { title: 'Here is e5', squares: ['e5'] },
        { cue: 'A square appears', title: 'Where is g4?' },
        { cue: 'you tap it', title: 'Here is g4', squares: ['g4'] },
        { cue: 'against the clock', title: 'Where is b7?' },
        { cue: 'One minute', title: 'Here is b7', squares: ['b7'] },
      ],
      [{ fen: START, title: 'Moves get easy to read', moves: 'e4 e5 Nf3 Nc6 Bc4', every: 0.9 }],
      [{ end: true }],
    ],
  },
  'three-rules-lesson': {
    kind: 'lesson',
    tone: 'dark',
    opening: {
      narration: 'short-three-rules',
      scenes: [1, 2],
      steps: [[{ fen: START, title: 'Stop memorising openings' }], THREE_RULES],
    },
    parts: [
      { title: '1. A pawn in the centre', course: 'opening-principles', chapter: 'centre', segment: 0 },
      { title: '2. Knights and bishops out', course: 'opening-principles', chapter: 'develop', segment: 0 },
      { title: '3. Castle', course: 'opening-principles', chapter: 'castle', segment: 0 },
    ],
    talks: [
      {
        starts: 'Here is the first rule',
        steps: [
          {
            cue: 'Put a pawn',
            squares: ['d4', 'e4'],
            arrows: arrowsFrom('d2', 'd4').concat(arrowsFrom('e2', 'e4')),
          },
        ],
      },
      {
        starts: 'The centre is these four squares',
        steps: [
          { squares: ['d4', 'e4', 'd5', 'e5'] },
          {
            cue: 'A knight in the corner',
            fen: '8/8/8/8/8/8/8/N7 w - - 0 1',
            arrows: arrowsFrom('a1', 'b3 c2'),
          },
          {
            cue: 'A knight in the centre',
            fen: '8/8/8/8/3N4/8/8/8 w - - 0 1',
            arrows: arrowsFrom('d4', 'b3 b5 c2 c6 e2 e6 f3 f5'),
          },
        ],
      },
      {
        starts: 'The second rule',
        steps: [
          { cue: 'bring out', squares: ['b1', 'c1', 'f1', 'g1'] },
          {
            cue: 'knights first',
            squares: ['b1', 'g1'],
            arrows: [...arrowsFrom('b1', 'c3'), ...arrowsFrom('g1', 'f3')],
          },
          { cue: 'A bishop can', squares: ['c1', 'f1'] },
        ],
      },
      {
        starts: 'The third rule',
        steps: [
          { cue: 'In the middle', fen: BEFORE_CASTLING, squares: ['e1'] },
          { cue: 'Castling tucks', moves: 'O-O' },
        ],
      },
      {
        starts: 'Castling has three conditions',
        steps: [
          { fen: BEFORE_CASTLING },
          { cue: 'The king and that', squares: ['e1', 'h1'] },
          { cue: 'Nothing stands', squares: ['f1', 'g1'] },
          { cue: 'And the king', squares: ['e1', 'f1', 'g1'] },
        ],
      },
    ],
    closing: { narration: 'short-three-rules', scene: 4 },
  },
} satisfies Record<string, ClipFilm | LessonFilm>

export type BoardFilmName = keyof typeof BOARD_FILMS
