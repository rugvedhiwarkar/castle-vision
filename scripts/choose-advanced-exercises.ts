/**
 * Chooses the exercise sets of the course Opening Principles: Advanced from the real-game moments
 * (docs/plans/opening-principles-advanced-course.md, "Inside a chapter").
 *
 *   node scripts/choose-advanced-exercises.ts
 *
 * Reads .cache/advanced-moments.json (`npm run data:advanced-moments`): positions from games between
 * two 1200–1800 players where the move played gave away at least a pawn. Each chapter takes the
 * moments whose best move carries out its idea, judged by the app's own move facts, preferring
 * precise positions (one or two good moves) and spreading the openings; the move played in the game
 * is the tempting mistake. Writes scripts/data/opening-principles/adv-<chapter>.json, ten exercises
 * a chapter, and adv-<chapter>-review.json with up to six more for the tests and the review. Then
 * `npm run data:opening-exercises` scores every legal move and checks each exercise has a right answer.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'

const MOMENTS = resolve('.cache/advanced-moments.json')
const SPECS = resolve('scripts/data/opening-principles')
const PER_SET = 10
const PER_REVIEW = 6
/** No opening (by ECO code) more than this often in one set, so a set is not one opening. */
const PER_OPENING = 2

interface Uci {
  from: string
  to: string
  promotion?: string
}
interface Moment {
  game: string
  eco: string
  opening: string
  ply: number
  fen: string
  moves: string[]
  played: string
  playedSan: string
  best: string
  bestSan: string
  bestScore: number
  playedScore: number
  good: number
}
interface Facts {
  best: ReadonlySet<string>
  played: ReadonlySet<string>
  lead: number
  locked: boolean
  centrePawns: number
  fianchettoPawnMove: boolean
}
type Pick = (moment: Moment, facts: Facts) => boolean
interface Chapter {
  set: string
  /** The side the chapter's lesson takes, for its real-game moment. */
  side: 'white' | 'black'
  title: string
  /** The rule an exercise is about, or a function choosing it per exercise. */
  rule: string | ((moment: Moment, facts: Facts) => string)
  pick: Pick
}

const uci = (move: string): Uci => ({
  from: move.slice(0, 2),
  to: move.slice(2, 4),
  ...(move.length > 4 ? { promotion: move.slice(4) } : {}),
})
const any = (tags: ReadonlySet<string>, ...wanted: string[]) => wanted.some((tag) => tags.has(tag))
const FOUNDATION_BREAKS = ['early-queen', 'same-piece-twice', 'edge-pawn', 'f-pawn', 'king-walk']
const isOpen = (eco: string) => eco >= 'C20' && eco <= 'C99'
const isSemiOpen = (eco: string) => (eco >= 'B00' && eco <= 'B99') || (eco >= 'C00' && eco <= 'C19')
const isClosed = (eco: string) => eco.startsWith('A') || eco.startsWith('D') || eco.startsWith('E')

const CHAPTERS: readonly Chapter[] = [
  {
    set: 'adv-tempi',
    side: 'black',
    title: 'Counting tempi',
    rule: 'count-tempi',
    pick: (_, f) =>
      any(f.played, 'same-piece-twice', 'early-queen') &&
      any(f.best, 'develops', 'castles', 'centre-pawn', 'captures'),
  },
  {
    set: 'adv-lead',
    side: 'white',
    title: 'A lead in development',
    rule: (_, f) => (f.lead >= 2 ? 'open-when-ahead' : 'closed-when-behind'),
    pick: (_, f) =>
      (f.lead >= 2 && any(f.best, 'pawn-break', 'captures')) ||
      (f.lead <= -1 && f.played.has('pawn-break') && !f.best.has('pawn-break')),
  },
  {
    set: 'adv-gambits',
    side: 'black',
    title: 'Gambits',
    rule: 'gambit-pawn',
    pick: (m) => /Gambit/.test(m.opening) && m.ply <= 24,
  },
  {
    set: 'adv-pawn-grabs',
    side: 'white',
    title: 'Pawn grabs and poisoned pawns',
    rule: 'count-grab',
    pick: (m, f) =>
      (f.played.has('captures') && !f.best.has('captures') && /x/.test(m.playedSan) && m.ply <= 24) ||
      (f.best.has('captures') && /^[a-h]?x|^Q.*x/.test(m.bestSan) && !f.played.has('captures')),
  },
  {
    set: 'adv-pawn-centres',
    side: 'black',
    title: 'Pawn centres',
    rule: 'attack-centre',
    pick: (m, f) => f.best.has('pawn-break') && /^[c-f]/.test(m.bestSan) && f.centrePawns >= 3,
  },
  {
    set: 'adv-centre-types',
    side: 'white',
    title: 'Open, closed and fixed centres',
    rule: 'pawns-point',
    pick: (_, f) => f.locked && f.best.has('pawn-break'),
  },
  {
    set: 'adv-fianchetto',
    side: 'white',
    title: 'The fianchetto',
    rule: 'fianchetto-pawns',
    pick: (_, f) => f.fianchettoPawnMove,
  },
  {
    set: 'adv-bishops-outposts',
    side: 'black',
    title: 'Good and bad bishops, outposts and space',
    rule: 'bishop-colour',
    pick: (_, f) => any(f.best, 'outpost', 'worst-piece'),
  },
  {
    set: 'adv-trades',
    side: 'black',
    title: 'Which trades help',
    rule: (m) => (m.playedSan.startsWith('B') ? 'bishop-pair' : 'cramped-trades'),
    pick: (m, f) =>
      (/^Bx[a-h]/.test(m.playedSan) && f.centrePawns <= 2 && !m.bestSan.startsWith('Bx')) ||
      (f.best.has('captures') && /^[NBRQ]x/.test(m.bestSan) && f.lead < 0),
  },
  {
    set: 'adv-conflicts',
    side: 'white',
    title: 'Rules in conflict',
    rule: 'calculate-conflict',
    pick: (_, f) =>
      FOUNDATION_BREAKS.some((tag) => f.best.has(tag)) && any(f.played, 'develops', 'castles', 'centre-pawn'),
  },
  {
    set: 'adv-castling',
    side: 'white',
    title: 'Where to castle',
    rule: 'opposite-castling',
    pick: (_, f) => f.played.has('castles') || f.best.has('castles'),
  },
  {
    set: 'adv-move-orders',
    side: 'white',
    title: 'Move orders and transpositions',
    rule: 'move-order',
    pick: (m, f) => f.best.has('edge-pawn') && !f.best.has('captures') && /^[ah][36]$/.test(m.bestSan),
  },
  {
    set: 'adv-structure',
    side: 'white',
    title: 'The structure tells you the plan',
    rule: 'read-pawns',
    pick: (_, f) => any(f.best, 'pawn-break', 'weak-pawn', 'open-file') && f.centrePawns <= 3,
  },
  {
    set: 'adv-open-games',
    side: 'white',
    title: 'Open games',
    rule: 'read-pawns',
    pick: (m, f) =>
      isOpen(m.eco) && m.ply >= 10 && any(f.best, 'pawn-break', 'centre-pawn', 'castles', 'develops'),
  },
  {
    set: 'adv-semi-open',
    side: 'black',
    title: 'Semi-open games',
    rule: 'read-pawns',
    pick: (m, f) =>
      isSemiOpen(m.eco) && m.ply >= 10 && any(f.best, 'pawn-break', 'centre-pawn', 'castles', 'develops'),
  },
  {
    set: 'adv-closed-games',
    side: 'white',
    title: 'Closed and flank openings',
    rule: 'read-pawns',
    pick: (m, f) =>
      isClosed(m.eco) && m.ply >= 10 && any(f.best, 'pawn-break', 'centre-pawn', 'castles', 'develops'),
  },
  {
    set: 'adv-repertoire',
    side: 'white',
    title: 'Choosing and learning your repertoire',
    rule: 'understand-openings',
    pick: (m) => m.ply >= 14,
  },
]

function centreFacts(fen: string): { locked: boolean; centrePawns: number } {
  const board = new Chess(fen)
  let centrePawns = 0
  let locked = false
  for (const file of ['c', 'd', 'e', 'f']) {
    for (let rank = 2; rank <= 7; rank += 1) {
      const piece = board.get(`${file}${rank}` as never) as { type: string; color: string } | undefined
      if (piece?.type !== 'p') continue
      if (file === 'd' || file === 'e') centrePawns += 1
      const ahead = board.get(`${file}${rank + 1}` as never) as { type: string; color: string } | undefined
      if ((file === 'd' || file === 'e') && piece.color === 'w' && ahead?.type === 'p' && ahead.color === 'b')
        locked = true
    }
  }
  return { locked, centrePawns }
}

/** Whether the move pushes a pawn in front of the mover's own fianchettoed bishop. */
function fianchettoPawnMove(fen: string, move: Uci): boolean {
  const board = new Chess(fen)
  const piece = board.get(move.from as never) as { type: string; color: string } | undefined
  if (piece?.type !== 'p') return false
  const home = piece.color === 'w' ? { g: 'g2', b: 'b2', rank: '2' } : { g: 'g7', b: 'b7', rank: '7' }
  const bishopOn = (square: string) => {
    const at = board.get(square as never) as { type: string; color: string } | undefined
    return at?.type === 'b' && at.color === piece.color
  }
  const kingside = bishopOn(home.g) && ['f', 'g', 'h'].includes(move.from[0] ?? '')
  const queenside = bishopOn(home.b) && ['a', 'b', 'c'].includes(move.from[0] ?? '')
  return kingside || queenside
}

async function main(): Promise<void> {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const rules = (await server.ssrLoadModule('/src/features/principles/rules.ts')) as {
      classifyMove(fen: string, move: Uci): { tags: ReadonlySet<string> } | null
      development(fen: string, color: 'white' | 'black'): { minorsOut: number; castled: boolean }
    }
    const ideas = (await server.ssrLoadModule('/src/features/middlegame/ideas.ts')) as {
      ideaFacts(fen: string, move: Uci): { tags: ReadonlySet<string> } | null
    }
    const { moments } = JSON.parse(await readFile(MOMENTS, 'utf8')) as { moments: Moment[] }
    const tags = (fen: string, move: string) =>
      new Set([
        ...(rules.classifyMove(fen, uci(move))?.tags ?? []),
        ...(ideas.ideaFacts(fen, uci(move))?.tags ?? []),
      ])
    const developed = (fen: string, color: 'white' | 'black') => {
      const facts = rules.development(fen, color)
      return facts.minorsOut + (facts.castled ? 1 : 0)
    }
    const precise = moments
      .filter((moment) => moment.good <= 2 && Math.abs(moment.bestScore) <= 300)
      .toSorted((a, b) => a.good - b.good || a.ply - b.ply || a.game.localeCompare(b.game))
    const withFacts = precise.map((moment) => {
      const mover = moment.fen.split(' ')[1] === 'w' ? 'white' : 'black'
      const facts: Facts = {
        best: tags(moment.fen, moment.best),
        played: tags(moment.fen, moment.played),
        lead: developed(moment.fen, mover) - developed(moment.fen, mover === 'white' ? 'black' : 'white'),
        ...centreFacts(moment.fen),
        fianchettoPawnMove: fianchettoPawnMove(moment.fen, uci(moment.played)),
      }
      return { moment, facts }
    })

    const usedGames = new Set<string>()
    const counts: Record<string, number> = {}
    for (const chapter of CHAPTERS) {
      const perOpening = new Map<string, number>()
      const chosen = withFacts.filter(({ moment, facts }) => {
        if (usedGames.has(moment.game) || !chapter.pick(moment, facts)) return false
        const seen = perOpening.get(moment.eco) ?? 0
        if (seen >= PER_OPENING) return false
        perOpening.set(moment.eco, seen + 1)
        usedGames.add(moment.game)
        return true
      })
      const take = chosen.slice(0, PER_SET + PER_REVIEW)
      // Easy to hard: the bigger the mistake in the game, the easier the position is to read.
      const ordered = (list: typeof take) =>
        list.toSorted(
          (a, b) => b.moment.bestScore - b.moment.playedScore - (a.moment.bestScore - a.moment.playedScore),
        )
      const spec = (list: typeof take, set: string, title: string) => ({
        set,
        title,
        exercises: ordered(list).map(({ moment, facts }) => ({
          id: `${set}-${moment.game.split('/').pop()}-${moment.ply}`,
          moves: moment.moves.join(' '),
          principles: [typeof chapter.rule === 'string' ? chapter.rule : chapter.rule(moment, facts)],
          source: { kind: 'game', url: moment.game },
          note: `${moment.opening} (${moment.eco}); played ${moment.playedSan} (${moment.playedScore}), best ${moment.bestSan} (${moment.bestScore})`,
        })),
      })
      // One small file per set, written in turn.
      // oxlint-disable-next-line no-await-in-loop
      await writeFile(
        resolve(SPECS, `${chapter.set}.json`),
        `${JSON.stringify(spec(take.slice(0, PER_SET), chapter.set, chapter.title), null, 2)}\n`,
      )
      const review = take.slice(PER_SET)
      if (review.length > 0)
        // oxlint-disable-next-line no-await-in-loop
        await writeFile(
          resolve(SPECS, `${chapter.set}-review.json`),
          `${JSON.stringify(spec(review, `${chapter.set}-review`, `${chapter.title}: review`), null, 2)}\n`,
        )
      counts[chapter.set] = take.length
    }
    console.log(counts)
    // The lessons' real games: one more moment per chapter, a single right move, the chapter's side to move.
    for (const chapter of CHAPTERS) {
      const side = chapter.side === 'white' ? 'w' : 'b'
      const lesson = withFacts.find(
        ({ moment, facts }) =>
          !usedGames.has(moment.game) &&
          moment.good === 1 &&
          moment.fen.split(' ')[1] === side &&
          chapter.pick(moment, facts),
      )
      if (!lesson) {
        console.log(`${chapter.set}: no lesson moment`)
        continue
      }
      usedGames.add(lesson.moment.game)
      const { moment } = lesson
      console.log(
        `${chapter.set}: ${moment.game} ${moment.opening} | ${moment.moves.join(' ')} | played ${moment.playedSan} (${moment.playedScore}) best ${moment.bestSan} (${moment.bestScore}) | ${moment.fen}`,
      )
    }
  } finally {
    await server.close()
  }
}

await main()
