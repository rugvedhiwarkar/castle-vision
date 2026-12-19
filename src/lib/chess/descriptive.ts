import { Chess, type Move, type PieceSymbol } from 'chess.js'

/**
 * Reads English descriptive notation, as in chess books before the 1970s ("P-K4",
 * "Kt-KB3", "BxKt", "QR-Q1", "R(R2)-K2", "Castles", "Q-R5ch"), by matching it against the
 * legal moves of the position: such a move names the piece, the kind of square and often
 * only half the file, and the position settles the rest. A move that still matches more
 * than one legal move is refused rather than guessed.
 */

export type DescriptiveResult =
  | { ok: true; san: string; uci: string }
  | { ok: false; reason: 'unreadable' | 'illegal' | 'ambiguous'; candidates: readonly string[] }

type Wing = 'Q' | 'K' | null

/** Piece letters as written (Kt or N for the knight). */
const PIECES: Readonly<Record<string, PieceSymbol>> = {
  K: 'k',
  Q: 'q',
  R: 'r',
  B: 'b',
  Kt: 'n',
  N: 'n',
  P: 'p',
}

/** Files named after the piece that starts on them, from the queen's rook to the king's rook. */
const FILES_OF: Readonly<Record<string, readonly string[]>> = {
  R: ['a', 'h'],
  Kt: ['b', 'g'],
  N: ['b', 'g'],
  B: ['c', 'f'],
  Q: ['d'],
  K: ['e'],
}

const onWing = (files: readonly string[], wing: Wing): string[] =>
  files.filter((file) => wing === null || (wing === 'Q' ? file <= 'd' : file >= 'e'))

/** A square spec such as "K4", "QB3", "Kt5", "Q sq": the squares it can mean for `color`. */
function squaresOf(spec: string, color: 'w' | 'b'): string[] | null {
  const match = /^(Q|K)?(R|Kt|N|B|Q|K)?(?:\s*)([1-8]|sq)?$/.exec(spec)
  if (!match) return null
  const [, first, second, rankText] = match
  // "K4" and "Q4" name the king's and queen's files themselves; "KB4" names the king's bishop's file.
  const name = second ?? first
  const wing: Wing = second && first ? (first as Wing) : null
  if (!name) return null
  const files = onWing(FILES_OF[name] ?? [], wing)
  if (rankText === undefined)
    return files.flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}`))
  const relative = rankText === 'sq' ? 1 : Number(rankText)
  const rank = color === 'w' ? relative : 9 - relative
  return files.map((file) => `${file}${rank}`)
}

interface PieceSpec {
  type: PieceSymbol
  /** For a pawn: the files it may stand on ("KBP" is the pawn on the f-file). */
  files: readonly string[] | null
  /** For a piece: the wing it started on ("QR" is the rook that began on the queen's side). */
  wing: Wing
}

/** A piece spec such as "Kt", "QR", "KBP", "P". */
function pieceOf(spec: string): PieceSpec | null {
  const pawn = /^(Q|K)?(R|Kt|N|B|Q|K)?P$/.exec(spec)
  if (pawn) {
    const [, first, second] = pawn
    const name = second ?? first
    if (!name) return { type: 'p', files: null, wing: null }
    return {
      type: 'p',
      files: onWing(FILES_OF[name] ?? [], second && first ? (first as Wing) : null),
      wing: null,
    }
  }
  const piece = /^(Q|K)?(R|Kt|N|B)$/.exec(spec)
  if (piece) {
    const [, wing, name] = piece
    const type = PIECES[name ?? '']
    return type ? { type, files: null, wing: (wing as Wing | undefined) ?? null } : null
  }
  const royal = /^(K|Q)$/.exec(spec)
  if (royal) return { type: PIECES[royal[1] ?? ''] ?? 'k', files: null, wing: null }
  return null
}

/**
 * Strips annotations and fixes common scanning slips: l or I for the digit 1 ("K-Bl"),
 * capitals inside a piece or a capture ("KT", "PXB"), and a space inside a piece ("Q Kt").
 */
function clean(text: string): { body: string; check: boolean; mate: boolean } {
  let body = text
    .trim()
    .replace(/[!?]+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/KT/g, 'Kt')
    .replace(/([A-Za-z)])X([A-Z(])/g, '$1x$2')
    .replace(/\b([QK]) (Kt|R|B)\b/g, '$1$2')
    .replace(/\b(double|dis\.?) ch/g, 'ch')
    .replace(/,/g, '')
    // "R-(B5)B7": the origin printed after the dash.
    .replace(/^(\w+)-\(([^)]+)\)/, '$1($2)-')
  const mate = /\bmate\b|#/.test(body)
  const check = mate || /(dis\.?\s*)?ch\.?$|\+$/.test(body)
  body = body
    .replace(/\bmate\b|#/g, '')
    .replace(/(dis\.?\s*)?ch\.?$/, '')
    .replace(/\+$/, '')
    .replace(/\be\.?\s?p\.?$/, '')
    .trim()
    .replace(/\.$/, '')
    .replace(/([A-Za-z])[lI]\b/g, '$11')
  return { body, check, mate }
}

const fromSquare = (move: Move) => move.from as string

const fail = (
  reason: 'unreadable' | 'illegal' | 'ambiguous',
  moves: readonly Move[] = [],
): Extract<DescriptiveResult, { ok: false }> => ({
  ok: false,
  reason,
  candidates: moves.map((move) => move.san),
})

/**
 * Where each knight, bishop and rook began, by the square it stands on now: the file it
 * started on decides whether it is the queen's or the king's piece.
 */
export type HomeFiles = ReadonlyMap<string, string>

/** A piece's wing: from where it started when that is known, otherwise from where it stands. */
const wingOf = (square: string, homes: HomeFiles | undefined): Wing => {
  const file = homes?.get(square) ?? square[0] ?? ''
  return file <= 'd' ? 'Q' : 'K'
}

/**
 * Converts one move in descriptive notation, played in `fen`, to SAN and UCI. `homes` tells
 * apart the queen's and king's pieces ("QKt-K2"); without it, the wing they stand on decides.
 */
export function descriptiveToSan(fen: string, text: string, homes?: HomeFiles): DescriptiveResult {
  const chess = new Chess(fen)
  const color = chess.turn()
  const legal = chess.moves({ verbose: true })
  const { body, check, mate } = clean(text)

  let candidates: Move[]
  const castle = /^(?:castles?|o-o(-o)?)\s*\(?(QR|KR|Q|K)?\)?$/i.exec(body)
  if (castle) {
    const long = castle[1] !== undefined || castle[2] === 'QR' || castle[2] === 'Q'
    const castles = legal.filter((move) => move.isKingsideCastle() || move.isQueensideCastle())
    const wanted = castles.filter((move) => (long ? move.isQueensideCastle() : move.isKingsideCastle()))
    // A plain "Castles" means the short side, unless only the long side is possible.
    candidates = wanted.length > 0 || castle[2] !== undefined || castle[1] !== undefined ? wanted : castles
  } else {
    const move =
      // A promotion is set off by "=", a bracket or a space ("P-Q8=Q"), so "BxQKt" stays a capture.
      /^([QK]?(?:R|Kt|N|B)?P?|[KQ])(?:\(([^)]+)\))?\s*([-x:])\s*(.+?)(?:\s*(?:=|\(|\s)\s*(Q|R|B|Kt|N)\)?)?$/.exec(
        body,
      )
    if (!move) return fail('unreadable')
    const [, pieceSpec = '', originSpec, kind, targetSpec = '', promotion] = move
    const mover = pieceOf(pieceSpec)
    if (!mover) return fail('unreadable')
    const origin = originSpec ? squaresOf(originSpec, color) : null
    if (originSpec && !origin) return fail('unreadable')

    candidates = legal.filter(
      (candidate) =>
        candidate.piece === mover.type &&
        (mover.files === null || mover.files.includes(fromSquare(candidate)[0] ?? '')) &&
        (mover.wing === null || wingOf(fromSquare(candidate), homes) === mover.wing) &&
        (origin === null || origin.includes(fromSquare(candidate))),
    )
    if (kind === '-') {
      const squares = squaresOf(targetSpec, color)
      if (!squares) return fail('unreadable')
      const onSquare = candidates.filter((candidate) => squares.includes(candidate.to))
      const quiet = onSquare.filter((candidate) => !candidate.captured)
      // Old printings sometimes write a capture as a plain move ("R-Q8ch" taking a rook).
      candidates = quiet.length > 0 ? quiet : onSquare
    } else {
      // A capture names what is taken ("BxKt", "PxQP"), sometimes with its square ("RxP(K5)").
      const parts = /^([^(]+?)(?:\s*\(([^)]+)\))?$/.exec(targetSpec)
      const victim = parts?.[1] ? pieceOf(parts[1]) : null
      const square = parts?.[2] ? squaresOf(parts[2], color) : squaresOf(targetSpec, color)
      if (!victim && !square) return fail('unreadable')
      candidates = candidates.filter(
        (candidate) =>
          candidate.captured !== undefined &&
          (victim === null || candidate.captured === victim.type) &&
          (victim?.files == null || victim.files.includes(candidate.to[0] ?? '')) &&
          (victim?.wing == null || wingOf(candidate.to, homes) === victim.wing) &&
          (square === null || (parts?.[2] === undefined && victim !== null) || square.includes(candidate.to)),
      )
    }
    if (promotion) candidates = candidates.filter((candidate) => candidate.promotion === PIECES[promotion])
    else if (candidates.some((candidate) => candidate.promotion)) {
      // Old books often leave a queening unmarked: it means a queen.
      candidates = candidates.filter((candidate) => !candidate.promotion || candidate.promotion === 'q')
    }
  }

  if (candidates.length > 1 && check) {
    const checking = candidates.filter((candidate) =>
      mate ? candidate.san.endsWith('#') : /[+#]$/.test(candidate.san),
    )
    if (checking.length > 0) candidates = checking
  }
  if (candidates.length > 1 && !check) {
    const quiet = candidates.filter((candidate) => !/[+#]$/.test(candidate.san))
    if (quiet.length > 0) candidates = quiet
  }
  const [only] = candidates
  if (!only) return fail('illegal')
  if (candidates.length > 1) return fail('ambiguous', candidates)
  return { ok: true, san: only.san, uci: `${only.from}${only.to}${only.promotion ?? ''}` }
}

export interface ReplayedGame {
  sans: string[]
  /** Position after the last move that could be read. */
  fen: string
  /** The first move that could not be read, if any. */
  error: { ply: number; text: string; result: Extract<DescriptiveResult, { ok: false }> } | null
  /** Ambiguous moves settled by which choice lets the rest of the game be replayed. */
  settled: { ply: number; text: string; san: string; candidates: readonly string[] }[]
}

const TRACKED: ReadonlySet<PieceSymbol> = new Set(['r', 'n', 'b'])

/** Every knight, bishop and rook of `fen`, starting from the file it stands on. */
function homesOf(chess: Chess): Map<string, string> {
  const homes = new Map<string, string>()
  for (const row of chess.board()) {
    for (const piece of row)
      if (piece && TRACKED.has(piece.type)) homes.set(piece.square, piece.square[0] ?? '')
  }
  return homes
}

/** Follows the pieces through `move`, castling's rook included. */
function moveHomes(homes: Map<string, string>, move: Move): void {
  const home = homes.get(move.from)
  homes.delete(move.to)
  homes.delete(move.from)
  if (home !== undefined && !move.promotion) homes.set(move.to, home)
  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    const rank = move.from[1] ?? '1'
    const [rookFrom, rookTo] = move.isKingsideCastle() ? [`h${rank}`, `f${rank}`] : [`a${rank}`, `d${rank}`]
    const rookHome = homes.get(rookFrom)
    homes.delete(rookFrom)
    if (rookHome !== undefined) homes.set(rookTo, rookHome)
  }
}

function replayFrom(
  fen: string,
  initialHomes: ReadonlyMap<string, string>,
  moves: readonly string[],
  offset: number,
): ReplayedGame {
  const chess = new Chess(fen)
  const homes = new Map(initialHomes)
  const sans: string[] = []
  const settled: ReplayedGame['settled'] = []
  for (const [index, text] of moves.entries()) {
    const ply = offset + index + 1
    const result = descriptiveToSan(chess.fen(), text, homes)
    let san: string | null = result.ok ? result.san : null
    if (!result.ok && result.reason === 'ambiguous') {
      // Try each reading: the one that lets the rest of the game go on furthest is the move played.
      const rest = moves.slice(index + 1)
      const reach = result.candidates.map((candidate) => {
        const trial = new Chess(chess.fen())
        const trialHomes = new Map(homes)
        moveHomes(trialHomes, trial.move(candidate))
        const sequel = replayFrom(trial.fen(), trialHomes, rest, ply)
        return { candidate, moves: sequel.sans.length }
      })
      const furthest = Math.max(...reach.map((entry) => entry.moves))
      const best = reach.filter((entry) => entry.moves === furthest)
      if (best.length === 1 && best[0]) {
        san = best[0].candidate
        settled.push({ ply, text, san, candidates: result.candidates })
      }
    }
    if (san === null) {
      const failure = result.ok ? fail('illegal') : result
      return { sans, fen: chess.fen(), error: { ply, text, result: failure }, settled }
    }
    moveHomes(homes, chess.move(san))
    sans.push(san)
  }
  return { sans, fen: chess.fen(), error: null, settled }
}

/**
 * Replays a game written in descriptive notation, stopping at the first move it cannot read.
 * A move that could be either of two moves is settled by the rest of the game: the reading
 * after which the following moves stay legal the longest is the one played.
 */
export function replayDescriptive(startFen: string, moves: readonly string[]): ReplayedGame {
  return replayFrom(startFen, homesOf(new Chess(startFen)), moves, 0)
}
