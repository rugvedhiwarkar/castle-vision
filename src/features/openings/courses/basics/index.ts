import type { Course } from '../../course'
import bishop from './bishop.pgn?raw'
import board from './board.pgn?raw'
import castling from './castling.pgn?raw'
import check from './check.pgn?raw'
import checkmate from './checkmate.pgn?raw'
import draws from './draws.pgn?raw'
import enPassant from './en-passant.pgn?raw'
import firstGame from './first-game.pgn?raw'
import king from './king.pgn?raw'
import knight from './knight.pgn?raw'
import look from './look.pgn?raw'
import mateInOne from './mate-in-one.pgn?raw'
import pawn from './pawn.pgn?raw'
import promotion from './promotion.pgn?raw'
import queen from './queen.pgn?raw'
import reading from './reading.pgn?raw'
import rook from './rook.pgn?raw'
import stalemate from './stalemate.pgn?raw'
import values from './values.pgn?raw'
import welcome from './welcome.pgn?raw'

const PIECES = ['rook', 'bishop', 'queen', 'king', 'knight', 'pawn', 'values'] as const
const RULES = ['check', 'checkmate', 'stalemate', 'draws', 'castling', 'promotion', 'en-passant'] as const

/**
 * First Moves (docs/plans/beginner-course.md): how to play chess, from an empty board to a first
 * full game, for people who have never played or only know some of the rules. The rules are the
 * FIDE Laws of Chess, told in the coach's own words; every position was made for the lesson.
 */
export const firstMoves: Course = {
  id: 'first-moves',
  title: 'First Moves',
  category: 'basics',
  kind: 'lessons',
  side: 'white',
  level: { min: 400, max: 600 },
  recapHeadings: { keyMoves: 'Remember', plan: 'Why it matters', avoid: 'Watch out' },
  tagline: 'Learn to play chess: the board, the pieces, every rule, and your first game',
  description:
    'For anyone who has never played, or only knows some of the rules. Viktor teaches the board and each ' +
    'piece, then check, checkmate, stalemate, castling, promotion and en passant, and finally how to look ' +
    'before you move. Short lessons where you move the pieces yourself, exercises after each one, a test ' +
    'after each part, and at the end your first real game, against a gentle opponent.',
  glossary: [
    { term: 'File', meaning: 'A line of squares running up the board, named a to h.' },
    { term: 'Rank', meaning: 'A line of squares running across the board, numbered 1 to 8.' },
    { term: 'Diagonal', meaning: 'A slanting line of squares, all of the same colour.' },
    { term: 'Capture', meaning: 'Taking a piece: your piece lands on its square, and it leaves the board.' },
    { term: 'Trade', meaning: 'A capture answered by a capture, so both sides lose something.' },
    { term: 'Check', meaning: 'An attack on the king. The player in check must get out of it at once.' },
    { term: 'Checkmate', meaning: 'Check with no way out. It ends the game.' },
    { term: 'Stalemate', meaning: 'No legal move while not in check. The game is a draw.' },
    {
      term: 'Castling',
      meaning: 'The king moves two squares towards a rook, and the rook jumps to the square beside it.',
    },
    { term: 'Promotion', meaning: 'A pawn reaching the far end becomes a queen, rook, bishop or knight.' },
    {
      term: 'En passant',
      meaning: 'A pawn taking another that has just moved two squares past it, as if it had moved one.',
    },
    { term: 'Loose', meaning: 'A piece that nothing of its own guards.' },
    { term: 'Resign', meaning: 'To give up a game.' },
  ],
  sources: [
    'The rules are those of the FIDE Laws of Chess, told in our own words.',
    'Every position was made for these lessons. Scholar’s mate, Fool’s mate, the back-rank mate and the ' +
      'smothered mate are old patterns that belong to no one.',
  ],
  parts: [
    {
      title: 'The pieces',
      chapters: ['board', 'rook', 'bishop', 'queen', 'king', 'knight', 'pawn', 'values', 'test-pieces'],
    },
    {
      title: 'The rules',
      chapters: [
        'check',
        'checkmate',
        'stalemate',
        'draws',
        'castling',
        'promotion',
        'en-passant',
        'test-rules',
      ],
    },
    { title: 'Your first game', chapters: ['look', 'mate-in-one', 'reading', 'first-game'] },
  ],
  chapters: [
    {
      id: 'welcome',
      title: 'Welcome',
      summary: 'What chess is, how a game is won, and how this course works.',
      pgn: welcome,
      demo: true,
    },
    {
      id: 'board',
      title: 'The board',
      summary: 'Squares, files, ranks and diagonals, every square’s name, and how to set up.',
      pgn: board,
      basics: { exercises: 'board' },
      recap: {
        keyMoves: ['Files are a to h, ranks 1 to 8: e4 is the e-file, fourth rank.'],
        plan: ['Every move, book and lesson names squares this way.'],
        avoid: ['A board set up the wrong way round: light square on the right, queen on her colour.'],
      },
    },
    {
      id: 'rook',
      title: 'The rook',
      summary: 'Straight lines, as far as it likes. It can’t jump, and it captures by landing.',
      pgn: rook,
      basics: { exercises: 'rook' },
      recap: {
        keyMoves: ['The rook moves along files and ranks, any distance.'],
        plan: ['It reaches any square in two moves at most.'],
        avoid: ['Pieces in the way: a rook can’t jump.'],
      },
    },
    {
      id: 'bishop',
      title: 'The bishop',
      summary: 'Diagonals, as far as it likes, and always on the same colour.',
      pgn: bishop,
      basics: { exercises: 'bishop' },
      recap: {
        keyMoves: ['The bishop moves diagonally, any distance.'],
        plan: ['Each side has one bishop for the light squares and one for the dark.'],
        avoid: ['A bishop never reaches a square of the other colour.'],
      },
    },
    {
      id: 'queen',
      title: 'The queen',
      summary: 'A rook and a bishop together: the strongest piece.',
      pgn: queen,
      basics: { exercises: 'queen' },
      recap: {
        keyMoves: ['The queen moves straight or diagonally, any distance.'],
        plan: ['She’s worth more than any other piece.'],
        avoid: ['Putting her where she can be taken.'],
      },
    },
    {
      id: 'king',
      title: 'The king',
      summary: 'One step in any direction, and never into danger.',
      pgn: king,
      basics: { exercises: 'king' },
      recap: {
        keyMoves: ['The king moves one square in any direction.'],
        plan: ['Lose the king and you lose the game, so keep it safe.'],
        avoid: ['Squares the other side attacks: the king may never step onto one.'],
      },
    },
    {
      id: 'knight',
      title: 'The knight',
      summary: 'The L-shape, the only piece that jumps, and always to the other colour.',
      pgn: knight,
      basics: { exercises: 'knight' },
      recap: {
        keyMoves: ['Two squares straight, then one to the side: an L.'],
        plan: ['It jumps over anything, and lands on the other colour every time.'],
        avoid: ['Knights in the corner, where they reach only two squares.'],
      },
    },
    {
      id: 'pawn',
      title: 'The pawn',
      summary: 'Forward one, two on its first move, captures diagonally, and never goes back.',
      pgn: pawn,
      basics: { exercises: 'pawn' },
      recap: {
        keyMoves: [
          'Forward one square, or two on its first move. It captures one square diagonally forward.',
        ],
        plan: ['A pawn that reaches the far end becomes a queen.'],
        avoid: ['Pawns can never move back.'],
      },
    },
    {
      id: 'values',
      title: 'Captures and what pieces are worth',
      summary: 'Pawn 1, knight 3, bishop 3, rook 5, queen 9, and good and bad trades.',
      pgn: values,
      basics: { exercises: 'values' },
      recap: {
        keyMoves: ['Pawn 1, knight 3, bishop 3, rook 5, queen 9.'],
        plan: ['Count both sides of a trade before you capture.'],
        avoid: ['Taking something guarded with a piece worth more.'],
      },
    },
    {
      id: 'test-pieces',
      title: 'Test: the pieces',
      summary: 'Ten exercises from Part 1: every piece, and what each is worth.',
      test: { basics: PIECES, positions: 10 },
    },
    {
      id: 'check',
      title: 'Check',
      summary: 'An attack on the king, and the three ways out: move, block or capture.',
      pgn: check,
      basics: { exercises: 'check' },
      recap: {
        keyMoves: ['Out of check: move the king, block, or take the checker.'],
        plan: ['A check must be answered at once.'],
        avoid: ['Any move that leaves your king in check: it isn’t allowed.'],
      },
    },
    {
      id: 'checkmate',
      title: 'Checkmate',
      summary: 'Check with no way out, the back-rank mate, and the queen with her king.',
      pgn: checkmate,
      basics: { exercises: 'checkmate' },
      recap: {
        keyMoves: ['Checkmate: in check, and no way out. It ends the game.'],
        plan: ['A king boxed in by its own pawns falls to the back-rank mate.'],
        avoid: ['Calling mate too soon: check all three ways out first.'],
      },
    },
    {
      id: 'stalemate',
      title: 'Stalemate',
      summary: 'No legal move and not in check is a draw, and how not to throw away a win.',
      pgn: stalemate,
      basics: { exercises: 'stalemate' },
      recap: {
        keyMoves: ['No legal move, and not in check: a draw.'],
        plan: ['When winning, give check or leave the king a square.'],
        avoid: ['Taking away the last square without giving check.'],
      },
    },
    {
      id: 'draws',
      title: 'Other draws',
      summary: 'Not enough pieces to mate, repetition, the fifty-move rule, and agreement.',
      pgn: draws,
      basics: { exercises: 'draws' },
      recap: {
        keyMoves: ['King and bishop, or king and knight, can’t mate: a draw.'],
        plan: ['Three repetitions, or fifty moves with no capture or pawn move, also draw.'],
        avoid: ['Repeating moves when you’re winning.'],
      },
    },
    {
      id: 'castling',
      title: 'Castling',
      summary: 'King and rook in one move, and when it isn’t allowed.',
      pgn: castling,
      basics: { exercises: 'castling' },
      recap: {
        keyMoves: ['The king moves two squares towards the rook, and the rook jumps beside it.'],
        plan: ['Castling hides the king and brings the rook towards the middle.'],
        avoid: [
          'Castling after the king or that rook has moved, out of check, or through an attacked square.',
        ],
      },
    },
    {
      id: 'promotion',
      title: 'Promotion',
      summary: 'A pawn that reaches the end becomes a queen, or another piece.',
      pgn: promotion,
      basics: { exercises: 'promotion' },
      recap: {
        keyMoves: ['A pawn on the far end becomes a queen, rook, bishop or knight.'],
        plan: ['Every pawn is a queen waiting to happen.'],
        avoid: ['Forgetting it can promote by capturing too.'],
      },
    },
    {
      id: 'en-passant',
      title: 'En passant',
      summary: 'The one capture that surprises everyone.',
      pgn: enPassant,
      basics: { exercises: 'en-passant' },
      recap: {
        keyMoves: ['A pawn that jumps two squares past yours can be taken as if it moved one.'],
        plan: ['Only by a pawn, and only on the very next move.'],
        avoid: ['Waiting: the chance is gone after one move.'],
      },
    },
    {
      id: 'test-rules',
      title: 'Test: the rules',
      summary: 'Twelve exercises from Part 2: check, mate, draws, castling, promotion and en passant.',
      test: { basics: RULES, positions: 12 },
    },
    {
      id: 'look',
      title: 'Look before you move',
      summary: 'Checks, captures and threats, and never leaving a piece loose.',
      pgn: look,
      basics: { exercises: 'look' },
      recap: {
        keyMoves: ['Before every move: checks, captures, threats.'],
        plan: ['Most games at first are won by the side that leaves fewer pieces loose.'],
        avoid: ['Taking something guarded, and missing what the last move attacks.'],
      },
    },
    {
      id: 'mate-in-one',
      title: 'Mate in one',
      summary: 'Spotting the finishing move, from Scholar’s mate to the smothered mate.',
      pgn: mateInOne,
      basics: { exercises: 'mate-in-one' },
      recap: {
        keyMoves: ['Look for mate first, by trying every check.'],
        plan: ['The back rank and f7 are where mates most often happen.'],
        avoid: ['Scholar’s mate: guard f7 when a queen and bishop aim at it.'],
      },
    },
    {
      id: 'reading',
      title: 'Reading moves',
      summary: 'e4, Nf3, O-O, x and +: the short code that every chess book uses.',
      pgn: reading,
      basics: { exercises: 'reading' },
      recap: {
        keyMoves: ['K, Q, R, B, N, then the square. A pawn move is just the square.'],
        plan: ['x means takes, + check, # checkmate; O-O castles kingside, O-O-O queenside.'],
        avoid: ['N is the knight, not K: K is the king.'],
      },
    },
    {
      id: 'first-game',
      title: 'Your first game',
      summary: 'How a game starts, resigning, draws and manners, then a real game against a gentle opponent.',
      pgn: firstGame,
      basics: { firstGame: true },
      recap: {
        keyMoves: ['A pawn in the centre, knights and bishops out, castle.'],
        plan: ['Look before every move: checks, captures, threats.'],
        avoid: ['Moving the same piece again and again in the opening.'],
      },
    },
    {
      id: 'test-final',
      title: 'Final test',
      summary: 'Fifteen exercises from the whole course, and where to go next.',
      test: { basics: [...PIECES, ...RULES, 'look', 'mate-in-one', 'reading'], positions: 15 },
    },
  ],
}
