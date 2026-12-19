import type { Color } from '@/lib/chess/square'

/**
 * The text half of the Universal Chess Interface: parsing what Stockfish prints and
 * formatting what it is sent. Engine scores are relative to the side to move; everything
 * leaving this module is from White's point of view, so callers never flip signs.
 */

/** An evaluation from White's point of view. */
export type Score =
  /** Centipawns: +100 is roughly a pawn up for White. */
  | { kind: 'cp'; value: number }
  /** Forced mate: `moves` full moves away (0 when the side to move is already mated). */
  | { kind: 'mate'; moves: number; winner: Color }

export interface EngineLine {
  /** 1 for the best line, 2 for the second best, … */
  rank: number
  depth: number
  score: Score
  /** The principal variation in UCI notation, starting with the move this line recommends. */
  pv: readonly string[]
}

export interface InfoLine extends EngineLine {
  nodes: number | null
  nps: number | null
}

export interface SearchLimits {
  depth?: number
  /** Milliseconds to think. */
  movetime?: number
  nodes?: number
  /** Search until told to stop. Cannot be combined with the other limits. */
  infinite?: boolean
}

const intAfter = (tokens: readonly string[], key: string): number | null => {
  const index = tokens.indexOf(key)
  if (index < 0) return null
  const value = Number.parseInt(tokens[index + 1] ?? '', 10)
  return Number.isFinite(value) ? value : null
}

/**
 * Parses an `info` line that carries a full evaluation. Returns null for progress lines
 * (`currmove`, `string`, …) and for bound scores, which are provisional fail-high or
 * fail-low results that would make a live display flicker.
 */
export function parseInfo(line: string, toMove: Color): InfoLine | null {
  const tokens = line.trim().split(/\s+/)
  if (tokens[0] !== 'info') return null
  const scoreAt = tokens.indexOf('score')
  const depth = intAfter(tokens, 'depth')
  if (scoreAt < 0 || depth === null) return null
  if (tokens.includes('lowerbound') || tokens.includes('upperbound')) return null

  const kind = tokens[scoreAt + 1]
  const raw = Number.parseInt(tokens[scoreAt + 2] ?? '', 10)
  if (!Number.isFinite(raw)) return null
  const sign = toMove === 'white' ? 1 : -1
  let score: Score
  if (kind === 'cp') {
    // `+ 0` turns a negated zero into a plain zero.
    score = { kind: 'cp', value: raw * sign + 0 }
  } else if (kind === 'mate') {
    // "mate 0" means the side to move has been mated; "mate -n" that it gets mated.
    const sideToMoveWins = raw > 0
    const winner: Color = sideToMoveWins === (toMove === 'white') ? 'white' : 'black'
    score = { kind: 'mate', moves: Math.abs(raw), winner }
  } else {
    return null
  }

  const pvAt = tokens.indexOf('pv')
  return {
    rank: intAfter(tokens, 'multipv') ?? 1,
    depth,
    score,
    pv: pvAt < 0 ? [] : tokens.slice(pvAt + 1),
    nodes: intAfter(tokens, 'nodes'),
    nps: intAfter(tokens, 'nps'),
  }
}

/** The move from a `bestmove` line; null when the position has no legal moves. Undefined for other lines. */
export function parseBestMove(line: string): string | null | undefined {
  const tokens = line.trim().split(/\s+/)
  if (tokens[0] !== 'bestmove') return undefined
  const move = tokens[1]
  return move === undefined || move === '(none)' ? null : move
}

export function goCommand(limits: SearchLimits): string {
  if (limits.infinite) return 'go infinite'
  const parts = ['go']
  if (limits.depth !== undefined) parts.push('depth', String(limits.depth))
  if (limits.movetime !== undefined) parts.push('movetime', String(limits.movetime))
  if (limits.nodes !== undefined) parts.push('nodes', String(limits.nodes))
  if (parts.length === 1) throw new RangeError('A search needs a depth, movetime, nodes or infinite limit.')
  return parts.join(' ')
}
