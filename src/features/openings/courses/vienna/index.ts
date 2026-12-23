import type { Course } from '../../course'
import { draftsFrom } from '../drafts'
import alekhine from './alekhine.pgn?raw'
import bb4 from './bb4.pgn?raw'
import bc5 from './bc5.pgn?raw'
import caroKannDxe4 from './caro-kann-dxe4.pgn?raw'
import c6 from './c6.pgn?raw'
import caroKannOther from './caro-kann-other.pgn?raw'
import d6 from './d6.pgn?raw'
import frenchBb4 from './french-bb4.pgn?raw'
import frenchNf6 from './french-nf6.pgn?raw'
import frenchOther from './french-other.pgn?raw'
import gambitD5 from './gambit-d5.pgn?raw'
import introduction from './introduction.pgn?raw'
import modelGamesE5 from './model-games-e5.pgn?raw'
import modelGamesOther from './model-games-other.pgn?raw'
import modern from './modern.pgn?raw'
import gambitD6 from './gambit-d6.pgn?raw'
import gambitNc6 from './gambit-nc6.pgn?raw'
import gambitNg8 from './gambit-ng8.pgn?raw'
import gambitQe7 from './gambit-qe7.pgn?raw'
import nc6Bc5 from './nc6-bc5.pgn?raw'
import nc6Other from './nc6-other.pgn?raw'
import nimzowitsch from './nimzowitsch.pgn?raw'
import pirc from './pirc.pgn?raw'
import scandinavianChecks from './scandinavian-checks.pgn?raw'
import scandinavianNf6 from './scandinavian-nf6.pgn?raw'
import scandinavianQa5 from './scandinavian-qa5.pgn?raw'
import sicilianNc6 from './sicilian-nc6.pgn?raw'
import sicilianOther from './sicilian-other.pgn?raw'
import traps from './traps.pgn?raw'
import { VIENNA_TREES } from './trees'

/**
 * The Vienna Game: a full White repertoire after 1.e4 (docs/plans/vienna-course.md). Lines
 * come only from Lichess statistics and the engine (see ./trees.ts), the text is the
 * project's own.
 */

/**
 * Trees built by `npm run build:tree`, found by file name, so a tree not built yet is simply
 * absent. The env check is inlined so shared builds drop the drafts altogether.
 */
const drafts =
  import.meta.env.VITE_SHARED_BUILD === 'true'
    ? []
    : draftsFrom(
        VIENNA_TREES,
        import.meta.glob<string>('./drafts/*.pgn', { query: '?raw', import: 'default' }),
        import.meta.glob<unknown>('./drafts/*.provenance.json', { import: 'default' }),
      )

/** The chapters against 1...e5, which its model games and test follow. */
const E5_CHAPTERS = [
  'gambit-ng8',
  'gambit-qe7',
  'gambit-d6',
  'gambit-nc6',
  'gambit-d5',
  'nc6-bc5',
  'nc6-other',
  'bc5',
  'd6',
  'bb4',
  'c6',
] as const

/** The chapters against the other defences, and the traps from both parts. */
const OTHER_CHAPTERS = [
  'sicilian-nc6',
  'sicilian-other',
  'french-nf6',
  'french-bb4',
  'french-other',
  'caro-kann-dxe4',
  'caro-kann-other',
  'scandinavian-qa5',
  'scandinavian-checks',
  'scandinavian-nf6',
  'pirc',
  'modern',
  'alekhine',
  'nimzowitsch',
  'traps',
] as const

export const viennaCourse: Course = {
  id: 'vienna',
  title: 'The Vienna Game',
  category: 'openings',
  kind: 'repertoire',
  side: 'white',
  level: { min: 1200, max: 2000 },
  tagline: '1.e4 with Nc3 and f4: the Vienna Gambit, and the same spirit against every defence',
  description:
    'A complete White repertoire after 1.e4. Against 1...e5 you play the Vienna and its gambit, 3.f4; against ' +
    'the Sicilian, French, Caro-Kann and the rest, set-ups in the same spirit. Every line is chosen from what ' +
    'club players really play on Lichess and checked with Stockfish.',
  parts: [
    {
      title: 'The Vienna Gambit',
      chapters: ['gambit-ng8', 'gambit-qe7', 'gambit-d6', 'gambit-nc6', 'gambit-d5'],
    },
    {
      title: 'Other replies to 1...e5',
      chapters: ['nc6-bc5', 'nc6-other', 'bc5', 'd6', 'bb4', 'c6', 'model-games-e5', 'test-e5'],
    },
    {
      title: 'Sicilian and French',
      chapters: ['sicilian-nc6', 'sicilian-other', 'french-nf6', 'french-bb4', 'french-other'],
    },
    {
      title: 'Caro-Kann and Scandinavian',
      chapters: [
        'caro-kann-dxe4',
        'caro-kann-other',
        'scandinavian-qa5',
        'scandinavian-checks',
        'scandinavian-nf6',
      ],
    },
    {
      title: 'Other defences',
      chapters: ['pirc', 'modern', 'alekhine', 'nimzowitsch', 'traps', 'model-games-other', 'test-other'],
    },
  ],
  chapters: [
    {
      id: 'introduction',
      title: 'Introduction',
      summary: 'A tour of the whole repertoire: knight to c3, often pawn to f4, against every defence.',
      pgn: introduction,
      recap: {
        keyMoves: [
          'Against 1...e5: knight to c3, then the gambit pawn to f4 (bishop to c4 against 2...Nc6).',
          'Against the Sicilian, Caro-Kann, Scandinavian and French: knight to c3 again.',
        ],
        plan: ['Develop quickly, use the f-file, and watch for the traps around f7.'],
        avoid: ['Learning long lists of moves by heart: learn the plans, and let daily review do the rest.'],
      },
    },
    {
      id: 'gambit-ng8',
      title: 'Vienna Gambit accepted: 4...Ng8',
      summary:
        'Black takes the pawn and retreats the knight home; you take the centre and win the pawn back.',
      pgn: gambitNg8,
      recap: {
        keyMoves: [
          'After I take on f4, push your pawn to e5 and send my knight home.',
          'Knight to f3 before pawn to d4, so my queen can’t check from h4.',
        ],
        plan: [
          'Win back f4 with your bishop, castle, and aim at f7. Pin my e5 pawn or knight with your queen on e2.',
        ],
        avoid: [
          'Pawn to d4 before knight to f3: my queen checks from h4.',
          'Taking on e5 with your d-pawn when it lets me trade queens.',
        ],
      },
    },
    {
      id: 'gambit-qe7',
      title: 'Vienna Gambit accepted: 4...Qe7 and the knight blunders',
      summary: 'Black pins your e5 pawn, or puts the knight on a square where it is lost.',
      pgn: gambitQe7,
      recap: {
        keyMoves: [
          'Against my queen to e7, block with your queen on e2, then knight to f3.',
          'If my knight lands on g4, h5, d5 or e4, take it.',
        ],
        plan: [
          'Knight to d5 hits my queen. Then look for knight takes c7, and pawn takes d6 with a discovered check.',
        ],
        avoid: [
          'Blocking my queen check from h4 with your g-pawn while my pawn stands on f4: it takes on g3.',
          'Pushing your d-pawn before the knight jump: it lets me off the hook.',
        ],
      },
    },
    {
      id: 'gambit-d6',
      title: 'Vienna Gambit: 3...d6',
      summary: 'Black holds the centre; you develop, take the centre with d4 and play on the f-file.',
      pgn: gambitD6,
      recap: {
        keyMoves: [
          'Against pawn to d6, knight to f3. Then pawn to d4, or bishop to e2 against my pin from g4.',
          'Whenever I take on f4, push your d-pawn to d4 and win the pawn back with your bishop.',
        ],
        plan: [
          'Castle, and play on the f-file. Pin my knight on c6 with your bishop on b5 when it guards e5.',
        ],
        avoid: ['Bishop to c4 after my knight to c6: my knight grabs e4 with a fork trick.'],
      },
    },
    {
      id: 'gambit-nc6',
      title: 'Vienna Gambit: 3...Nc6 and the bishop moves',
      summary: 'Black develops and lets you take on e5; your pawns chase the knights back.',
      pgn: gambitNc6,
      recap: {
        keyMoves: [
          'Take on e5, then push your d-pawn and e-pawn to chase my knights back.',
          'Against a bishop on b4, c5 or d6, take on e5 too: the bishop moves lose material.',
        ],
        plan: [
          'Develop your knight to f3, then bishop to c4 or the d5 push. Block my queen pin with a bishop or queen.',
        ],
        avoid: [
          'With my bishop on c5, never block my queen check from h4 on f2: that is checkmate.',
          'Blocking that check with your g-pawn: my queen takes your rook.',
        ],
      },
    },
    {
      id: 'gambit-d5',
      title: 'Vienna Gambit: 3...d5',
      summary:
        'Black strikes back in the centre: a sharp, level fight where you keep the e5 pawn and the f-file.',
      pgn: gambitD5,
      recap: {
        keyMoves: [
          'Against pawn to d5, take on e5. After my knight takes e4, bring your knight to f3.',
          'Against my bishop pin from g4, queen to e2 hits my knight on e4 twice.',
        ],
        plan: ['Develop fast, keep your e5 pawn, castle, and use the open f-file.'],
        avoid: [
          'Trading knights on e4: my pawn takes back and cramps your kingside.',
          'Taking my knight on g4 with your queen while my bishop on c8 guards it.',
        ],
      },
    },
    {
      id: 'nc6-bc5',
      title: '2...Nc6 3.Bc4 Bc5: the queen attack',
      summary: 'Qg4 hits g7; the knight jump to d5, the king walk to d1, and the f7 checkmates.',
      pgn: nc6Bc5,
      recap: {
        keyMoves: [
          'Against 2...Nc6, bishop to c4. Against my bishop to c5, queen to g4.',
          'After my queen defends from f6, knight to d5. If my queen grabs f2 with check, king to d1.',
        ],
        plan: ['Take my g7 pawn whenever I leave it unguarded, and keep your queen and bishop aimed at f7.'],
        avoid: [
          'Panicking after my queen check on f2: your king is safe on d1, and my queen is the one in danger.',
        ],
      },
    },
    {
      id: 'nc6-other',
      title: '2...Nc6 3.Bc4: 3...Nf6 and the rest',
      summary: 'Solid d3, a home for the bishop on a2, and the Qh5 attack against 3...Bb4.',
      pgn: nc6Other,
      recap: {
        keyMoves: [
          'Against my knight to f6, pawn to d3. Then pawn to a4, so your bishop can retreat to a2.',
          'Against my bishop pin on b4, queen to h5 hits f7.',
        ],
        plan: ['Castle, then push your f-pawn to f4 when the centre allows it.'],
        avoid: ['Letting my knight on a5 take your bishop for nothing: give it the a2 square first.'],
      },
    },
    {
      id: 'bc5',
      title: '2...Bc5',
      summary: 'Knight to f3, the fork trick on e5, and the knight jump to d5 against the early queen.',
      pgn: bc5,
      recap: {
        keyMoves: [
          'Against 2...Bc5, knight to f3. Against pawn to d6, knight to a4 to trade my bishop.',
          'If only my knight guards e5, knight takes e5: pawn to d4 forks my bishop and knight.',
        ],
        plan: ['Against my queen on f6, knight to d5 hits it and eyes c7.'],
        avoid: ['Ignoring my threats to f2: count what attacks it before you move.'],
      },
    },
    {
      id: 'd6',
      title: '2...d6',
      summary: 'Open the centre with d4, take back with the queen, and pin the knight with Bb5.',
      pgn: d6,
      recap: {
        keyMoves: [
          'Against 2...d6, push your d-pawn to d4. If I take, your queen takes back.',
          'If my knight hits your queen from c6, bishop to b5 pins it.',
        ],
        plan: ['Develop your bishops, castle on the queen’s side, and aim your rook at my weak d6 pawn.'],
        avoid: ['Missing queen takes g7 when my bishop leaves f8 early.'],
      },
    },
    {
      id: 'bb4',
      title: '2...Bb4',
      summary: 'Jump to d5 against the bishop and watch for the fork on c7.',
      pgn: bb4,
      recap: {
        keyMoves: [
          'Against my bishop to b4, knight to d5 hits it and eyes c7.',
          'Against my bishop on c5, pawn to d4, then bishop to f4 joins your knight against c7.',
        ],
        plan: ['When my bishop runs to a5, queen to g4 hits my g7 pawn, and pawn to b4 chases the bishop.'],
        avoid: ['Missing the fork on c7: check it whenever your knight stands on d5.'],
      },
    },
    {
      id: 'c6',
      title: '2...c6',
      summary: 'Open the centre with d4; the queen on d4 has nothing to fear, and many replies lose quickly.',
      pgn: c6,
      recap: {
        keyMoves: [
          'Against 2...c6, push your d-pawn to d4. If I take, your queen takes back.',
          'Against my knight to f6, push your e-pawn to e5 and kick it.',
        ],
        plan: ['When I guard e5 with a piece, hit it again with your knight or take it.'],
        avoid: ['Trading queens when you can kick my queen with a pawn instead.'],
      },
    },
    {
      id: 'model-games-e5',
      title: 'Model games: 1...e5',
      summary: 'Real games at club level in which White plays the course’s moves against 1...e5 and wins.',
      pgn: modelGamesE5,
      demo: true,
    },
    {
      id: 'test-e5',
      title: 'Test: 1...e5',
      summary: 'Fifteen positions from the 1...e5 chapters: find the course’s move without the lesson.',
      test: { chapters: E5_CHAPTERS, positions: 15 },
    },
    {
      id: 'sicilian-nc6',
      title: 'Sicilian: 2...Nc6 3.f4',
      summary: 'The Grand Prix Attack: knight to c3, pawn to f4, develop, castle and attack the king’s side.',
      pgn: sicilianNc6,
      recap: {
        keyMoves: [
          'Against the Sicilian, knight to c3 and pawn to f4, then knight to f3.',
          'Against my pawn to d5 or my bishop pin from g4, pin my knight with your bishop on b5.',
        ],
        plan: ['If my a-pawn kicks your bishop, take my knight and leave me doubled pawns. Then castle.'],
        avoid: ['Letting my b-pawn reach b5 in the slow lines: push your a-pawn to a4 first.'],
      },
    },
    {
      id: 'sicilian-other',
      title: 'Sicilian: 2...d6, 2...e6 and the rest',
      summary: 'The same f4 set-up against Black’s other second moves, many of them leading back to 2...Nc6.',
      pgn: sicilianOther,
      recap: {
        keyMoves: [
          'Against every second move: pawn to f4, then knight to f3.',
          'Against my early pawn to d5, check with your bishop on b5.',
        ],
        plan: ['Develop and castle. Push your d-pawn to d4 when my pieces leave the centre.'],
        avoid: [
          'Missing the trap: if your queen takes on d4 before my bishop reaches g7, my rook on h8 can fall.',
        ],
      },
    },
    {
      id: 'french-nf6',
      title: 'French: 3...Nf6 and 3...dxe4',
      summary:
        'Pin the knight with Bg5, kick it with e5, and the h4 attack; take back on e4 with the knight.',
      pgn: frenchNf6,
      recap: {
        keyMoves: [
          'Against the French: pawn to d4, then knight to c3. Against my knight to f6, pin it with bishop to g5.',
          'After my bishop to e7, push your e-pawn to e5, then your h-pawn to h4.',
        ],
        plan: ['When I take on e4, take back with your knight, develop, and castle.'],
        avoid: ['Retreating your bishop when I play pawn to h6: take my knight on f6.'],
      },
    },
    {
      id: 'french-bb4',
      title: 'French: 3...Bb4',
      summary: 'The Winawer: push e5, ask the bishop with a3, and hit g7 with the queen.',
      pgn: frenchBb4,
      recap: {
        keyMoves: [
          'Against my pin from b4, push your e-pawn to e5, then your a-pawn to a3.',
          'If my bishop takes on c3, take back with the pawn. Then queen to g4 hits my g7 pawn.',
        ],
        plan: ['Without my dark-squared bishop, my g7 pawn is weak: aim your queen and bishops at my king.'],
        avoid: ['Missing queen to h5, check, after my f-pawn takes on e5.'],
      },
    },
    {
      id: 'french-other',
      title: 'French: 3...c5 and the rest',
      summary: 'Take on d5 and c5, win the lonely d5 pawn, and simple set-ups against the rare second moves.',
      pgn: frenchOther,
      recap: {
        keyMoves: [
          'Against my pawn to c5: take on d5, then on c5. If my bishop takes back, your queen takes on d5.',
          'Against my rare second moves, bishop to d3, knight to f3, and castle.',
        ],
        plan: ['Against my knight to c6, push your e-pawn to e5, then pin my knight with bishop to b5.'],
        avoid: ['Letting my queen roam: after queen to g4, pawn to h3 nearly traps it.'],
      },
    },
    {
      id: 'caro-kann-dxe4',
      title: 'Caro-Kann: 3...dxe4',
      summary: 'The Two Knights Attack: take back on e4, chase Black’s pieces, and the Nd6 checkmate trap.',
      pgn: caroKannDxe4,
      recap: {
        keyMoves: [
          'Against the Caro-Kann: knight to c3, then knight to f3. After I take on e4, take back with your knight.',
          'Against my bishop to f5: knight to g3, then push your h-pawn to h4.',
        ],
        plan: ['Against my knight to f6 or d7, queen to e2 sets the knight checkmate trap on d6.'],
        avoid: [
          'Forgetting the d6 trap: if both my knights come to d7 and f6 with your queen on e2, knight to d6 mates.',
        ],
      },
    },
    {
      id: 'caro-kann-other',
      title: 'Caro-Kann: 3...Bg4 and the rest',
      summary: 'Break the pin with Be2, punish the early d4 push, and kick the knight with e5.',
      pgn: caroKannOther,
      recap: {
        keyMoves: [
          'Against my pin from g4, bishop to e2, then pawn to d4.',
          'Against my knight to f6, push your e-pawn to e5.',
        ],
        plan: ['When my d-pawn runs to d4, retreat your knight to e2 and attack the pawn.'],
        avoid: ['Leaving my d4 pawn alone when your knight can take it: check what guards it.'],
      },
    },
    {
      id: 'scandinavian-qa5',
      title: 'Scandinavian: 3...Qa5, 3...Qd8 and 3...Qd6',
      summary: 'Take on d5, chase the queen with Nc3, and develop with gain of time.',
      pgn: scandinavianQa5,
      recap: {
        keyMoves: [
          'Against the Scandinavian, take on d5. If my queen takes back, knight to c3 hits it.',
          'Against my queen on a5: knight to f3, then pawn to d4. Against my queen on d8: pawn to d4 first.',
        ],
        plan: [
          'Develop with moves that hit my queen. Watch for queen to f3, hitting my bishop on f5 and my b7 pawn.',
        ],
        avoid: ['Missing the pin: if my queen goes to c6, bishop to b5 wins it.'],
      },
    },
    {
      id: 'scandinavian-checks',
      title: 'Scandinavian: the queen checks',
      summary: 'Block 3...Qe6+ and 3...Qe5+ with Be2, then hit the queen again with Nf3, d4 or Nb5.',
      pgn: scandinavianChecks,
      recap: {
        keyMoves: [
          'Against my queen check from e6 or e5, block with your bishop on e2.',
          'Then hit my queen again: pawn to d4, knight to f3, or knight to b5 aiming at c7.',
        ],
        plan: ['If my queen grabs your g2 pawn, your rook comes to g1 and hunts it.'],
        avoid: ['Forgetting the d5 fork: with my queen on e6 and my knight on c6, pawn to d5 hits both.'],
      },
    },
    {
      id: 'scandinavian-nf6',
      title: 'Scandinavian: 2...Nf6 and 2...c6',
      summary: 'Develop with Nf3 and take the centre with d4; against 2...c6, take the pawns.',
      pgn: scandinavianNf6,
      recap: {
        keyMoves: [
          'Against my knight to f6, develop your knight to f3, then pawn to d4.',
          'Against pawn to c6, take it, and take on b7 too if I let you.',
        ],
        plan: ['A check from your bishop on b5 answers my pin from g4 and my pawn offers.'],
        avoid: ['Defending your d5 pawn at all costs: develop instead.'],
      },
    },
    {
      id: 'pirc',
      title: 'Pirc: 1...d6',
      summary: 'Take the centre with d4 and Nc3, then the Austrian Attack with f4.',
      pgn: pirc,
      recap: {
        keyMoves: [
          'Against pawn to d6: pawn to d4, then knight to c3, then pawn to f4.',
          'Then knight to f3, bishop to d3, and castle.',
        ],
        plan: ['With three pawns in the centre, push your e-pawn to e5 when the moment comes.'],
        avoid: ['Missing the queen trade and pawn to f4 takes e5 when I push my e-pawn too early.'],
      },
    },
    {
      id: 'modern',
      title: 'Modern: 1...g6',
      summary: 'The same centre as against the Pirc, and the h-pawn against slow moves.',
      pgn: modern,
      recap: {
        keyMoves: [
          'Against pawn to g6: pawn to d4, knight to c3, then pawn to f4.',
          'Against my slow moves, push your h-pawn to h4 against my king’s side.',
        ],
        plan: ['When my knight hits e4, push your e-pawn to e5 and kick it.'],
        avoid: ['Missing pawn to g4 when my knight goes to h5: it has no square left.'],
      },
    },
    {
      id: 'alekhine',
      title: 'Alekhine: 1...Nf6',
      summary: 'Guard e4 with Nc3; most replies lead to the Vienna, the Pirc or the French.',
      pgn: alekhine,
      recap: {
        keyMoves: [
          'Against knight to f6, knight to c3. If I play pawn to e5, it’s the Vienna: pawn to f4.',
          'Against pawn to d5, push your e-pawn to e5 and kick my knight.',
        ],
        plan: ['Take the centre with pawn to d4, then push your f-pawn.'],
        avoid: ['Panicking when my d-pawn hits your knight: take my knight on f6 first.'],
      },
    },
    {
      id: 'nimzowitsch',
      title: '1...Nc6',
      summary: 'Knight to c3; pawn to e5 is the Vienna, and against the rest, d4 takes the centre.',
      pgn: nimzowitsch,
      recap: {
        keyMoves: [
          'Against knight to c6, knight to c3. If I play pawn to e5, bishop to c4 as in the 2...Nc6 lessons.',
          'Against my other moves, take the centre with pawn to d4.',
        ],
        plan: ['Kick my knights with your pawns: d5 against the one on c6, e5 or f4 against the others.'],
        avoid: ['Letting my knight sit in the centre when a pawn push can chase it.'],
      },
    },
    {
      id: 'traps',
      title: 'Traps',
      summary: 'The traps from the whole course, each one a find-the-win question.',
      pgn: traps,
      recap: {
        keyMoves: [
          'Knights on g4, h5, d5 or e4 in the gambit: take them.',
          'Forks on c7, the bishop sacrifice on f7, and the knight checkmate on d6.',
        ],
        plan: [
          'When my queen comes out early, look for pins on the diagonal to my king and for double attacks.',
        ],
        avoid: ['Blocking a queen check on f2 when my bishop on c5 also hits f2.'],
      },
    },
    {
      id: 'model-games-other',
      title: 'Model games: other defences',
      summary:
        'Real games at club level in which White plays the course’s set-ups against the other defences and wins.',
      pgn: modelGamesOther,
      demo: true,
    },
    {
      id: 'test-other',
      title: 'Test: other defences',
      summary: 'Fifteen positions from the chapters on the other defences and the traps.',
      test: { chapters: OTHER_CHAPTERS, positions: 15 },
    },
    {
      id: 'final-test',
      title: 'Final test',
      summary: 'Thirty positions from the whole course.',
      test: { chapters: ['introduction', ...E5_CHAPTERS, ...OTHER_CHAPTERS], positions: 30 },
    },
  ],
  drafts,
}
