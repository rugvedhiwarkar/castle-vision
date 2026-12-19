import type { TreeSpec } from '../../tree/build'

/**
 * The Vienna Game's move trees, built from Lichess statistics and the engine by
 * `npm run build:tree -- <id>` (docs/plans/vienna-course.md). The start and fixed moves are the
 * plan's choices: 1.e4, 2.Nc3 against 1...e5 and the gambit 3.f4 against 2...Nf6, and the Nc3
 * set-ups against Black's other first moves.
 */
export const VIENNA_TREES: readonly TreeSpec[] = [
  {
    id: 'vienna-gambit',
    title: 'Vienna Gambit: 2...Nf6 3.f4',
    side: 'white',
    start: ['e4', 'e5', 'Nc3', 'Nf6', 'f4'],
  },
  {
    // Closed and Grand Prix ideas: Nc3, then f4 against Black's usual second moves.
    id: 'sicilian',
    title: 'Sicilian: 2.Nc3 and f4',
    side: 'white',
    start: ['e4', 'c5', 'Nc3'],
    fixed: {
      'e4 c5 Nc3 Nc6': 'f4',
      'e4 c5 Nc3 d6': 'f4',
      'e4 c5 Nc3 e6': 'f4',
      'e4 c5 Nc3 g6': 'f4',
      'e4 c5 Nc3 a6': 'f4',
    },
  },
  {
    id: 'caro-kann',
    title: 'Caro-Kann: Two Knights',
    side: 'white',
    start: ['e4', 'c6', 'Nc3'],
    fixed: { 'e4 c6 Nc3 d5': 'Nf3' },
  },
  {
    // Take on d5, then chase the queen with the course's knight.
    id: 'scandinavian',
    title: 'Scandinavian: 2.exd5 and Nc3',
    side: 'white',
    start: ['e4', 'd5', 'exd5'],
    fixed: { 'e4 d5 exd5 Qxd5': 'Nc3' },
  },
  // Black's other second moves after 2.Nc3: our third move is chosen from the data.
  { id: 'vienna-nc6', title: 'Vienna: 2...Nc6', side: 'white', start: ['e4', 'e5', 'Nc3', 'Nc6'] },
  { id: 'vienna-bc5', title: 'Vienna: 2...Bc5', side: 'white', start: ['e4', 'e5', 'Nc3', 'Bc5'] },
  // The rarer second moves get simple set-ups rather than deep theory.
  { id: 'vienna-d6', title: 'Vienna: 2...d6', side: 'white', start: ['e4', 'e5', 'Nc3', 'd6'], maxMoves: 8 },
  {
    id: 'vienna-bb4',
    title: 'Vienna: 2...Bb4',
    side: 'white',
    start: ['e4', 'e5', 'Nc3', 'Bb4'],
    maxMoves: 8,
  },
  { id: 'vienna-c6', title: 'Vienna: 2...c6', side: 'white', start: ['e4', 'e5', 'Nc3', 'c6'], maxMoves: 8 },
  {
    id: 'french',
    title: 'French: 2.d4 d5 3.Nc3',
    side: 'white',
    start: ['e4', 'e6'],
    fixed: { 'e4 e6': 'd4', 'e4 e6 d4 d5': 'Nc3' },
  },
  // Rare first moves: one simple set-up each, in the Nc3 spirit.
  {
    id: 'pirc',
    title: 'Pirc: 2.d4 and 3.Nc3',
    side: 'white',
    start: ['e4', 'd6'],
    fixed: { 'e4 d6': 'd4', 'e4 d6 d4 Nf6': 'Nc3' },
    maxMoves: 8,
  },
  {
    id: 'modern',
    title: 'Modern: 2.d4 and 3.Nc3',
    side: 'white',
    start: ['e4', 'g6'],
    fixed: { 'e4 g6': 'd4', 'e4 g6 d4 Bg7': 'Nc3' },
    maxMoves: 8,
  },
  {
    // 2.Nc3 e5 is the Vienna, so the gambit follows.
    id: 'alekhine',
    title: 'Alekhine: 2.Nc3',
    side: 'white',
    start: ['e4', 'Nf6'],
    fixed: { 'e4 Nf6': 'Nc3', 'e4 Nf6 Nc3 e5': 'f4' },
    maxMoves: 8,
  },
  {
    id: 'nimzowitsch',
    title: '1...Nc6: 2.Nc3',
    side: 'white',
    start: ['e4', 'Nc6'],
    fixed: { 'e4 Nc6': 'Nc3' },
    maxMoves: 8,
  },
]
