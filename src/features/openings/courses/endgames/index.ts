import type { Course } from '../../course'
import cutOff from './cut-off.pgn?raw'
import introduction from './introduction.pgn?raw'
import keySquares from './key-squares.pgn?raw'
import ladder from './ladder.pgn?raw'
import lucena from './lucena.pgn?raw'
import morePawns from './more-pawns.pgn?raw'
import opposition from './opposition.pgn?raw'
import philidor from './philidor.pgn?raw'
import queenMate from './queen-mate.pgn?raw'
import queenVPawn from './queen-v-pawn.pgn?raw'
import rookMate from './rook-mate.pgn?raw'
import rookPawn from './rook-pawn.pgn?raw'
import rookRules from './rook-rules.pgn?raw'
import square from './square.pgn?raw'
import stalemate from './stalemate.pgn?raw'

/**
 * Endgame Fundamentals (docs/plans/endgame-course.md): the endings every club player must
 * know, for players rated 800–1300. Each chapter is a lesson with worked positions, followed
 * by drills and play-outs against perfect defence (its `practice` names the ending). Every
 * move of the lessons is checked against the tablebase; the text is the project's own.
 */
export const endgameFundamentals: Course = {
  id: 'endgame-fundamentals',
  title: 'Endgame Fundamentals',
  category: 'endgames',
  kind: 'lessons',
  side: 'white',
  recapHeadings: { keyMoves: 'Key position', plan: 'Method', avoid: 'Traps' },
  level: { min: 800, max: 1300 },
  tagline: 'The basic mates, king and pawn endings, and rook endings up to Lucena and Philidor',
  description:
    'A short introduction and fourteen lessons on the endings every club player must know, each followed by drills ' +
    'and by play-outs against perfect defence, with a test after each part and a final test. Viktor defends the ' +
    'lost side with the tablebase behind him, so what you learn holds against anyone.',
  parts: [
    { title: 'The mates', chapters: ['ladder', 'queen-mate', 'rook-mate', 'stalemate', 'test-mates'] },
    {
      title: 'King and pawn',
      chapters: [
        'square',
        'opposition',
        'key-squares',
        'rook-pawn',
        'more-pawns',
        'queen-v-pawn',
        'test-pawns',
      ],
    },
    { title: 'Rook endings', chapters: ['cut-off', 'philidor', 'lucena', 'rook-rules', 'test-rooks'] },
  ],
  chapters: [
    {
      id: 'introduction',
      title: 'Introduction: the king becomes a fighter',
      summary: 'Why endgames matter, what changes when the queens come off, and how the course works.',
      pgn: introduction,
      demo: true,
    },
    {
      id: 'ladder',
      title: 'The ladder',
      summary:
        'Two rooks, or queen and rook, against a lone king: one checks, the other cuts off the next rank.',
      pgn: ladder,
      practice: 'ladder',
      recap: {
        keyMoves: [
          'Two heavy pieces on neighbouring ranks: one closes a rank, the other checks on the next.',
        ],
        plan: [
          'Check, close the rank behind, and let the pieces take turns until the king is on the edge.',
          'If the king comes close to a rook, move that rook to the far side of the board, on the same rank.',
        ],
        avoid: ['Putting a rook next to the king, where it can be taken.'],
      },
    },
    {
      id: 'queen-mate',
      title: 'Queen mate: the shrinking box',
      summary:
        'Keep your queen a knight’s move from the king until it reaches the edge, then bring your king and mate.',
      pgn: queenMate,
      practice: 'queen-mate',
      recap: {
        keyMoves: [
          'Queen a knight’s move from the king: every time it moves, follow it and the box shrinks.',
          'Mate on the edge: the queen next to the king, guarded by your own king, or checking along the edge.',
        ],
        plan: [
          'Shrink the box with the queen.',
          'Once the king is on the edge, stop and bring your king up.',
        ],
        avoid: ['Stalemate: always leave the king a square until you can mate.'],
      },
    },
    {
      id: 'rook-mate',
      title: 'Rook mate: the box and the waiting move',
      summary: 'Box the king in with your rook, push it back with your king, and use a waiting move to mate.',
      pgn: rookMate,
      practice: 'rook-mate',
      recap: {
        keyMoves: ['The kings face each other with my king on the edge: the rook mates along the edge.'],
        plan: [
          'Box the king in with the rook, and shrink the box whenever your king guards the rook.',
          'If the kings face each other and it is your move, make a waiting move with the rook.',
        ],
        avoid: [
          'Leaving the rook where my king can take it.',
          'Stalemate: keep a square free until you can mate.',
        ],
      },
    },
    {
      id: 'stalemate',
      title: 'Stalemate traps and what can’t mate',
      summary: 'Stalemate as a danger and as a rescue, and which material can and can’t mate.',
      pgn: stalemate,
      practice: 'stalemate-traps',
      recap: {
        keyMoves: [
          'Stalemate: no legal move and not in check. It is a draw.',
          'A lone knight or bishop can’t mate, and two knights can’t force it.',
        ],
        plan: ['Before every move near a lone king, check it will still have a square, or be in check.'],
        avoid: [
          'Taking the last square away from a king that is not in check.',
          'Promoting to a queen when that stalemates: a rook may win instead.',
        ],
      },
    },
    {
      id: 'test-mates',
      title: 'Test: the mates',
      summary:
        'Twelve positions from the first part of the course: the ladder, the queen and rook mates, stalemate.',
      test: { endings: ['ladder', 'queen-mate', 'rook-mate', 'stalemate-traps'], positions: 12 },
    },
    {
      id: 'square',
      title: 'The square of the pawn',
      summary: 'Can the king catch the pawn? Count it with the square.',
      pgn: square,
      side: 'black',
      practice: 'square',
      recap: {
        keyMoves: [
          'The square: from the pawn to its queening square, and as far again towards your king.',
          'A pawn on its first square counts from one square further, because of its double step.',
        ],
        plan: [
          'If your king can step into the square on its move, it catches the pawn: step in, and follow it.',
        ],
        avoid: ['Getting closer to the pawn but staying outside the square.'],
      },
    },
    {
      id: 'opposition',
      title: 'The opposition',
      summary: 'Kings facing each other: whoever does not have to move wins the standoff.',
      pgn: opposition,
      side: 'black',
      practice: 'opposition',
      recap: {
        keyMoves: [
          'The opposition: kings facing each other with one square between. The side to move must give way.',
        ],
        plan: [
          'Defending king and pawn: stay in front of the pawn and face the king.',
          'When the pawn steps forward, step straight back, ready to face the king again.',
        ],
        avoid: ['Stepping to the side, which lets the king through next to its pawn.'],
      },
    },
    {
      id: 'key-squares',
      title: 'Key squares',
      summary:
        'Put your king on a key square in front of the pawn, and the pawn promotes whoever is to move.',
      pgn: keySquares,
      practice: 'key-squares',
      recap: {
        keyMoves: [
          'For a pawn on its second to fourth rank, the key squares are the three squares two ranks in front of it.',
        ],
        plan: [
          'Lead with the king: get it onto a key square, then let the pawn follow.',
          'If the kings face each other and it is your move, a spare pawn move hands the move back.',
        ],
        avoid: ['Pushing the pawn before your king is in front of it.'],
      },
    },
    {
      id: 'rook-pawn',
      title: 'The rook pawn draw',
      summary: 'Why a pawn on the a- or h-file is so often only a draw.',
      pgn: rookPawn,
      side: 'black',
      practice: 'rook-pawn',
      recap: {
        keyMoves: ['Against a rook pawn, the corner in front of it is a fortress for the lone king.'],
        plan: [
          'Head for the corner, and stay there: the most the other side can do is stalemate you.',
          'If their king is stuck in the corner, shuttle between c7 and c8 (or f7 and f8) to keep it locked in.',
        ],
        avoid: ['Letting the king out of the corner, or leaving the corner yourself.'],
      },
    },
    {
      id: 'more-pawns',
      title: 'More pawns: outside passed pawns and breakthroughs',
      summary: 'Win with a pawn far from the kings, break through a pawn chain, and the Réti study (1921).',
      pgn: morePawns,
      practice: 'more-pawns',
      recap: {
        keyMoves: [
          'An outside passed pawn pulls the enemy king away from the other pawns.',
          'Three pawns against three: push the middle pawn to break through.',
        ],
        plan: [
          'Count with the square: which pawn can the king still catch?',
          'A king can chase two things at once along a diagonal (the Réti study).',
        ],
        avoid: ['Racing with pawns without counting who promotes first.'],
      },
    },
    {
      id: 'queen-v-pawn',
      title: 'Queen against a pawn',
      summary: 'Stop the pawn with checks, bring your king, and win before it reaches the seventh rank.',
      pgn: queenVPawn,
      practice: 'queen-v-pawn',
      recap: {
        keyMoves: ['A pawn that has not reached its seventh rank loses to the queen.'],
        plan: [
          'Attack the pawn with the queen, or check the king away from it, so the king is tied to guarding it.',
          'Bring your king closer with every free move, then win the pawn.',
        ],
        avoid: ['Chasing the king with checks while your own king stays far away.'],
      },
    },
    {
      id: 'test-pawns',
      title: 'Test: king and pawn',
      summary: 'Twelve positions from the second part of the course, attacking and defending.',
      test: {
        endings: ['square', 'opposition', 'key-squares', 'rook-pawn', 'more-pawns', 'queen-v-pawn'],
        positions: 12,
      },
    },
    {
      id: 'cut-off',
      title: 'Rook against a pawn: cutting off the king',
      summary: 'Keep the enemy king away from its pawn with your rook, and win the pawn.',
      pgn: cutOff,
      practice: 'rook-v-pawn',
      recap: {
        keyMoves: ['The rook cuts the king off from its pawn, along a rank or a file.'],
        plan: [
          'Attack the pawn and cut the king off at once if you can; then walk your king over and take it.',
        ],
        avoid: ['A cut-off the king can simply walk round.'],
      },
    },
    {
      id: 'philidor',
      title: 'Philidor: the drawing defence',
      summary: 'With rook against rook and pawn, keep your rook on your third rank, then check from behind.',
      pgn: philidor,
      side: 'black',
      practice: 'philidor',
      recap: {
        keyMoves: ['Defending king in front of the pawn, rook on its third rank: the Philidor position.'],
        plan: [
          'Wait with the rook along your third rank, so the king cannot come forward.',
          'When the pawn steps onto that rank, drop the rook to the far end and check from behind.',
        ],
        avoid: ['Leaving the third rank too early, or checking from close by, where the king can shelter.'],
      },
    },
    {
      id: 'lucena',
      title: 'Lucena: building a bridge',
      summary: 'Cut off the king, bring your rook to the fourth rank and promote behind the bridge.',
      pgn: lucena,
      practice: 'lucena',
      recap: {
        keyMoves: [
          'Pawn on the seventh, your king in front of it, the other king cut off: the Lucena position.',
        ],
        plan: [
          'Push the king one more file away, bring your rook to the fourth rank, then walk your king out.',
          'When the checks come, block with your rook: the bridge.',
        ],
        avoid: ['Walking out before the rook is on the fourth rank: the checks never end.'],
      },
    },
    {
      id: 'rook-rules',
      title: 'Rook ending rules',
      summary: 'The active rook, the rook behind the passed pawn, and the rook on the seventh rank.',
      pgn: rookRules,
      practice: 'rook-behind',
      recap: {
        keyMoves: ['Rooks belong behind passed pawns, yours and the other side’s.'],
        plan: [
          'Keep your rook active: attacking, cutting the king off, or on the seventh rank.',
          'A rook on the seventh attacks pawns from the side and shuts the king in.',
        ],
        avoid: ['A rook in front of its own passed pawn, or one tied to passive defence.'],
      },
    },
    {
      id: 'test-rooks',
      title: 'Test: rook endings',
      summary:
        'Twelve positions from the third part of the course: rook against pawn, Philidor, Lucena and the rules.',
      test: { endings: ['rook-v-pawn', 'philidor', 'lucena', 'rook-behind'], positions: 12 },
    },
    {
      id: 'final-test',
      title: 'Final test',
      summary: 'Twenty-eight positions from the whole course, mixed.',
      test: {
        endings: [
          'ladder',
          'queen-mate',
          'rook-mate',
          'stalemate-traps',
          'square',
          'opposition',
          'key-squares',
          'rook-pawn',
          'more-pawns',
          'queen-v-pawn',
          'rook-v-pawn',
          'philidor',
          'lucena',
          'rook-behind',
        ],
        positions: 28,
      },
    },
  ],
}
