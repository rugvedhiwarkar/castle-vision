import type { EngineAnalysis, Score } from '@/features/analysis/engine'
import { formatScore } from '@/features/analysis/evaluation'
import { sanLine } from '@/features/coach/facts'
import { applySan, isInCheck, sideToMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { CLASSIFICATION_LABELS, type Classification } from './classification'

/**
 * Asking the coach about the position on the review's board (docs/plans/community-and-coach.md,
 * Part 3). Every answer is written from facts gathered here first: Stockfish's lines, the review's
 * verdict on the move that led here, a threat search and the moves the question names. The AI
 * (Gemini or Claude) only puts them in words; without a key, the quick questions are answered
 * from the same facts by rule.
 */

export const QUICK_QUESTIONS = [
  { id: 'why', label: 'Why was this bad?', question: 'Why was the last move bad?' },
  { id: 'plan', label: 'What’s the plan?', question: 'What is the plan for the side to move here?' },
  {
    id: 'best',
    label: 'What should I have played?',
    question: 'What would have been better than the last move?',
  },
  { id: 'threat', label: 'What’s the threat?', question: 'What does the side that just moved threaten?' },
] as const
export type QuickQuestion = (typeof QUICK_QUESTIONS)[number]['id']

/** How far each search for a question looks; quick enough to answer while the player waits. */
export const ASK_DEPTH = 16
/** Moves of each line kept in the facts: enough to show an idea, short enough to read. */
const LINE_MOVES = 6
/** Moves a question may name and have searched. */
const NAMED_LIMIT = 3

/** The move that led to the position, as the review judged it. */
export interface LastMove {
  san: string
  by: Color
  mark: Classification | null
  /** Stockfish's choice instead, with its line, when the move was not it. */
  better: { san: string; line: readonly string[] } | null
  /** The review's own comment on the move. */
  comment: string | null
}

export interface AskPosition {
  fen: string
  last: LastMove | null
  /** The player's side in the game, when known. */
  owner: Color | null
}

/** One search: the position and how many lines to report. */
export type Analyse = (fen: string, lines: number) => Promise<EngineAnalysis>

export interface GatheredFacts {
  lines: readonly { sans: readonly string[]; score: Score }[]
  /** What the side that just moved would play if it could move again; null when not looked for. */
  threat: { sans: readonly string[]; score: Score } | null
  named: readonly { san: string; reply: readonly string[]; score: Score }[]
}

const SIDES: Readonly<Record<Color, string>> = { white: 'White', black: 'Black' }

/**
 * The position with the other side to move, as if the side to move passed: what the side that
 * just moved threatens. Null when the side to move is in check, which is the threat already.
 */
export function passedFen(fen: string): string | null {
  if (isInCheck(fen)) return null
  const fields = fen.split(' ')
  fields[1] = fields[1] === 'w' ? 'b' : 'w'
  fields[3] = '-'
  return fields.join(' ')
}

/** A move written like SAN: Nf3, exd5, e8=Q, O-O, Qxh7+ … */
const SAN_LIKE =
  /\b(?:O-O(?:-O)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)[+#]?/g

/** The legal moves a question names, as the position writes them, at most {@link NAMED_LIMIT}. */
export function namedMoves(question: string, fen: string): string[] {
  const named: string[] = []
  for (const token of question.match(SAN_LIKE) ?? []) {
    const san = applySan(fen, token)?.san
    if (san && !named.includes(san)) named.push(san)
    if (named.length === NAMED_LIMIT) break
  }
  return named
}

/** Whether a question is about threats, so the threat search is worth its time. */
export const asksAboutThreats = (question: string): boolean =>
  /threat|threaten|danger|attack|what does .* want/i.test(question)

/** Searches the facts a question needs: the lines here, the threat when asked, the moves it names. */
export async function gatherFacts(
  position: AskPosition,
  question: string,
  analyse: Analyse,
): Promise<GatheredFacts> {
  const { fen } = position
  const here = await analyse(fen, 3)
  const lines = here.lines
    .map((line) => ({ sans: sanLine(fen, line.pv, LINE_MOVES), score: line.score }))
    .filter((line) => line.sans.length > 0)

  let threat: GatheredFacts['threat'] = null
  const passed = asksAboutThreats(question) ? passedFen(fen) : null
  if (passed) {
    const [best] = (await analyse(passed, 1)).lines
    const sans = best ? sanLine(passed, best.pv, 4) : []
    if (best && sans.length > 0) threat = { sans, score: best.score }
  }

  const named: GatheredFacts['named'][number][] = []
  for (const san of namedMoves(question, fen)) {
    const after = applySan(fen, san)
    if (!after) continue
    // oxlint-disable-next-line no-await-in-loop -- the engine searches one position at a time anyway
    const [reply] = (await analyse(after.fen, 1)).lines
    if (reply) named.push({ san, reply: sanLine(after.fen, reply.pv, 4), score: reply.score })
  }
  return { lines, threat, named }
}

/** The facts as the AI receives them, and every move it may mention. */
export function askFacts(
  position: AskPosition,
  gathered: GatheredFacts,
): { facts: object; allowedMoves: string[] } {
  const { last, owner } = position
  const toMove = sideToMove(position.fen)
  const facts = {
    sideToMove: SIDES[toMove],
    player: owner ? SIDES[owner] : null,
    lastMove: last
      ? {
          move: last.san,
          playedBy: SIDES[last.by],
          mark: last.mark ? CLASSIFICATION_LABELS[last.mark] : null,
          better: last.better?.san ?? null,
          betterLine: last.better?.line ?? [],
          comment: last.comment,
        }
      : null,
    lines: gathered.lines.map((line) => ({ moves: line.sans, score: formatScore(line.score) })),
    threat: gathered.threat
      ? { moves: gathered.threat.sans, score: formatScore(gathered.threat.score) }
      : null,
    inCheck: isInCheck(position.fen),
    namedMoves: gathered.named.map((entry) => ({
      move: entry.san,
      reply: entry.reply,
      score: formatScore(entry.score),
    })),
  }
  const moves = [
    last?.san,
    last?.better?.san,
    ...(last?.better?.line ?? []),
    ...gathered.lines.flatMap((line) => line.sans),
    ...(gathered.threat?.sans ?? []),
    ...gathered.named.flatMap((entry) => [entry.san, ...entry.reply]),
  ]
  return { facts, allowedMoves: [...new Set(moves.filter((move): move is string => Boolean(move)))] }
}

/** The answer when a question is not about chess on this board. */
export const OFF_TOPIC =
  'I’m your chess coach, so I’ll keep to the game. Ask me anything about this position or the move that led here.'

/**
 * A quick question answered by rule from the same facts, for players without an AI key; null
 * when the facts cannot answer it.
 */
export function templateAnswer(
  quick: QuickQuestion,
  position: AskPosition,
  gathered: GatheredFacts,
): string | null {
  const { last } = position
  const [top] = gathered.lines
  const toMove = SIDES[sideToMove(position.fen)]
  switch (quick) {
    case 'why':
      return last?.comment ? `${last.san}: ${last.comment}` : null
    case 'plan':
      return top
        ? `Stockfish’s plan for ${toMove} here: ${top.sans.join(' ')} (${formatScore(top.score)}).`
        : null
    case 'best':
      if (last?.better) {
        const follow = last.better.line.slice(1)
        return `${last.better.san} was better than ${last.san}${follow.length > 0 ? `, with ${follow.join(' ')} to follow` : ''}.`
      }
      return last ? `${last.san} was as good as any move there.` : null
    case 'threat': {
      if (isInCheck(position.fen)) return `${toMove} is in check: that is the threat.`
      if (!gathered.threat) return null
      const [move, ...rest] = gathered.threat.sans
      const passer = SIDES[sideToMove(position.fen) === 'white' ? 'black' : 'white']
      return `If ${passer} could move again, Stockfish would play ${move}${rest.length > 0 ? `, then ${rest.join(' ')}` : ''}. Keep that in mind before you move.`
    }
  }
}
