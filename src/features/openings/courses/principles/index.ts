import type { Course } from '../../course'
import bend from './bend.pgn?raw'
import castle from './castle.pgn?raw'
import centre from './centre.pgn?raw'
import develop from './develop.pgn?raw'
import f7 from './f7.pgn?raw'
import hanging from './hanging.pgn?raw'
import introduction from './introduction.pgn?raw'
import miniatures from './miniatures.pgn?raw'
import pawns from './pawns.pgn?raw'
import punish from './punish.pgn?raw'
import queen from './queen.pgn?raw'
import realGames from './real-games.pgn?raw'
import rooks from './rooks.pgn?raw'
import tempo from './tempo.pgn?raw'
import tour from './tour.pgn?raw'
import traps from './traps.pgn?raw'

/**
 * Opening Principles: Foundation (docs/plans/opening-principles-course.md): how to start a game
 * well, for players rated about 400–1200. Each lesson states a rule and who taught it, shows it
 * at work, and ends with a master game or a real game at the player's level; exercises from real
 * games and a play-out against Maia follow. The principles are the masters'; every word is ours,
 * and every claim was checked with Stockfish.
 */
export const openingPrinciples: Course = {
  id: 'opening-principles',
  title: 'Opening Principles: Foundation',
  category: 'openings',
  kind: 'lessons',
  side: 'white',
  recapHeadings: { keyMoves: 'The rule', plan: 'Why', avoid: 'Watch out' },
  boardAids: ['centre', 'danger', 'development'],
  level: { min: 400, max: 1200 },
  tagline: 'How to start a game well: the centre, development, a safe king, and the traps to avoid',
  description:
    'For players rated about 400 to 1200. Viktor teaches the rules every strong player follows in the first dozen ' +
    'moves, why they work, the traps that punish breaking them, and when a rule may bend. Each lesson is followed ' +
    'by exercises from real games and by the first twelve moves against Maia at your level, with a test after each ' +
    'part. No lines to memorise: the Vienna Game course is the next step for that.',
  glossary: [
    {
      term: 'Centre',
      meaning: 'The squares d4, e4, d5 and e5. The wider centre is the sixteen squares from c3 to f6.',
    },
    { term: 'Develop', meaning: 'Bring a knight or bishop off its starting square into play.' },
    {
      term: 'Castle',
      meaning: 'Move the king two squares towards a rook, and the rook jumps over it: one move.',
    },
    {
      term: 'Castle queenside',
      meaning:
        'Castling towards the rook on the a-file: the king goes to c1 (or c8), the rook to d1 (or d8).',
    },
    { term: 'Tempo', meaning: 'One move of time. Moving a piece twice gives a tempo away.' },
    {
      term: 'With tempo',
      meaning: 'A move that develops and makes a threat, so the opponent must answer it.',
    },
    { term: 'Loose', meaning: 'A piece that nothing of its own guards.' },
    {
      term: 'Hanging',
      meaning: 'A piece the opponent can win: attacked and not guarded, or attacked by something cheaper.',
    },
    { term: 'Pin', meaning: 'A piece that cannot move without exposing a more valuable piece behind it.' },
    { term: 'Fork', meaning: 'One piece attacking two at once.' },
    { term: 'Discovered check', meaning: 'Moving one piece out of the way so that another gives check.' },
    { term: 'Gambit', meaning: 'An opening that offers a pawn, or more, for time and development.' },
    { term: 'Fianchetto', meaning: 'A bishop placed on b2 or g2 (b7 or g7), aiming down the long diagonal.' },
    {
      term: 'Connected rooks',
      meaning: 'Both rooks on the back rank with nothing between them: the opening is over.',
    },
    { term: 'Miniature', meaning: 'A short game, usually 25 moves or fewer.' },
  ],
  sources: [
    'The rules are the masters’, in our own words: Emanuel Lasker, Common Sense in Chess (1896); Wilhelm Steinitz, ' +
      'The Modern Chess Instructor (1889); José Raúl Capablanca, Chess Fundamentals (1921); with further reading in ' +
      'Edward Lasker, Chess Strategy (1915), and Irving Chernev, Logical Chess: Move by Move (1957).',
    'Master games, moves only, each checked against two sources: Greco v NN (c. 1620); Légal v Saint Brie (Paris, ' +
      'c. 1750); Anderssen v Kieseritzky (London, 1851); Morphy v the Duke of Brunswick and Count Isouard (Paris, ' +
      '1858); Teed v Delmar (New York, 1896); Réti v Tartakower (Vienna, 1910); E. Lasker v Thomas (London, 1912); ' +
      'Gibaud v Lazard (Paris, 1924); Canal v NN (Budapest, 1934); Fischer v Fine (New York, 1963).',
    'Real games, trap counts and exercises from the Lichess database of January 2015 and the Lichess puzzle ' +
      'database (both CC0), cited by link. Every position was checked with Stockfish.',
  ],
  parts: [
    { title: 'The three jobs', chapters: ['centre', 'develop', 'castle', 'test-jobs'] },
    { title: 'Saving time', chapters: ['tempo', 'queen', 'pawns', 'rooks', 'test-time'] },
    {
      title: 'Danger and traps',
      chapters: ['f7', 'hanging', 'traps', 'punish', 'bend', 'real-games', 'test-danger'],
    },
    { title: 'The principles in play', chapters: ['miniatures', 'tour'] },
  ],
  chapters: [
    {
      id: 'introduction',
      title: 'Introduction: the three jobs',
      summary: 'The centre, development and a safe king: a short game where one side follows the rules.',
      pgn: introduction,
      demo: true,
    },
    {
      id: 'centre',
      title: 'The centre',
      summary: 'Put a pawn in the centre and aim your pieces at it.',
      pgn: centre,
      principles: { rules: ['centre-pawn', 'aim-centre'], exercises: 'centre' },
      recap: {
        keyMoves: [
          'Put a pawn in the centre: e4 or d4 (e5 or d5 as Black).',
          'Aim your pieces at the centre.',
        ],
        plan: [
          'Pieces in the centre reach more squares, and centre pawns open lines for the bishops and queen.',
        ],
        avoid: [
          'Edge pawns that leave the centre empty.',
          'Grabbing a pawn that pulls yours away from the centre.',
        ],
      },
    },
    {
      id: 'develop',
      title: 'Develop',
      summary: 'Knights and bishops out, towards the centre. A knight on the rim is dim.',
      pgn: develop,
      principles: { rules: ['develop'], exercises: 'develop' },
      recap: {
        keyMoves: ['Knights out, then bishops, towards the centre.'],
        plan: ['Every piece out is another piece in the fight; the side with more pieces out attacks first.'],
        avoid: ['Knights on the edge, where they reach half the squares.'],
      },
    },
    {
      id: 'castle',
      title: 'Castle',
      summary: 'A safe king: when to castle, and leaving the pawns in front of it alone.',
      pgn: castle,
      principles: { rules: ['castle'], exercises: 'castle' },
      recap: {
        keyMoves: ['Castle early, usually kingside, once the knight and bishop are out.'],
        plan: ['A castled king hides behind its pawns, and the rook moves towards the centre.'],
        avoid: [
          'Leaving the king in the middle when the centre opens.',
          'Pushing the pawns in front of your castled king.',
        ],
      },
    },
    {
      id: 'test-jobs',
      title: 'Test: the three jobs',
      summary: 'Ten positions from Part 1: the centre, development and castling.',
      test: { rules: ['centre-pawn', 'aim-centre', 'develop', 'castle'], positions: 10 },
    },
    {
      id: 'tempo',
      title: 'One move per piece',
      summary: 'What a tempo is, and why moving a piece twice gives your opponent a free move.',
      pgn: tempo,
      principles: { rules: ['one-move-per-piece'], exercises: 'tempo' },
      recap: {
        keyMoves: ['Move each piece once before you move one twice.'],
        plan: ['Every move should bring a new piece into play; a second move with the same piece is a gift.'],
        avoid: [
          'Jumping one knight around while the others stay home. Moving again is fine when chased or capturing.',
        ],
      },
    },
    {
      id: 'queen',
      title: 'The queen stays home',
      summary: 'Why an early queen gets chased, and how to chase your opponent’s while developing.',
      pgn: queen,
      principles: { rules: ['queen-home'], exercises: 'queen', ruleBreaker: true },
      recap: {
        keyMoves: ['Keep your queen at home until your knights and bishops are out.'],
        plan: ['Against an early queen, develop with tempo: each piece that comes out attacks her.'],
        avoid: ['Queen sorties that win a pawn but lose three moves.'],
      },
    },
    {
      id: 'pawns',
      title: 'Few pawn moves',
      summary: 'The centre pawns are enough; edge pawns waste time, and the f-pawn opens the king.',
      pgn: pawns,
      principles: { rules: ['few-pawns', 'f-pawn'], exercises: 'pawns' },
      recap: {
        keyMoves: ['Move only the pawns you need.', 'Leave the f-pawn alone.'],
        plan: ['Two centre pawns open the way for your pieces; pawns can never move back.'],
        avoid: ['Pushing the f- and g-pawns: Fool’s mate.', 'Rooks lifted early through edge pawns.'],
      },
    },
    {
      id: 'rooks',
      title: 'Connect the rooks: when the opening is over',
      summary: 'Rooks to the centre, and the full checklist before every move.',
      pgn: rooks,
      principles: { rules: ['connect-rooks'], exercises: 'rooks' },
      recap: {
        keyMoves: ['Connect your rooks: then the opening is over.'],
        plan: [
          'Before every move: is anything loose? What does my opponent threaten? Can I develop? Can I castle?',
        ],
        avoid: ['Forgetting the bishop on c1 or f1: the rooks connect only when every minor piece is out.'],
      },
    },
    {
      id: 'test-time',
      title: 'Test: saving time',
      summary: 'Ten positions from Part 2: tempo, the queen, pawn moves and connecting the rooks.',
      test: {
        rules: ['one-move-per-piece', 'queen-home', 'few-pawns', 'f-pawn', 'connect-rooks'],
        positions: 10,
      },
    },
    {
      id: 'f7',
      title: 'The weak f7 square',
      summary: 'Scholar’s mate and its cousins, and how to defend as Black.',
      pgn: f7,
      side: 'black',
      principles: { rules: ['guard-f7'], exercises: 'f7' },
      recap: {
        keyMoves: ['Guard f7 (or f2).'],
        plan: [
          'Block the queen’s line with a pawn or a developing piece, then punish her for coming out early.',
        ],
        avoid: [
          'Knight to f6 while queen and bishop both see f7 unblocked.',
          'Taking back on d5 with the knight in the Two Knights.',
        ],
      },
    },
    {
      id: 'hanging',
      title: 'Hanging pieces',
      summary: 'Counting attackers and defenders, and the question “is anything loose?”.',
      pgn: hanging,
      principles: { rules: ['loose'], exercises: 'hanging' },
      recap: {
        keyMoves: ['Before every move: what is loose, and what does my opponent threaten?'],
        plan: ['Count attackers and defenders. More attackers than defenders, and the piece can be won.'],
        avoid: ['Pieces that nothing guards: loose pieces drop off.'],
      },
    },
    {
      id: 'traps',
      title: 'Classic traps and how to avoid them',
      summary: 'The traps players at your level really fall into, from both sides.',
      pgn: traps,
      principles: { rules: ['why-free'], exercises: 'traps' },
      recap: {
        keyMoves: ['When something looks free, ask why.'],
        plan: ['Before taking a gift, look at your opponent’s checks, captures and threats after it.'],
        avoid: [
          'The Blackburne Shilling, Noah’s Ark and the Fishing Pole: three gifts that cost you.',
          'Copying your opponent in the Petrov: knight takes e4 too early.',
        ],
      },
    },
    {
      id: 'punish',
      title: 'When your opponent breaks the rules',
      summary: 'Punishing an early queen or an odd opening by developing with tempo.',
      pgn: punish,
      principles: { rules: ['punish'], exercises: 'punish', ruleBreaker: true },
      recap: {
        keyMoves: ['Punish rule-breakers by developing with tempo.'],
        plan: ['Against odd openings, just follow the rules: the odd move becomes a wasted move.'],
        avoid: ['Grabbing material with a trick when a developing move with a threat is stronger.'],
      },
    },
    {
      id: 'bend',
      title: 'When the rules bend',
      summary: 'Safe material beats a rule, punishing a mistake beats any rule, and what a gambit is.',
      pgn: bend,
      side: 'black',
      principles: { rules: ['safe-material'], exercises: 'bend', ruleBreaker: true },
      recap: {
        keyMoves: ['Safe material beats a rule.'],
        plan: ['A gambit gives material for time; when the time runs out, material counts again.'],
        avoid: ['Material that only looks safe: check what your opponent can do after you take.'],
      },
    },
    {
      id: 'real-games',
      title: 'Real games: how players at your level go wrong',
      summary: 'Five moments from real games between players rated 800 to 1300.',
      pgn: realGames,
      principles: { rules: ['loose'], exercises: 'real-games' },
      recap: {
        keyMoves: ['Look at what’s loose, develop with tempo, castle before the centre opens.'],
        plan: ['Most games at this level are decided by a loose piece or a missed threat, not a deep plan.'],
        avoid: ['Moving the queen again when a developing move would answer the threat.'],
      },
    },
    {
      id: 'test-danger',
      title: 'Test: danger and traps',
      summary: 'Ten positions from Part 3: f7, loose pieces, traps, punishing and safe material.',
      test: { rules: ['guard-f7', 'loose', 'why-free', 'punish', 'safe-material'], positions: 10 },
    },
    {
      id: 'miniatures',
      title: 'Master miniatures',
      summary: 'Three famous short games, each lost by a player who broke an opening rule.',
      pgn: miniatures,
    },
    {
      id: 'tour',
      title: 'A tour of the openings',
      summary: 'What the main openings look like, how each follows the rules, and where to go next.',
      pgn: tour,
      demo: true,
    },
    {
      id: 'test-final',
      title: 'Final test',
      summary: 'Twenty-five positions from the whole course.',
      test: {
        rules: [
          'centre-pawn',
          'aim-centre',
          'develop',
          'castle',
          'one-move-per-piece',
          'queen-home',
          'few-pawns',
          'f-pawn',
          'connect-rooks',
          'guard-f7',
          'loose',
          'why-free',
          'punish',
          'safe-material',
        ],
        positions: 25,
      },
    },
  ],
}
