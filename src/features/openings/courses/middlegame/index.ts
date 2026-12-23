import type { Course } from '../../course'
import activePieces from './active-pieces.pgn?raw'
import blunderCheck from './blunder-check.pgn?raw'
import calculate from './calculate.pgn?raw'
import candidates from './candidates.pgn?raw'
import castledKing from './castled-king.pgn?raw'
import defendAttack from './defend-attack.pgn?raw'
import deflection from './deflection.pgn?raw'
import discovered from './discovered.pgn?raw'
import forks from './forks.pgn?raw'
import inBetween from './in-between.pgn?raw'
import introduction from './introduction.pgn?raw'
import kingCentre from './king-centre.pgn?raw'
import makingPlan from './making-plan.pgn?raw'
import matingPatterns from './mating-patterns.pgn?raw'
import openFiles from './open-files.pgn?raw'
import outposts from './outposts.pgn?raw'
import pins from './pins.pgn?raw'
import realAttack from './real-attack.pgn?raw'
import realDefence from './real-defence.pgn?raw'
import realPlans from './real-plans.pgn?raw'
import realTactics from './real-tactics.pgn?raw'
import realThink from './real-think.pgn?raw'
import removeDefender from './remove-defender.pgn?raw'
import sacrifices from './sacrifices.pgn?raw'
import saveLost from './save-lost.pgn?raw'
import scan from './scan.pgn?raw'
import skewers from './skewers.pgn?raw'
import solving from './solving.pgn?raw'
import stopTactics from './stop-tactics.pgn?raw'
import trapped from './trapped.pgn?raw'
import weakPawns from './weak-pawns.pgn?raw'

/**
 * Middlegame: Foundation (docs/plans/middlegame-course.md): how to think, calculate and play the
 * middle of the game, for players rated about 800–1400, in five parts. Each lesson states a rule
 * and who taught it, works through examples and ends with a master game; puzzles or "find the
 * move" exercises follow. The ideas are the masters'; every word is ours, and every claim was
 * checked with Stockfish.
 */

/** The moves of a play-out from a lesson's position. */
const PLAYOUT_MOVES = 10

export const middlegameFoundation: Course = {
  id: 'middlegame-foundation',
  title: 'Middlegame: Foundation',
  category: 'middlegame',
  kind: 'lessons',
  side: 'white',
  recapHeadings: { keyMoves: 'The rule', plan: 'Why', avoid: 'Watch out' },
  level: { min: 800, max: 1400 },
  tagline: 'How to think, spot tactics, make a plan, attack the king and defend your own',
  description:
    'For players rated about 800 to 1400. Viktor teaches what to do once the opening is over, in five parts: how ' +
    'to think, tactics, plans, attack and defence. Each lesson gives you one rule, shows it at work and ends with ' +
    'a master game or a real game, and then you practise on puzzles and real positions.',
  glossary: [
    { term: 'Scan', meaning: 'A quick look at all checks, captures and threats, for both sides.' },
    { term: 'Check', meaning: 'A direct attack on the king. It must be answered at once.' },
    { term: 'Capture', meaning: 'Taking one of the opponent’s pieces or pawns.' },
    { term: 'Threat', meaning: 'A move that says: next move I win something, or give mate.' },
    { term: 'Forcing move', meaning: 'A check, capture or threat: a move the opponent must answer.' },
    { term: 'Loose', meaning: 'A piece that nothing of its own guards.' },
    {
      term: 'Hanging',
      meaning: 'A piece the opponent can win: attacked and not guarded, or attacked by something cheaper.',
    },
    { term: 'Candidate', meaning: 'A move worth a serious look before you choose.' },
    { term: 'Calculate', meaning: 'Work out moves in your head, for both sides, without touching a piece.' },
    { term: 'Quiet position', meaning: 'One with no checks, useful captures or big threats left.' },
    { term: 'Double check', meaning: 'Two pieces give check at once, so the king itself must move.' },
    { term: 'Pin', meaning: 'A piece that cannot move without exposing something more valuable behind it.' },
    { term: 'Fork', meaning: 'One piece attacking two at once.' },
    { term: 'Skewer', meaning: 'An attack on a big piece that must move, exposing the piece behind it.' },
    {
      term: 'Discovered attack',
      meaning: 'A piece moves away and uncovers an attack by the piece behind it.',
    },
    { term: 'Overloaded', meaning: 'A piece with two jobs, so it cannot do both.' },
    { term: 'Deflection', meaning: 'Forcing a piece away from what it guards.' },
    { term: 'Decoy', meaning: 'Luring a piece, even the king, onto a bad square.' },
    { term: 'In-between move', meaning: 'A stronger move played before an expected recapture.' },
    { term: 'Outpost', meaning: 'A square guarded by your pawn that no enemy pawn can ever attack.' },
    { term: 'Hole', meaning: 'A square that the side’s own pawns can no longer guard.' },
    { term: 'Isolated pawn', meaning: 'A pawn with no friendly pawns on the files next to it.' },
    { term: 'Doubled pawns', meaning: 'Two pawns of one colour on the same file.' },
    {
      term: 'Backward pawn',
      meaning: 'A pawn left behind its neighbours, with an attacked square in front of it.',
    },
    { term: 'Open file', meaning: 'A file with no pawns on it.' },
    { term: 'Battery', meaning: 'Two pieces lined up to attack along one line.' },
    { term: 'Greek gift', meaning: 'A bishop sacrifice on h7 (or h2), with check, against a castled king.' },
    {
      term: 'Luft',
      meaning: 'A square made for the king by moving a pawn in front of it; German for “air”.',
    },
    { term: 'Perpetual check', meaning: 'Checks that can’t be escaped, so the game is drawn.' },
    { term: 'Stalemate', meaning: 'No legal move and not in check: the game is drawn.' },
    {
      term: 'Back rank',
      meaning: 'The first rank for White, the eighth for Black, where the king often sits.',
    },
    { term: 'Back-rank mate', meaning: 'A rook or queen mates a king shut in by its own pawns.' },
  ],
  sources: [
    'The ideas are the teachers’, in our own words: Dan Heisman (the scan, the blunder check and “hope chess”), ' +
      'Alexander Kotov (candidate moves and calculation), Siegbert Tarrasch (the badly placed piece), Aron Nimzowitsch ' +
      '(outposts and open files), Wilhelm Steinitz (small weaknesses), Emanuel Lasker (plans) and Vladimir Vuković ' +
      '(attack). Further reading: Kotov’s Think Like a Grandmaster, Nimzowitsch’s My System, Vuković’s The Art of ' +
      'Attack in Chess, Renaud and Kahn’s The Art of the Checkmate, and the Steps Method.',
    'Master games, moves only, each checked against two sources and with Stockfish: Schulder v Boden (c. 1853); ' +
      'Anderssen v Dufresne (Berlin, 1852); Paulsen v Morphy (New York, 1857); Zukertort v Blackburne (London, 1883); ' +
      'Steinitz v von Bardeleben (Hastings, 1895); Levitsky v Marshall (Breslau, 1912); Bernstein v Capablanca ' +
      '(Moscow, 1914); Lasker v Capablanca (St Petersburg, 1914); Adams v Torre (New Orleans, 1920, probably ' +
      'composed); Torre v Lasker (Moscow, 1925).',
    'Mating patterns follow the names used by Lichess. Real positions from the Lichess database of January 2015 and the Lichess puzzle database (both CC0), cited ' +
      'by link. Every position was checked with Stockfish.',
  ],
  parts: [
    {
      title: 'How to think',
      chapters: ['scan', 'candidates', 'calculate', 'solving', 'real-think', 'test-think'],
    },
    {
      title: 'Tactics',
      chapters: [
        'forks',
        'pins',
        'skewers',
        'discovered',
        'remove-defender',
        'deflection',
        'trapped',
        'in-between',
        'real-tactics',
        'test-tactics',
      ],
      woodpecker: [
        'fork',
        'pin',
        'skewer',
        'discovered',
        'remove-defender',
        'deflection',
        'trapped-piece',
        'in-between',
      ],
    },
    {
      title: 'Plans',
      chapters: [
        'active-pieces',
        'outposts',
        'weak-pawns',
        'open-files',
        'making-plan',
        'real-plans',
        'test-plans',
      ],
    },
    {
      title: 'Attack',
      chapters: [
        'mating-patterns',
        'king-centre',
        'castled-king',
        'sacrifices',
        'real-attack',
        'test-attack',
      ],
      woodpecker: [
        'back-rank',
        'smothered',
        'anastasia',
        'arabian',
        'boden',
        'hook',
        'epaulette',
        'double-bishop',
        'king-in-centre',
        'castled-king',
        'weak-f7',
        'sacrifice',
      ],
    },
    {
      title: 'Defence',
      chapters: [
        'blunder-check',
        'stop-tactics',
        'defend-attack',
        'save-lost',
        'real-defence',
        'test-defence',
      ],
    },
  ],
  chapters: [
    {
      id: 'introduction',
      title: 'Introduction: after the opening',
      summary: 'What changes once the pieces are out, and a short game with all of it in.',
      pgn: introduction,
      side: 'black',
      demo: true,
    },
    {
      id: 'scan',
      title: 'Checks, captures, threats',
      summary: 'The scan to make before every move, for both sides.',
      pgn: scan,
      middlegame: { rules: ['scan'], exercises: ['scan'] },
      recap: {
        keyMoves: ['Checks, captures, threats: every move, for both sides.'],
        plan: [
          'Forcing moves leave your opponent the fewest answers, so they are the first to look at.',
          'The same three questions, asked for your opponent, show you what is coming.',
        ],
        avoid: [
          'Playing the first move you like.',
          'Taking a piece before asking what your opponent does next.',
        ],
      },
    },
    {
      id: 'candidates',
      title: 'Candidate moves',
      summary: 'Finding two or three moves worth a look, and comparing them.',
      pgn: candidates,
      side: 'black',
      middlegame: { rules: ['candidates'], exercises: ['candidates'] },
      recap: {
        keyMoves: ['Find two candidates before you choose.'],
        plan: [
          'The scan supplies the moves. Keep the best two or three, and find the best answer to each.',
          'Comparing is what catches the mistake in the move you liked first.',
        ],
        avoid: ['Trading on autopilot.', 'Playing a check just because it is a check.'],
      },
    },
    {
      id: 'calculate',
      title: 'Calculating to the end',
      summary: 'Follow a line until the position is quiet, count, and check your answer.',
      pgn: calculate,
      middlegame: { rules: ['calculate', 'check-answer'], exercises: ['calculate'] },
      recap: {
        keyMoves: [
          'Calculate until the position is quiet, then count.',
          'Check your answer before you play it.',
        ],
        plan: [
          'Follow one line to its end, then take the next.',
          'Quiet means no checks, no useful captures and no big threats.',
        ],
        avoid: [
          'Counting in the middle of a fight.',
          'Asking which piece can take, but not what it stops guarding.',
        ],
      },
    },
    {
      id: 'solving',
      title: 'How to solve puzzles',
      summary: 'The method applied to puzzles, and how to use the app’s tools.',
      pgn: solving,
      side: 'black',
      middlegame: { rules: ['check-answer'], puzzles: ['mate-in-2'] },
      recap: {
        keyMoves: ['Last move, scan, candidates, calculate, check. Then touch a piece.'],
        plan: [
          'Every puzzle begins with a mistake: ask what it allowed.',
          'Slow puzzles at your level do the most good; themes suit the days after a lesson.',
        ],
        avoid: ['Trying the first move that looks good.', 'Using a hint before you have really looked.'],
      },
    },
    {
      id: 'real-think',
      title: 'Real games: how to think',
      summary:
        'Moments from games between players rated 800 to 1400 where the scan would have found the move.',
      pgn: realThink,
      recap: {
        keyMoves: ['Checks, captures, threats: every move, for both sides.'],
        plan: ['At this level, the winning move is very often a simple forcing move.'],
        avoid: ['Moving at once because the position feels calm.'],
      },
    },
    {
      id: 'test-think',
      title: 'Test: how to think',
      summary: 'Ten fresh positions from Part 1.',
      test: { sets: ['scan-review', 'candidates-review', 'calculate-review'], positions: 10 },
    },

    {
      id: 'forks',
      title: 'Forks and double attacks',
      summary: 'One move, two targets: by the knight and every other piece.',
      pgn: forks,
      middlegame: { rules: ['two-targets'], puzzles: ['fork'] },
      recap: {
        keyMoves: ['Look for two targets with one move.'],
        plan: ['Your opponent has one move, so one of the two falls.'],
        avoid: ['Forks that land on a guarded square.'],
      },
    },
    {
      id: 'pins',
      title: 'Pins',
      summary: 'A piece that cannot move without exposing something bigger.',
      pgn: pins,
      middlegame: { rules: ['pinned-defender', 'same-line'], puzzles: ['pin'] },
      recap: {
        keyMoves: ['A pinned piece is a weak defender: attack it again.'],
        plan: ['A pinned piece guards less than it seems to.'],
        avoid: ['Leaving your king and queen on one open line.'],
      },
    },
    {
      id: 'skewers',
      title: 'Skewers',
      summary: 'The big piece must move, and the one behind it falls.',
      pgn: skewers,
      middlegame: { rules: ['same-line'], puzzles: ['skewer'] },
      recap: {
        keyMoves: ['Two pieces on one line: look for the skewer or the pin.'],
        plan: ['A check along a line wins whatever stands behind the king.'],
        avoid: ['A loose rook on the same rank as your king.'],
      },
    },
    {
      id: 'discovered',
      title: 'Discovered attacks and double check',
      summary: 'When a piece moves, what is behind it strikes.',
      pgn: discovered,
      middlegame: { rules: ['look-behind'], puzzles: ['discovered'] },
      recap: {
        keyMoves: ['When a piece moves, look at what is behind it.'],
        plan: ['The moving piece can make a second threat, often a check.'],
        avoid: ['Taking something while a discovered check is waiting.'],
      },
    },
    {
      id: 'remove-defender',
      title: 'Removing the defender and overloaded pieces',
      summary: 'Take away the guard and see what falls.',
      pgn: removeDefender,
      middlegame: { rules: ['count-defenders'], puzzles: ['remove-defender'] },
      recap: {
        keyMoves: ['Count the defenders: take one away and see what falls.'],
        plan: ['A trade can drag a guard away from its job.'],
        avoid: ['Recapturing with the piece that was guarding something else.'],
      },
    },
    {
      id: 'deflection',
      title: 'Deflection and decoy',
      summary: 'Drag a piece away from its job, or onto a bad square.',
      pgn: deflection,
      middlegame: { rules: ['count-defenders'], puzzles: ['deflection'] },
      recap: {
        keyMoves: ['Ask what each of my pieces must keep guarding.'],
        plan: ['An offer that can’t be refused pulls a guard away.'],
        avoid: ['Taking a gift without asking what your piece was guarding.'],
      },
    },
    {
      id: 'trapped',
      title: 'Trapped pieces',
      summary: 'A piece without squares can be won.',
      pgn: trapped,
      middlegame: { rules: ['no-squares'], puzzles: ['trapped-piece'] },
      recap: {
        keyMoves: ['A piece without squares can be trapped.'],
        plan: ['You don’t need a tactic: just attack the piece that can’t run.'],
        avoid: ['Queens and bishops that go pawn hunting.'],
      },
    },
    {
      id: 'in-between',
      title: 'The in-between move',
      summary: 'Before you recapture, look for something stronger.',
      pgn: inBetween,
      middlegame: { rules: ['before-recapture'], puzzles: ['in-between'] },
      recap: {
        keyMoves: ['Before you recapture, look for a stronger move.'],
        plan: ['A recapture can usually wait one move for a check or a bigger capture.'],
        avoid: ['Taking back on autopilot.'],
      },
    },
    {
      id: 'real-tactics',
      title: 'Real games: tactics',
      summary: 'Five moments where a tactic was there and the player missed it.',
      pgn: realTactics,
      recap: {
        keyMoves: ['Scan for forks, pins and discovered attacks on every move.'],
        plan: ['Real games are full of tactics nobody plays.'],
        avoid: ['Assuming a quiet-looking position has nothing in it.'],
      },
    },
    {
      id: 'test-tactics',
      title: 'Test: tactics',
      summary: 'Ten positions from Part 2.',
      test: { sets: ['tactics-test'], positions: 10 },
    },
    {
      id: 'active-pieces',
      title: 'Active pieces',
      summary: 'Good and bad pieces, and improving your worst one.',
      pgn: activePieces,
      middlegame: {
        rules: ['worst-piece'],
        exercises: ['active-pieces'],
        playout: {
          fen: '3r1rk1/5p1p/6p1/N2n1b2/P7/5B2/6PP/2R1R1K1 w - - 7 31',
          moves: PLAYOUT_MOVES,
          goal: 'Keep improving your worst piece.',
        },
      },
      recap: {
        keyMoves: ['Improve your worst piece.'],
        plan: ['One bad piece can spoil a whole position.'],
        avoid: ['Moving your best piece again while another sleeps.'],
      },
    },
    {
      id: 'outposts',
      title: 'Outposts and weak squares',
      summary: 'A strong square for a knight, and holes in the pawns.',
      pgn: outposts,
      middlegame: {
        rules: ['outposts'],
        exercises: ['outposts'],
        playout: {
          fen: '3rr1k1/5ppp/pp6/1N2Pb2/8/8/PP3PPP/2R1R1K1 w - - 0 21',
          moves: PLAYOUT_MOVES,
          goal: 'Use the outpost on d6.',
        },
      },
      recap: {
        keyMoves: ['Knights love outposts.'],
        plan: ['A knight no pawn can chase stays strong for the whole game.'],
        avoid: ['Pawn moves that leave holes around your own pieces.'],
      },
    },
    {
      id: 'weak-pawns',
      title: 'Weak pawns',
      summary: 'Isolated, doubled and backward pawns, and how to attack them.',
      pgn: weakPawns,
      middlegame: {
        rules: ['weak-pawns'],
        exercises: ['weak-pawns'],
        playout: {
          fen: '5rk1/2prn1pp/p1pb4/5p2/4N3/4B3/PPP2PPP/3RR1K1 w - - 0 19',
          moves: PLAYOUT_MOVES,
          goal: 'Go after my weak pawns.',
        },
      },
      recap: {
        keyMoves: ['Attack weak pawns; don’t make your own.'],
        plan: ['A pawn no pawn can guard ties a piece to its defence.'],
        avoid: ['Trades that double or isolate your own pawns.'],
      },
    },
    {
      id: 'open-files',
      title: 'Open files and the seventh rank',
      summary: 'Rooks on open files, and a rook behind the pawns.',
      pgn: openFiles,
      middlegame: {
        rules: ['open-files'],
        exercises: ['open-files'],
        playout: {
          fen: '3rr1k1/1q4pp/1p2pp2/p2pB3/4n1Q1/7P/PP3PP1/2R1R1K1 w - - 0 28',
          moves: PLAYOUT_MOVES,
          goal: 'Use your rooks on the open file.',
        },
      },
      recap: {
        keyMoves: ['Rooks belong on open files.'],
        plan: ['From an open file a rook reaches the seventh rank.'],
        avoid: ['Rooks left behind their own pawns.'],
      },
    },
    {
      id: 'making-plan',
      title: 'Making a plan',
      summary: 'A simple routine: weakness, best squares, improve, then break.',
      pgn: makingPlan,
      middlegame: {
        rules: ['plan-routine'],
        exercises: ['making-plan'],
        playout: {
          fen: '1r2k1nr/2p2pp1/p1Pp1q1p/8/1b6/3P1N2/P4PPP/R1BQ1RK1 w k - 1 16',
          moves: PLAYOUT_MOVES,
          goal: 'Find the weakness, improve your pieces, then break.',
        },
      },
      recap: {
        keyMoves: ['Weakness, best squares, improve, then break.'],
        plan: ['A simple plan beats moving without one.'],
        avoid: ['Breaking through before your pieces are ready.'],
      },
    },
    {
      id: 'real-plans',
      title: 'Real games: plans',
      summary: 'Five quiet moments where one good square was the whole plan.',
      pgn: realPlans,
      recap: {
        keyMoves: ['Ask which piece wants a better square.'],
        plan: ['Most plans at this level start with one rook or knight move.'],
        avoid: ['Grabbing a pawn when a piece could be improved.'],
      },
    },
    {
      id: 'test-plans',
      title: 'Test: plans',
      summary: 'Ten positions from Part 3.',
      test: { sets: ['plans-test'], positions: 10 },
    },
    {
      id: 'mating-patterns',
      title: 'Mating patterns',
      summary: 'Back rank, smothered, Anastasia, Arabian, Boden, hook, epaulette and double bishop.',
      pgn: matingPatterns,
      middlegame: {
        puzzles: [
          'back-rank',
          'smothered',
          'anastasia',
          'arabian',
          'boden',
          'hook',
          'epaulette',
          'double-bishop',
        ],
        playout: {
          fen: 'r1b2rk1/pp3pp1/2p1pb1p/7q/3P1Q2/1P1PBNR1/P2K1P1P/7R w - - 4 18',
          moves: PLAYOUT_MOVES,
          goal: 'Go for my king.',
        },
      },
      recap: {
        keyMoves: ['Learn the shapes, and you’ll see the mates coming.'],
        plan: ['Most mates are old patterns in new positions.'],
        avoid: ['A king with no escape square of its own.'],
      },
    },
    {
      id: 'king-centre',
      title: 'The king in the centre',
      summary: 'Opening lines against a king that hasn’t castled.',
      pgn: kingCentre,
      middlegame: {
        puzzles: ['king-in-centre'],
        playout: {
          fen: 'r2q1rk1/b1p2pp1/1p6/pP1n1bN1/P1B2Q2/N1PP3P/5P2/R3K2R w KQ - 0 21',
          moves: PLAYOUT_MOVES,
          goal: 'Keep the attack going.',
        },
      },
      recap: {
        keyMoves: ['Open lines against a king in the centre.'],
        plan: ['Every open file and diagonal leads to it.'],
        avoid: ['Closing the position when the king has nowhere to hide.'],
      },
    },
    {
      id: 'castled-king',
      title: 'Attacking the castled king',
      summary: 'Counting attackers and defenders, and the weak h7, g7 and f7 squares.',
      pgn: castledKing,
      middlegame: {
        rules: ['count-attackers'],
        puzzles: ['castled-king', 'weak-f7'],
        playout: {
          fen: 'r4rk1/6p1/pq2p1np/2p2p1N/R2pPPQb/3P3P/2P3P1/1N3RK1 w - - 0 27',
          moves: PLAYOUT_MOVES,
          goal: 'Bring your pieces to my king.',
        },
      },
      recap: {
        keyMoves: ['Count attackers and defenders around the king.'],
        plan: ['An attack needs more attackers than there are defenders.'],
        avoid: ['Attacking with one piece while the rest stay home.'],
      },
    },
    {
      id: 'sacrifices',
      title: 'Sacrifices',
      summary: 'The Greek gift, and simple sacrifices that open the king.',
      pgn: sacrifices,
      side: 'black',
      middlegame: {
        rules: ['sacrifice-pays'],
        puzzles: ['sacrifice'],
        playout: {
          fen: 'r4rk1/pp1q1ppp/2pb1n2/3p4/7n/2QBP3/PPPN1P1P/R1B3RK w - - 8 14',
          moves: PLAYOUT_MOVES,
          goal: 'Make your attack pay.',
        },
      },
      recap: {
        keyMoves: ['A sacrifice must open the king or win something back.'],
        plan: ['Say what you get before you give anything.'],
        avoid: ['Sacrificing because it feels brave.'],
      },
    },
    {
      id: 'real-attack',
      title: 'Real games: attack',
      summary: 'Four moments where a king could have been caught.',
      pgn: realAttack,
      recap: {
        keyMoves: ['Look for what is pinned to the king.'],
        plan: ['A pinned guard is no guard.'],
        avoid: ['Slow moves when the king is exposed.'],
      },
    },
    {
      id: 'test-attack',
      title: 'Test: attack',
      summary: 'Ten positions from Part 4.',
      test: { sets: ['attack-test'], positions: 10 },
    },
    {
      id: 'blunder-check',
      title: 'The blunder check',
      summary: 'What does their last move want? And what does yours allow?',
      pgn: blunderCheck,
      middlegame: {
        rules: ['last-move'],
        exercises: ['defence-material'],
        playout: {
          fen: 'r1bq4/ppp2p1k/3p1p1p/4p3/1PBnP3/1Q1P3P/PP3Pr1/RN2K1NR w KQ - 2 14',
          moves: PLAYOUT_MOVES,
          goal: 'Check every move before you play it.',
        },
      },
      recap: {
        keyMoves: ['What does their last move want?'],
        plan: ['Then ask what your own move allows.'],
        avoid: ['“Hope chess”: moving and hoping nothing is wrong.'],
      },
    },
    {
      id: 'stop-tactics',
      title: 'Stopping tactics',
      summary: 'Defending against forks, pins and mate threats; giving the king air.',
      pgn: stopTactics,
      middlegame: {
        rules: ['king-air'],
        exercises: ['defence-fork', 'defence-pin', 'defence-mate', 'king-air'],
        playout: {
          fen: '1r4k1/5ppp/3Np3/r3P3/8/P7/1n3PPP/1K1R3R w - - 0 26',
          moves: PLAYOUT_MOVES,
          goal: 'Don’t let my tactics land.',
        },
      },
      recap: {
        keyMoves: ['Give your king air before the back rank bites.'],
        plan: ['Move the target, guard it, block the line or take the attacker.'],
        avoid: ['Answering only the threat you noticed first.'],
      },
    },
    {
      id: 'defend-attack',
      title: 'Defending an attack',
      summary: 'Trade the attacker, chase invaders away, and hit back instead of waiting.',
      pgn: defendAttack,
      middlegame: {
        rules: ['trade-attacker'],
        exercises: ['defend-attack'],
        playout: {
          fen: '2q2rk1/p1p3p1/3pR3/p2P2B1/2P3Q1/P1b5/2P3KP/2r5 w - - 8 26',
          moves: PLAYOUT_MOVES,
          goal: 'Survive the attack.',
        },
      },
      recap: {
        keyMoves: ['Trade the attacker, not the defender.'],
        plan: ['Each attacker that goes makes the rest weaker.'],
        avoid: ['Waiting passively for the blow to land.'],
      },
    },
    {
      id: 'save-lost',
      title: 'Saving lost positions',
      summary: 'Perpetual check, stalemate tricks, and not giving up.',
      pgn: saveLost,
      middlegame: {
        rules: ['never-resign'],
        exercises: ['save-lost'],
        playout: {
          fen: '1r6/b4k2/p3NN2/Pp2p3/6P1/5q2/5P2/3RK3 w - - 10 40',
          moves: PLAYOUT_MOVES,
          goal: 'Find a way to stay in the game.',
        },
      },
      recap: {
        keyMoves: ['A lost position is not a lost game: look for checks and stalemate.'],
        plan: ['Your opponent relaxes when winning.'],
        avoid: ['Giving up inside before the game is over.'],
      },
    },
    {
      id: 'real-defence',
      title: 'Real games: defence',
      summary: 'Five moments where one move would have held.',
      pgn: realDefence,
      recap: {
        keyMoves: ['Ask what my last move wants.'],
        plan: ['Most lost games turn on one unanswered threat.'],
        avoid: ['Moving the attacked piece to the first square you see.'],
      },
    },
    {
      id: 'test-defence',
      title: 'Test: defence',
      summary: 'Ten positions from Part 5.',
      test: { sets: ['defence-test', 'defend-attack', 'save-lost'], positions: 10 },
    },
    {
      id: 'test-final',
      title: 'Final test',
      summary: 'Twenty-five positions from the whole course.',
      test: {
        sets: [
          'scan-review',
          'candidates-review',
          'calculate-review',
          'tactics-test',
          'plans-test',
          'attack-test',
          'defence-test',
          'save-lost',
        ],
        positions: 25,
      },
    },
  ],
}
