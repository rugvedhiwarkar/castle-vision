import { z } from 'zod'
import type { GameFacts, WeekFacts } from './facts'
import { inventedMoves, movesOutside } from './moveCheck'
import { walkthroughSchema, walkthroughText, type Walkthrough } from './walkthrough'
import { CoachError, isAbort, type CoachWriter, type DraftRequest, type JsonFormat } from './writer'
import { COACH } from '@/features/coach/persona'

/**
 * The coach's written commentary, by the player's chosen AI (see ./writer), from verified facts
 * only. The text is checked before it is shown: any move it mentions must be in the facts, or it
 * is rewritten once and otherwise rejected, so the coach can never teach invented chess.
 */

export { CoachError }

const SYSTEM = `You are ${COACH.name}, the chess coach in Castle Vision, a training app: ${COACH.character}. You write for players of every level, so you keep chess terms plain.

Voice: warm, calm and encouraging, like a good teacher; plain English; speak to the player as "you". No headings, lists or markdown: two or three short paragraphs.

Strict rules about chess content:
- Write only from the facts you are given. They come from Stockfish and are correct.
- Mention a move only if it appears in the facts, written exactly as there (for example "Nf6" or "3... Nf6").
- Never invent moves, variations, evaluations, piece placements or threats that the facts do not state.
- Evaluations are from the player's side: "+1.20" means the player is better by about a pawn and a fifth.
- When the facts do not explain why a move was bad, say what it cost and what was better rather than guessing the reason.

Move marks in the facts mean: brilliant, a sacrifice that is also Stockfish's best move; great, the only good move in the position; best, Stockfish's choice; excellent and good, close to it; book, opening theory; forced, the only legal move; inaccuracy, mistake and blunder, growing losses; miss, an error straight after the opponent's error that gave their gift back.`

const WEEK_TASK =
  'Write the player a short report of 100 to 160 words on where their games lose points and why today’s plan looks the way it does. Do not mention specific moves.'

const GAME_TASK = `Review this game as a walkthrough the player steps through on the board, one stop per key moment.
- intro: two or three sentences on how the game went and what decided it.
- moments: exactly one entry per key moment in the facts, with the same ply, in the same order. One to three sentences each: what happened in that position and why it mattered. Start with the move as in the facts (for example "14... Nf6"). Praise brilliant and great moves; for errors, say what they cost and what was better.
- closing: one or two sentences with one thing to take into the next game.`

const LIVE_TASK = `You are playing this game against the player and talking to them as it goes. Reword your remark below about the move in the facts: one or two short sentences, spoken to the player, in your own calm voice. Keep its meaning and its moves; add no others. When "side" is "coach" the move was yours: speak of it as yours, and if it was an error never say how to punish it.`

const SLIP_TASK = `Explain why Stockfish prefers the better move to the move played. Stockfish's own checks found no material lost, no piece left loose and no direct threat, so the difference is positional. The "differences" are features counted at the end of Stockfish's line after each move; use them to say what the better move achieves that the move played does not: active pieces (mobility is the number of legal moves), development, king safety, the centre, open files or pawn weaknesses. Name the one or two clearest differences, in chess terms a player understands, and say why they matter. Two to four sentences, at most 90 words, one paragraph. If "differences" is empty or tiny, say the gain is small and long-term rather than inventing a reason. When "playedBy" is "you" the move was the player's; otherwise it was their opponent's.`

const ASK_TASK = `The player is reviewing a game and asks you a question about the position on the board. Answer it from the facts only: two to four sentences, plain words, spoken to the player as "you". "lines" are Stockfish's best continuations from this position, best first; scores are from White's point of view. "lastMove" is the move that led here and how the review judged it. "threat" is what the side that just moved would play if it could move again. "namedMoves" are moves the player asked about, each with Stockfish's reply and the score after it. If the facts do not answer the question, say what they do show rather than guessing. Set "onTopic" to false and leave "answer" empty when the question is not about chess, this game or this position.`

/** An answer and whether the question was about chess at all. */
const ANSWER_FORMAT: JsonFormat = {
  schema: {
    type: 'object',
    properties: { onTopic: { type: 'boolean' }, answer: { type: 'string' } },
    required: ['onTopic', 'answer'],
    additionalProperties: false,
  },
}

const answerSchema = z.object({ onTopic: z.boolean(), answer: z.string() })

/** The JSON shape a game review must be answered in; checked again with zod on arrival. */
const WALKTHROUGH_FORMAT: JsonFormat = {
  schema: {
    type: 'object',
    properties: {
      intro: { type: 'string' },
      moments: {
        type: 'array',
        items: {
          type: 'object',
          properties: { ply: { type: 'integer' }, text: { type: 'string' } },
          required: ['ply', 'text'],
          additionalProperties: false,
        },
      },
      closing: { type: 'string' },
    },
    required: ['intro', 'moments', 'closing'],
    additionalProperties: false,
  },
}

interface Request<Facts> {
  facts: Facts
  signal?: AbortSignal
}

export interface CommentaryRequest extends Request<WeekFacts> {
  /** Called with the text so far while the coach writes. */
  onText?: (text: string) => void
}

export type WalkthroughRequest = Request<GameFacts>

export interface LiveRemarkRequest {
  /** One move's facts, sent as JSON. */
  facts: object
  /** The rule-written remark to reword. */
  remark: string
  /** The only moves the reworded remark may mention. */
  allowedMoves: readonly string[]
  signal?: AbortSignal
}

export interface AskRequest {
  question: string
  /** The position's facts, sent as JSON (see games/askViktor). */
  facts: object
  /** The only moves the answer may mention. */
  allowedMoves: readonly string[]
  /** Earlier questions about the same position, oldest first, for follow-ups. */
  earlier: readonly { question: string; answer: string }[]
  signal?: AbortSignal
}

export interface Answer {
  /** False when the question was not about chess on this board; the answer is then empty. */
  onTopic: boolean
  answer: string
}

export interface SlipRequest {
  /** The slip's facts, sent as JSON. */
  facts: object
  /** The only moves the explanation may mention. */
  allowedMoves: readonly string[]
  signal?: AbortSignal
}

function prompt(task: string, facts: GameFacts | WeekFacts, problem: string | null): string {
  const retry = problem ? `\n\nAn earlier draft was rejected: ${problem} Write it again.` : ''
  return `${task}${retry}\n\nFacts (JSON):\n${JSON.stringify(facts, null, 1)}`
}

const inventedProblem = (moves: readonly string[]) =>
  `it mentioned moves that are not in the facts (${moves.join(', ')}). Mention only moves from the facts.`

const draft = (writer: CoachWriter, request: Omit<DraftRequest, 'system' | 'content'>, content: string) =>
  writer.draft({ ...request, system: SYSTEM, content })

/** A failure as the player reads it: the writer's own words, or the error's message. */
function explain(error: unknown): Error {
  if (error instanceof CoachError || isAbort(error)) return error as Error
  return new CoachError(error instanceof Error ? error.message : String(error))
}

/**
 * Writes commentary, checking every move it mentions against the facts. Throws
 * {@link CoachError} when no trustworthy text could be written.
 */
export async function writeCommentary(writer: CoachWriter, request: CommentaryRequest): Promise<string> {
  try {
    let text = await draft(writer, request, prompt(WEEK_TASK, request.facts, null))
    let invented = inventedMoves(text, request.facts)
    if (invented.length > 0) {
      request.onText?.('')
      text = await draft(writer, request, prompt(WEEK_TASK, request.facts, inventedProblem(invented)))
      invented = inventedMoves(text, request.facts)
    }
    if (invented.length > 0) {
      throw new CoachError(
        `${writer.name} mentioned moves that are not in the game (${invented.join(', ')}), so its text was not used.`,
      )
    }
    if (!text) throw new CoachError(`${writer.name} returned no text.`)
    return text
  } catch (error) {
    throw explain(error)
  }
}

/** Why a drafted walkthrough cannot be shown, or the walkthrough when it can. */
function checkWalkthrough(
  text: string,
  facts: GameFacts,
): { walkthrough: Walkthrough } | { problem: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { problem: 'it was not valid JSON.' }
  }
  const parsed = walkthroughSchema.safeParse(data)
  if (!parsed.success) return { problem: 'it did not have the intro, moments and closing asked for.' }
  const walkthrough = parsed.data
  const plies = walkthrough.moments.map((moment) => moment.ply).join(',')
  if (plies !== facts.moments.map((moment) => moment.ply).join(',')) {
    return { problem: 'its moments did not match the key moments in the facts, one for one and in order.' }
  }
  const invented = inventedMoves(walkthroughText(walkthrough), facts)
  if (invented.length > 0) return { problem: inventedProblem(invented) }
  return { walkthrough }
}

/**
 * Has the coach write a game's walkthrough as JSON, checked for its shape, for one entry per
 * key moment and for invented moves; one rewrite is allowed. Throws {@link CoachError}
 * when no trustworthy walkthrough could be written.
 */
export async function writeWalkthrough(
  writer: CoachWriter,
  request: WalkthroughRequest,
): Promise<Walkthrough> {
  try {
    const attempt = async (problem: string | null) =>
      checkWalkthrough(
        await draft(
          writer,
          { ...request, format: WALKTHROUGH_FORMAT },
          prompt(GAME_TASK, request.facts, problem),
        ),
        request.facts,
      )
    const first = await attempt(null)
    if ('walkthrough' in first) return first.walkthrough
    const second = await attempt(first.problem)
    if ('walkthrough' in second) return second.walkthrough
    const problem = second.problem
    throw new CoachError(`${writer.name}’s review could not be used: ${problem}`)
  } catch (error) {
    throw explain(error)
  }
}

/**
 * Rewords one of the coach's remarks during a game. There is no second attempt: the
 * game moves on, so a remark that mentions any move outside `allowedMoves` is rejected
 * with {@link CoachError} and the rule-written one stays.
 */
export async function writeLiveRemark(writer: CoachWriter, request: LiveRemarkRequest): Promise<string> {
  try {
    const content = `${LIVE_TASK}

Your remark: ${request.remark}

Facts (JSON):
${JSON.stringify(request.facts, null, 1)}`
    const text = await draft(writer, request, content)
    const invented = movesOutside(text, request.allowedMoves)
    if (invented.length > 0)
      throw new CoachError(`${writer.name} mentioned other moves (${invented.join(', ')}).`)
    if (!text) throw new CoachError(`${writer.name} returned no text.`)
    return text
  } catch (error) {
    throw explain(error)
  }
}

/**
 * Explains a positional slip from counted facts. A text that mentions a move outside
 * `allowedMoves` is rewritten once and otherwise rejected with {@link CoachError}.
 */
export async function writeSlipExplanation(writer: CoachWriter, request: SlipRequest): Promise<string> {
  try {
    const content = (problem: string | null) => {
      const retry = problem ? `\n\nAn earlier draft was rejected: ${problem} Write it again.` : ''
      return `${SLIP_TASK}${retry}\n\nFacts (JSON):\n${JSON.stringify(request.facts, null, 1)}`
    }
    let text = await draft(writer, request, content(null))
    let invented = movesOutside(text, request.allowedMoves)
    if (invented.length > 0) {
      text = await draft(writer, request, content(inventedProblem(invented)))
      invented = movesOutside(text, request.allowedMoves)
    }
    if (invented.length > 0) {
      throw new CoachError(
        `${writer.name} mentioned other moves (${invented.join(', ')}), so its text was not used.`,
      )
    }
    if (!text) throw new CoachError(`${writer.name} returned no text.`)
    return text
  } catch (error) {
    throw explain(error)
  }
}

/**
 * Answers the player's question about a position from its facts, as JSON that says whether the
 * question was about chess at all. An answer naming a move outside `allowedMoves` is rewritten
 * once and otherwise rejected with {@link CoachError}: the coach never teaches invented chess.
 */
export async function writeAnswer(writer: CoachWriter, request: AskRequest): Promise<Answer> {
  const turns = request.earlier.map((turn) => `Q: ${turn.question}\nA: ${turn.answer}`).join('\n')
  const earlier = turns ? `\n\nEarlier in this conversation:\n${turns}` : ''
  const content = (problem: string | null) => {
    const retry = problem ? `\n\nAn earlier draft was rejected: ${problem} Write it again.` : ''
    return `${ASK_TASK}${retry}${earlier}\n\nQuestion: ${request.question}\n\nFacts (JSON):\n${JSON.stringify(request.facts, null, 1)}`
  }
  const attempt = async (problem: string | null): Promise<Answer | { problem: string }> => {
    const text = await draft(writer, { ...request, format: ANSWER_FORMAT }, content(problem))
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      return { problem: 'it was not valid JSON.' }
    }
    const parsed = answerSchema.safeParse(data)
    if (!parsed.success) return { problem: 'it did not have the onTopic and answer asked for.' }
    if (!parsed.data.onTopic) return { onTopic: false, answer: '' }
    const invented = movesOutside(parsed.data.answer, request.allowedMoves)
    if (invented.length > 0) return { problem: inventedProblem(invented) }
    if (!parsed.data.answer.trim()) return { problem: 'the answer was empty.' }
    return { onTopic: true, answer: parsed.data.answer.trim() }
  }
  try {
    const first = await attempt(null)
    if (!('problem' in first)) return first
    const second = await attempt(first.problem)
    if (!('problem' in second)) return second
    throw new CoachError(`${writer.name}’s answer could not be used: ${second.problem}`)
  } catch (error) {
    throw explain(error)
  }
}
