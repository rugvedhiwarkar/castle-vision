import type { Course } from '../../course'
import bishopsOutposts from './bishops-outposts.pgn?raw'
import castling from './castling.pgn?raw'
import centreTypes from './centre-types.pgn?raw'
import conflicts from './conflicts.pgn?raw'
import fianchetto from './fianchetto.pgn?raw'
import gambits from './gambits.pgn?raw'
import introduction from './introduction.pgn?raw'
import lead from './lead.pgn?raw'
import moveOrders from './move-orders.pgn?raw'
import pawnCentres from './pawn-centres.pgn?raw'
import pawnGrabs from './pawn-grabs.pgn?raw'
import closedGames from './closed-games.pgn?raw'
import openGames from './open-games.pgn?raw'
import repertoire from './repertoire.pgn?raw'
import semiOpen from './semi-open.pgn?raw'
import structure from './structure.pgn?raw'
import tempi from './tempi.pgn?raw'
import trades from './trades.pgn?raw'

/**
 * Opening Principles: Advanced (docs/plans/opening-principles-advanced-course.md): what happens when
 * the opening rules argue with each other, and how the opening decides the middlegame, for players
 * rated about 1200–1800. Each lesson states a rule and who taught it, shows it in named openings
 * with facts from real games at this level, and ends with a master game to guess or a real game;
 * exercises judged within a third of a pawn and a game from a named opening to move 15 follow.
 * The ideas are the masters'; every word is ours, and every claim was checked with Stockfish.
 */

/** The move a play-out from a named opening is played to. */
const PLAYOUT_UNTIL = 15

export const openingPrinciplesAdvanced: Course = {
  id: 'opening-principles-advanced',
  title: 'Opening Principles: Advanced',
  category: 'openings',
  kind: 'lessons',
  side: 'white',
  recapHeadings: { keyMoves: 'The rule', plan: 'Why', avoid: 'Watch out' },
  boardAids: ['development'],
  level: { min: 1200, max: 1800 },
  firstRule: 15,
  tagline: 'When the opening rules argue, and how the opening decides the middlegame',
  description:
    'For players rated about 1200 to 1800, after Opening Principles: Foundation. Viktor shows what happens when ' +
    'the rules argue with each other: time against material, the centre and the pawns, which trades help, where ' +
    'to castle, and how the pawns after the opening tell you the plan. Each idea is shown in two or three named ' +
    'openings with facts from real games at your level, then in a master game where you guess the moves. ' +
    'Exercises and a game from a named opening against Maia follow, with a test after each part.',
  glossary: [
    {
      term: 'Tempo',
      meaning: 'One move of time. Plural: tempi. A pawn is worth about three of them in the opening.',
    },
    {
      term: 'With tempo',
      meaning: 'A move that does its job and makes a threat, so the opponent must spend a move answering.',
    },
    {
      term: 'Lead in development',
      meaning: 'More pieces out, or a castled king, while the opponent is still catching up.',
    },
    { term: 'Gambit', meaning: 'An opening that offers a pawn, or more, for time and development.' },
    {
      term: 'Poisoned pawn',
      meaning: 'A pawn that can be taken, but costs more in time or material than it is worth.',
    },
    {
      term: 'Classical centre',
      meaning: 'Pawns side by side in the middle, on d4 and e4 (d5 and e5 for Black).',
    },
    {
      term: 'Hypermodern',
      meaning: 'The school of Nimzowitsch and Réti: control the centre from afar, then attack it.',
    },
    {
      term: 'Pawn chain',
      meaning: 'Pawns guarding each other on a diagonal. Its base is the pawn at the back.',
    },
    { term: 'Pawn break', meaning: 'A pawn move that attacks an enemy pawn, to open lines.' },
    {
      term: 'Open, closed, fixed centre',
      meaning: 'Few pawns in the middle; pawns locked head to head; some of each.',
    },
    { term: 'Fianchetto', meaning: 'A bishop placed on b2 or g2 (b7 or g7), aiming down the long diagonal.' },
    { term: 'Bad bishop', meaning: 'A bishop shut in by its own pawns standing on its colour.' },
    { term: 'Outpost', meaning: 'A square guarded by your pawn that no enemy pawn can ever attack.' },
    {
      term: 'Bishop pair',
      meaning: 'Both bishops, against bishop and knight or two knights: strong in open positions.',
    },
    { term: 'Hanging pawns', meaning: 'Two pawns side by side on c- and d-files with no pawns beside them.' },
    { term: 'Isolated queen’s pawn', meaning: 'A d-pawn with no pawns on the c- or e-file to guard it.' },
    {
      term: 'Carlsbad structure',
      meaning: 'The pawns after the Queen’s Gambit Exchange: White a, b against Black a, b, c.',
    },
    { term: 'Minority attack', meaning: 'Two pawns attacking three, to leave the other side a weak pawn.' },
    {
      term: 'Pawn storm',
      meaning: 'Pawns pushed at the enemy king, usually when the kings castled on opposite sides.',
    },
    { term: 'Transposition', meaning: 'Reaching the same position by a different order of moves.' },
    {
      term: 'Move order',
      meaning: 'The order you play your moves in, chosen to keep out your opponent’s best answers.',
    },
    {
      term: 'Repertoire',
      meaning: 'The openings you play: a first move as White, and answers to 1.e4 and 1.d4 as Black.',
    },
  ],
  sources: [
    'The ideas are the masters’, in our own words: Wilhelm Steinitz (the accumulation of small advantages, the duty ' +
      'to attack with an advantage, the bishop pair); Emanuel Lasker, Common Sense in Chess (1896) (development and ' +
      'gambits; his defence to the Queen’s Gambit); José Raúl Capablanca, Chess Fundamentals (1921) (good and bad ' +
      'bishops, freeing trades); Siegbert Tarrasch (the classical centre); Aron Nimzowitsch and Richard Réti (the ' +
      'hypermodern centre, pawn chains, outposts); Philidor (the pawns decide the game); Vladimir Vuković, The Art of ' +
      'Attack in Chess (attacking races). Further reading: Nimzowitsch’s My System and Réti’s Masters of the Chessboard.',
    'Master games, moves only, each checked against two sources and with Stockfish: Rotlewi v Rubinstein (Łódź, ' +
      '1907); Nimzowitsch v Tarrasch (St Petersburg, 1914); Fischer v Spassky (Reykjavik, 1972, game 6); Karpov v ' +
      'Korchnoi (Moscow, 1974, game 2); Karpov v Kasparov (Moscow, 1985, game 16).',
    'Real games and exercises from the Lichess database of January 2015 (CC0), between players rated 1200 to 1800, ' +
      'cited by link; statistics from the Lichess opening explorer at 1200–1800, rapid and classical (CC0). Every ' +
      'position was checked with Stockfish.',
  ],
  parts: [
    {
      title: 'Time and material',
      chapters: ['tempi', 'lead', 'gambits', 'pawn-grabs', 'test-time-material'],
    },
    {
      title: 'The centre and the pawns',
      chapters: ['pawn-centres', 'centre-types', 'fianchetto', 'bishops-outposts', 'test-centre-pawns'],
    },
    { title: 'Decisions', chapters: ['trades', 'conflicts', 'castling', 'move-orders', 'test-decisions'] },
    {
      title: 'From opening to plan',
      chapters: ['structure', 'open-games', 'semi-open', 'closed-games', 'repertoire', 'test-plan'],
    },
  ],
  chapters: [
    {
      id: 'introduction',
      title: 'Introduction: when the rules argue',
      summary: 'A real game where one rule followed blindly lost a piece, and how the course works.',
      pgn: introduction,
      demo: true,
    },
    {
      id: 'tempi',
      title: 'Counting tempi',
      summary: 'Counting moves in the opening, what a tempo is worth, and winning one by waiting.',
      pgn: tempi,
      side: 'black',
      principles: {
        rules: ['count-tempi'],
        exercises: 'adv-tempi',
        opening: {
          name: 'Scandinavian Defence',
          moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Your queen is out early: count the tempi, and get your pieces out before White’s lead turns into an attack.',
        },
      },
      recap: {
        keyMoves: ['Count the tempi: a pawn is worth about three moves.'],
        plan: [
          'Every useful move brings a piece into play. A move that only saves a piece chased with tempo is time lost.',
          'Wait with useful moves until your opponent’s piece has moved, then make it move again.',
        ],
        avoid: [
          'Queen moves that your opponent answers by developing with a threat.',
          'Counting moves instead of useful moves: a queen out early is not a developed piece.',
        ],
      },
    },
    {
      id: 'lead',
      title: 'A lead in development',
      summary: 'Open the position when ahead in development; keep it closed when behind.',
      pgn: lead,
      principles: {
        rules: ['open-when-ahead', 'closed-when-behind'],
        exercises: 'adv-lead',
        opening: {
          name: 'Italian Game',
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'You have the move: open the centre with d4 while your pieces are out first, and use the open lines.',
        },
      },
      recap: {
        keyMoves: ['Ahead in development? Open the position.', 'Behind in development? Keep it closed.'],
        plan: [
          'Open files and diagonals help the side with more pieces out; a lead melts as the other side catches up.',
          'Closed lines buy the side behind the time to finish developing.',
        ],
        avoid: [
          'Waiting with a lead: every quiet move lets your opponent catch up.',
          'Taking in the centre when behind, which opens lines for the pieces that are already out.',
        ],
      },
    },
    {
      id: 'gambits',
      title: 'Gambits',
      summary: 'When a pawn is worth the time, and how to accept, decline or give the pawn back.',
      pgn: gambits,
      side: 'black',
      principles: {
        rules: ['gambit-pawn'],
        exercises: 'adv-gambits',
        opening: {
          name: 'Two Knights Defence',
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'You are a pawn down for time: chase White’s pieces, develop fast and keep the initiative.',
        },
      },
      recap: {
        keyMoves: ['Take a gambit pawn only if you can finish developing.'],
        plan: [
          'A gambit pawn buys about three tempi; spend them chasing pieces that have already moved.',
          'Accept and give the pawn back when holding it would stop your development.',
        ],
        avoid: [
          'Holding on to a gambit pawn with pawn moves while your pieces stay at home.',
          'Taking back with a piece that walks into an attack, like the knight on d5 in the Two Knights.',
        ],
      },
    },
    {
      id: 'pawn-grabs',
      title: 'Pawn grabs and poisoned pawns',
      summary: 'When taking a pawn in the opening is good, and when it costs the game.',
      pgn: pawnGrabs,
      principles: {
        rules: ['count-grab'],
        exercises: 'adv-pawn-grabs',
        opening: {
          name: 'London System',
          moves: ['d4', 'd5', 'Bf4', 'c5', 'e3', 'Qb6'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Black’s queen eyes your b-pawn: develop, and count the moves before either side grabs a pawn.',
        },
      },
      recap: {
        keyMoves: ['Before you grab a pawn, count the moves it costs.'],
        plan: [
          'A pawn far from the centre often costs three moves: one to take it, two to get the piece back.',
          'When your opponent grabs, develop with threats against the piece that went grabbing.',
        ],
        avoid: [
          'The queen alone in the enemy camp, chasing a wing pawn.',
          'Holding on to a pawn with more pawn moves until something is loose.',
        ],
      },
    },
    {
      id: 'test-time-material',
      title: 'Test: time and material',
      summary: 'Ten positions from Part 1: tempi, a lead in development, gambits and pawn grabs.',
      test: {
        rules: ['count-tempi', 'open-when-ahead', 'closed-when-behind', 'gambit-pawn', 'count-grab'],
        positions: 10,
      },
    },
    {
      id: 'pawn-centres',
      title: 'Pawn centres',
      summary: 'The classical centre, and the hypermodern way of attacking it from the side.',
      pgn: pawnCentres,
      side: 'black',
      principles: {
        rules: ['attack-centre'],
        exercises: 'adv-pawn-centres',
        opening: {
          name: 'Alekhine’s Defence, Four Pawns Attack',
          moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'c4', 'Nb6', 'f4'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'White has a big centre: hit it with pieces and pawns before it rolls forward.',
        },
      },
      recap: {
        keyMoves: ['You may control the centre from afar, but you must attack it later.'],
        plan: [
          'Let your opponent build a centre, aim your pieces at it, then strike with a pawn.',
          'Hanging pawns are strong while they can move forward; push them when the lines they open help you.',
        ],
        avoid: [
          'Waiting behind your pawns while a big centre gets ready to roll forward.',
          'Aiming at a centre with pieces only: without a pawn break it never falls.',
        ],
      },
    },
    {
      id: 'centre-types',
      title: 'Open, closed and fixed centres',
      summary: 'Three kinds of centre, and the pawn breaks each one calls for.',
      pgn: centreTypes,
      principles: {
        rules: ['pawns-point'],
        exercises: 'adv-centre-types',
        opening: {
          name: 'French Defence, Advance Variation',
          moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'The centre is locked: guard the base of your chain, and play on the kingside, where your pawns point.',
        },
      },
      recap: {
        keyMoves: ['When the centre is closed, play where your pawns point.'],
        plan: [
          'A locked chain points like an arrow at the side where you have more room.',
          'Attack the base of your opponent’s chain with a pawn; guard the base of your own.',
        ],
        avoid: [
          'Playing on the side where your opponent’s pawns point: that is where they are strongest.',
          'Opening a closed centre without a reason; pieces then decide, and the plans change.',
        ],
      },
    },
    {
      id: 'fianchetto',
      title: 'The fianchetto and the long diagonals',
      summary: 'A bishop on the long diagonal, the pawns that guard it, and how to attack one.',
      pgn: fianchetto,
      principles: {
        rules: ['fianchetto-pawns'],
        exercises: 'adv-fianchetto',
        opening: {
          name: 'Sicilian Dragon',
          moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Black’s bishop will guard his king from g7: plan to trade it with Be3, Qd2 and Bh6.',
        },
      },
      recap: {
        keyMoves: ['Keep the pawns in front of a fianchettoed bishop.'],
        plan: [
          'Your own fianchetto: the bishop hits the centre from afar and guards the king with the pawns around it.',
          'Against a fianchetto: trade the bishop, or lure its pawns forward and open lines.',
        ],
        avoid: [
          'Pushing the pawns in front of your own fianchetto: the holes stay for ever.',
          'Letting your fianchetto bishop be traded for nothing when your king sits behind it.',
        ],
      },
    },
    {
      id: 'bishops-outposts',
      title: 'Good and bad bishops, outposts and space',
      summary: 'Which bishop your pawns block, and squares no enemy pawn can ever attack.',
      pgn: bishopsOutposts,
      side: 'black',
      principles: {
        rules: ['bishop-colour'],
        exercises: 'adv-bishops-outposts',
        opening: {
          name: 'French Defence, Advance Variation',
          moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'b6', 'c3', 'Qd7', 'Nf3'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Your light bishop is the bad one: trade it with Ba6, then hit the base of White’s chain.',
        },
      },
      recap: {
        keyMoves: ['Put your pawns on the other colour from your bishop.'],
        plan: [
          'A bishop behind its own pawns is bad; trade it, or move the pawns to the other colour.',
          'A knight on an outpost, a square no enemy pawn can attack, can be worth more than a rook.',
        ],
        avoid: [
          'Fixing your pawns on your bishop’s colour.',
          'Leaving holes in your own camp where an enemy knight can settle.',
        ],
      },
    },
    {
      id: 'test-centre-pawns',
      title: 'Test: the centre and the pawns',
      summary: 'Ten positions from Part 2: centres, pawn chains, the fianchetto and the bishops.',
      test: {
        rules: ['attack-centre', 'pawns-point', 'fianchetto-pawns', 'bishop-colour'],
        positions: 10,
      },
    },
    {
      id: 'trades',
      title: 'Which trades help',
      summary: 'Trades for the cramped side, the bishop pair, and giving a bishop for a knight.',
      pgn: trades,
      side: 'black',
      principles: {
        rules: ['cramped-trades', 'bishop-pair'],
        exercises: 'adv-trades',
        opening: {
          name: 'Queen’s Gambit Declined',
          moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bh4'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'You are a little cramped: free your game with trades, starting with Lasker’s knight to e4.',
        },
      },
      recap: {
        keyMoves: ['The cramped side wants trades.', 'In an open position, keep the bishop pair.'],
        plan: [
          'Every trade gives the pieces that are left more room; the side with more space avoids them.',
          'Two bishops sweep both colours once lines open, so they can pay for a weakness in the pawns.',
        ],
        avoid: [
          'Trading away cramps you don’t have, or keeping pieces when you have no room for them.',
          'Giving a bishop for a knight in an open position without a reason.',
        ],
      },
    },
    {
      id: 'conflicts',
      title: 'Rules in conflict',
      summary: 'Develop or castle, material or time: how masters decide, by calculating.',
      pgn: conflicts,
      principles: {
        rules: ['calculate-conflict'],
        exercises: 'adv-conflicts',
        opening: {
          name: 'Scotch Gambit',
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4', 'Nf6'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Castle, or push e5? Rules argue all through this opening: calculate before each sharp move.',
        },
      },
      recap: {
        keyMoves: ['When two rules argue, calculate.'],
        plan: [
          'Rules of thumb show you which moves to look at; the moves on the board decide.',
          'When a rule-breaking move comes with a threat, look at the answers before you dismiss it.',
        ],
        avoid: [
          'Quoting a rule instead of checking the position.',
          'Giving material for development without counting what comes back.',
        ],
      },
    },
    {
      id: 'castling',
      title: 'Where to castle',
      summary: 'Castling on opposite sides, the first steps of a pawn storm, and when to wait.',
      pgn: castling,
      principles: {
        rules: ['opposite-castling'],
        exercises: 'adv-castling',
        opening: {
          name: 'Sicilian Dragon, Yugoslav Attack',
          moves: [
            'e4',
            'c5',
            'Nf3',
            'd6',
            'd4',
            'cxd4',
            'Nxd4',
            'Nf6',
            'Nc3',
            'g6',
            'Be3',
            'Bg7',
            'f3',
            'O-O',
          ],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Black has castled kingside: castle queenside and race, and make sure your attack is the faster one.',
        },
      },
      recap: {
        keyMoves: ['Castle on opposite sides only if your attack is faster.'],
        plan: [
          'With the kings apart, your pawns can storm without weakening your own king.',
          'Count the moves each pawn needs to open a file; a tempo for king safety can win the race.',
        ],
        avoid: [
          'Castling towards the side where your opponent’s pieces are already aimed.',
          'Castling before you know which side will be safe.',
        ],
      },
    },
    {
      id: 'move-orders',
      title: 'Move orders and transpositions',
      summary: 'Reaching the same position by a better road, and the waiting moves worth a tempo.',
      pgn: moveOrders,
      principles: {
        rules: ['move-order'],
        exercises: 'adv-move-orders',
        opening: {
          name: 'Spanish Game, Closed',
          moves: [
            'e4',
            'e5',
            'Nf3',
            'Nc6',
            'Bb5',
            'a6',
            'Ba4',
            'Nf6',
            'O-O',
            'Be7',
            'Re1',
            'b5',
            'Bb3',
            'd6',
            'c3',
            'O-O',
          ],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Prepare d4 in the right order: take away Black’s best answer first.',
        },
      },
      recap: {
        keyMoves: ['Choose the move order that leaves your opponent the fewest good set-ups.'],
        plan: [
          'The same position can be reached by different orders; each order allows different answers on the way.',
          'A waiting move like h3 or a3 is worth a tempo when it takes away a specific idea.',
        ],
        avoid: [
          'Playing a natural move that lets in your opponent’s favourite set-up.',
          'Waiting moves that wait for nothing.',
        ],
      },
    },
    {
      id: 'test-decisions',
      title: 'Test: decisions',
      summary: 'Ten positions from Part 3: trades, rules in conflict, castling and move orders.',
      test: {
        rules: ['cramped-trades', 'bishop-pair', 'calculate-conflict', 'opposite-castling', 'move-order'],
        positions: 10,
      },
    },
    {
      id: 'structure',
      title: 'The structure tells you the plan',
      summary: 'Reading the pawns after the opening: the Carlsbad and the isolated queen’s pawn.',
      pgn: structure,
      principles: {
        rules: ['read-pawns'],
        exercises: 'adv-structure',
        opening: {
          name: 'Queen’s Gambit Declined, Exchange Variation',
          moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5', 'Bg5', 'c6'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'The Carlsbad structure: develop, then start the minority attack with Rb1, b4 and b5.',
        },
      },
      recap: {
        keyMoves: ['Read the pawns: they tell you the plan.'],
        plan: [
          'The Carlsbad asks for the minority attack: two pawns against three, to leave a weak pawn behind.',
          'The isolated queen’s pawn asks for activity and an attack before an ending makes it weak.',
        ],
        avoid: [
          'Choosing a plan from the pieces instead of the pawns: pieces move, pawns stay.',
          'Trading pieces when you have the isolated pawn.',
        ],
      },
    },
    {
      id: 'open-games',
      title: 'Open games',
      summary: 'After 1.e4 e5: the fight for d4, slow in the Italian and fast in the Scotch.',
      pgn: openGames,
      principles: {
        rules: ['read-pawns'],
        exercises: 'adv-open-games',
        opening: {
          name: 'Italian Game, Giuoco Pianissimo',
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Prepare d4: bring the knight round to g3, then strike in the centre.',
        },
      },
      recap: {
        keyMoves: ['In the open games, the fight is about pawn to d4.'],
        plan: [
          'Prepare d4 with c3 and every piece out, or play it at once and use the open lines.',
          'In an open centre, time and active pieces count most.',
        ],
        avoid: [
          'Pushing d4 before it can be held, so the centre opens for the other side.',
          'Quiet moves in an open centre, where every tempo counts.',
        ],
      },
    },
    {
      id: 'semi-open',
      title: 'Semi-open games',
      summary: 'The Sicilian, the French and the Caro-Kann: hitting the centre later, with the right break.',
      pgn: semiOpen,
      side: 'black',
      principles: {
        rules: ['read-pawns'],
        exercises: 'adv-semi-open',
        opening: {
          name: 'French Defence, Advance Variation',
          moves: ['e4', 'e6', 'd4', 'd5', 'e5'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Hit the base of White’s chain with c5, pile up on d4, and keep f6 for later.',
        },
      },
      recap: {
        keyMoves: ['In the semi-open games, Black hits the centre later, with a pawn break.'],
        plan: [
          'French: hit the base of the chain with c5, then the head with f6.',
          'Sicilian: prepare d5; when it comes safely, Black is free.',
        ],
        avoid: [
          'Waiting without a break: White’s space grows.',
          'Playing a break before the pieces behind it are ready.',
        ],
      },
    },
    {
      id: 'closed-games',
      title: 'Closed and flank openings',
      summary: '1.d4, 1.c4 and 1.Nf3: slower plans, the hanging pawns and the long diagonal.',
      pgn: closedGames,
      principles: {
        rules: ['read-pawns'],
        exercises: 'adv-closed-games',
        opening: {
          name: 'English Opening',
          moves: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2', 'Nb6', 'Nf3', 'Nc6'],
          untilMove: PLAYOUT_UNTIL,
          goal: 'A reversed Sicilian: castle, then push on the queenside, where your bishop on g2 points.',
        },
      },
      recap: {
        keyMoves: ['In the closed and flank openings, build the right shape, then break.'],
        plan: [
          'Press the hanging pawns with pieces, then break when they can no longer move forward.',
          'Flank openings control the centre from the side: the bishop on g2 and the queenside push work together.',
        ],
        avoid: [
          'Breaking too early, before the pieces are behind the pawns.',
          'Letting hanging pawns roll forward unopposed.',
        ],
      },
    },
    {
      id: 'repertoire',
      title: 'Choosing and learning your repertoire',
      summary: 'Openings that fit your style, and how to study them with the app.',
      pgn: repertoire,
      principles: {
        rules: ['understand-openings'],
        exercises: 'adv-repertoire',
        opening: {
          name: 'starting position',
          moves: [],
          untilMove: PLAYOUT_UNTIL,
          goal: 'Play your own opening to move 15, and follow its plan.',
        },
      },
      recap: {
        keyMoves: ['Play openings whose plans you understand.'],
        plan: [
          'Choose by style: open games for quick fights, closed games for plans and slow pressure.',
          'Learn the plans first and the lines second; a plan can be worked out at the board.',
        ],
        avoid: [
          'Copying a world champion’s repertoire that leads to middlegames you don’t enjoy.',
          'Memorising long lines without knowing what the pawns ask for.',
        ],
      },
    },
    {
      id: 'test-plan',
      title: 'Test: from opening to plan',
      summary: 'Ten positions from Part 4: structures and the plans they ask for.',
      test: { rules: ['read-pawns', 'understand-openings'], positions: 10 },
    },
    {
      id: 'test-final',
      title: 'Final test',
      summary: 'Twenty-five positions from the whole course.',
      test: {
        rules: [
          'count-tempi',
          'open-when-ahead',
          'closed-when-behind',
          'gambit-pawn',
          'count-grab',
          'attack-centre',
          'pawns-point',
          'fianchetto-pawns',
          'bishop-colour',
          'cramped-trades',
          'bishop-pair',
          'calculate-conflict',
          'opposite-castling',
          'move-order',
          'read-pawns',
          'understand-openings',
        ],
        positions: 25,
      },
    },
  ],
}
