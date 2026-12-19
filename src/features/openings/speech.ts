/**
 * Turns the coach's written lines into text a speech engine reads naturally: chess
 * notation becomes words ("5.Nf3" → "knight f3", "8.exf6" → "e takes f6", "O-O" →
 * "castles"), move numbers and annotation marks are dropped. Bare squares ("e5") are
 * already read well and are left alone.
 */

const PIECES: Readonly<Record<string, string>> = {
  K: 'king',
  Q: 'queen',
  R: 'rook',
  B: 'bishop',
  N: 'knight',
}

/**
 * A move in SAN, optionally with a move number ("5.", "5...", "...") and annotations.
 * Pawn moves without a number, capture, promotion or check sign ("d5") are squares as far
 * as speech goes; "h4+" and "e8=Q" can only be moves.
 * Groups: move number, SAN, check sign.
 */
export const MOVE_IN_TEXT =
  /(?<![\w-])(\d+\.(?:\.\.)?\s?|\.\.\.)?(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8]=[QRBN]|[a-h][1-8](?=[+#])|(?<=\.\s?)[a-h][1-8](?:=[QRBN])?)([+#])?[!?]*(?![\w-])/g

function spokenMove(san: string): string {
  if (san === 'O-O') return 'castles'
  if (san === 'O-O-O') return 'castles queenside'
  const promotion = /=([QRBN])$/.exec(san)
  const body = promotion ? san.slice(0, -2) : san
  const target = body.slice(-2)
  const capture = body.includes('x')
  const piece = PIECES[body.charAt(0)]
  const from = (piece ? body.slice(1, -2) : body.slice(0, -2)).replace('x', '')
  let words: string
  if (piece) {
    words = from
      ? `${piece} from ${from} ${capture ? 'takes' : 'to'} ${target}`
      : `${piece} ${capture ? 'takes ' : ''}${target}`
  } else {
    words = capture ? `${from} takes ${target}` : target
  }
  return promotion ? `${words}, promoting to a ${PIECES[promotion[1] ?? 'Q']}` : words
}

export function speakable(text: string): string {
  return text
    .replace(
      MOVE_IN_TEXT,
      (
        match: string,
        _number: string | undefined,
        san: string,
        check: string | undefined,
        offset: number,
      ) => {
        const suffix = check === '#' ? ', checkmate' : check === '+' ? ', check' : ''
        // "5.Nf3! Develop…": an annotated move that ends a sentence keeps a full stop, for the pause.
        const endsSentence = /[!?]$/.test(match) && /^\s+[A-Z]/.test(text.slice(offset + match.length))
        return `${spokenMove(san)}${suffix}${endsSentence ? '.' : ''}`
      },
    )
    .replace(/\s+/g, ' ')
    .trim()
}
