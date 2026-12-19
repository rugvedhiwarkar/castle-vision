import { isSquare, type Square } from './square'

/**
 * A PGN reader for annotated study material: headers, comments, variations, NAGs and the
 * `[%cal …]` / `[%csl …]` drawing commands written by Lichess and ChessBase. Other `[%name value]`
 * commands are kept by name; consecutive comments are kept as separate paragraphs. Moves are
 * kept as SAN and not checked for legality here; replaying them is the caller's concern,
 * so this module stays free of chess rules.
 */

export type ShapeBrush = 'green' | 'red' | 'blue' | 'yellow'

/** An arrow (`dest` set) or a circled square. */
export interface PgnShape {
  orig: Square
  dest?: Square
  brush: ShapeBrush
}

export interface PgnNode {
  san: string
  /** Comment written before the move, at the start of a variation: "( {Or} 3...d6 )". */
  intro: string
  introShapes: PgnShape[]
  /** Comment written after the move; separate comments are paragraphs joined by a blank line. */
  comment: string
  shapes: PgnShape[]
  /** `shapes` by paragraph of `comment`, see {@link addComment}. */
  paragraphShapes: PgnShape[][]
  /** `[%name value]` commands in the comment after the move, other than drawings. */
  commands: Record<string, string>
  /** Numeric annotation glyphs; suffixes such as `!?` are converted to their NAG. */
  nags: number[]
  /** The first child continues the line; any others are variations. */
  children: PgnNode[]
}

export interface PgnGame {
  headers: Record<string, string>
  /** Comment written before the first move. */
  comment: string
  shapes: PgnShape[]
  /** `shapes` by paragraph of `comment`, see {@link addComment}. */
  paragraphShapes: PgnShape[][]
  children: PgnNode[]
}

export class PgnSyntaxError extends SyntaxError {
  override name = 'PgnSyntaxError'
}

const SUFFIX_NAGS: Readonly<Record<string, number>> = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 }
const BRUSHES: Readonly<Record<string, ShapeBrush>> = { G: 'green', R: 'red', B: 'blue', Y: 'yellow' }
const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*'])

type Token =
  | { kind: 'comment'; text: string }
  | { kind: 'open' }
  | { kind: 'close' }
  | { kind: 'nag'; value: number }
  | { kind: 'san'; text: string }

function parseShape(spec: string, withDest: boolean): PgnShape {
  const brush = BRUSHES[spec.charAt(0)]
  const orig = spec.slice(1, 3)
  const dest = spec.slice(3, 5)
  const valid = brush !== undefined && isSquare(orig) && (withDest ? isSquare(dest) : dest === '')
  if (!valid || spec.length !== (withDest ? 5 : 3)) throw new PgnSyntaxError(`Invalid shape "${spec}"`)
  return withDest && isSquare(dest) ? { orig, dest, brush } : { orig, brush }
}

/** Splits a raw comment into its prose, its drawings and its other commands. */
function parseComment(raw: string): { text: string; shapes: PgnShape[]; commands: Record<string, string> } {
  const shapes: PgnShape[] = []
  const commands: Record<string, string> = {}
  const text = raw
    .replace(/\[%(\w+)\s*([^\]]*)\]/g, (_, command: string, value: string) => {
      if (command === 'cal' || command === 'csl') {
        for (const spec of value.split(',')) {
          const trimmed = spec.trim()
          if (trimmed) shapes.push(parseShape(trimmed, command === 'cal'))
        }
      } else {
        commands[command] = value.replace(/\s+/g, ' ').trim()
      }
      return ' '
    })
    .replace(/\s+/g, ' ')
    .trim()
  return { text, shapes, commands }
}

function* tokenize(movetext: string): Generator<Token> {
  let i = 0
  while (i < movetext.length) {
    const char = movetext.charAt(i)
    if (/\s/.test(char)) {
      i += 1
    } else if (char === '{') {
      const end = movetext.indexOf('}', i)
      if (end === -1) throw new PgnSyntaxError('Unterminated comment')
      yield { kind: 'comment', text: movetext.slice(i + 1, end) }
      i = end + 1
    } else if (char === ';') {
      const end = movetext.indexOf('\n', i)
      yield { kind: 'comment', text: movetext.slice(i + 1, end === -1 ? undefined : end) }
      i = end === -1 ? movetext.length : end + 1
    } else if (char === '(') {
      yield { kind: 'open' }
      i += 1
    } else if (char === ')') {
      yield { kind: 'close' }
      i += 1
    } else if (char === '$') {
      const match = /^\$(\d+)/.exec(movetext.slice(i))
      if (!match?.[1]) throw new PgnSyntaxError(`Invalid NAG at offset ${i}`)
      yield { kind: 'nag', value: Number(match[1]) }
      i += match[0].length
    } else {
      const match = /^[^\s{}();$]+/.exec(movetext.slice(i))
      const word = match?.[0] ?? char
      i += word.length
      if (RESULTS.has(word)) continue
      // Move numbers ("12." / "12...") may be glued to the move: "12.Nf3".
      const san = word.replace(/^\d+\.*/, '')
      if (!san) continue
      const suffix = /[!?]+$/.exec(san)?.[0]
      const move = suffix ? san.slice(0, -suffix.length) : san
      if (!move) throw new PgnSyntaxError(`Invalid move "${word}"`)
      yield { kind: 'san', text: move }
      if (suffix) {
        const nag = SUFFIX_NAGS[suffix]
        if (nag === undefined) throw new PgnSyntaxError(`Invalid annotation "${suffix}"`)
        yield { kind: 'nag', value: nag }
      }
    }
  }
}

const joinText = (a: string, b: string): string => [a, b].filter(Boolean).join(' ')
const joinParagraphs = (a: string, b: string): string => [a, b].filter(Boolean).join('\n\n')

/**
 * Adds one comment to a move's (or the game's) comment, keeping its drawings with the
 * paragraph they were written in. A comment with only drawings goes with the paragraph
 * before it, or with the first paragraph when it comes first.
 */
function addComment(
  target: { comment: string; shapes: PgnShape[]; paragraphShapes: PgnShape[][] },
  text: string,
  shapes: readonly PgnShape[],
): void {
  const paragraphs = target.comment === '' ? 0 : target.comment.split('\n\n').length
  const byParagraph = target.paragraphShapes
  const last = byParagraph.at(-1)
  // Drawings held from a comment with no prose wait for the first paragraph.
  const held = byParagraph.length > paragraphs
  if ((text === '' || held) && last) last.push(...shapes)
  else byParagraph.push([...shapes])
  target.comment = joinParagraphs(target.comment, text)
  target.shapes.push(...shapes)
}

function splitHeaders(pgn: string): { headers: Record<string, string>; movetext: string } {
  const headers: Record<string, string> = {}
  const movetext = pgn.replace(
    /^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm,
    (_, key: string, value: string) => {
      headers[key] = value.replace(/\\(.)/g, '$1')
      return ''
    },
  )
  return { headers, movetext }
}

/** Parses a single game. Throws {@link PgnSyntaxError} on malformed input. */
export function parsePgn(pgn: string): PgnGame {
  const { headers, movetext } = splitHeaders(pgn)
  const game: PgnGame = { headers, comment: '', shapes: [], paragraphShapes: [], children: [] }

  /**
   * Each frame is an open line: where its next move attaches (`siblings`), and the move
   * it last added. A variation's first move is an alternative to the previous move of
   * the enclosing line, so it attaches to that move's parent.
   */
  interface Frame {
    siblings: PgnNode[]
    parentSiblings: PgnNode[] | null
    last: PgnNode | null
    /** A comment waiting for the variation's first move. */
    intro: { text: string; shapes: PgnShape[] } | null
  }
  const root: Frame = { siblings: game.children, parentSiblings: null, last: null, intro: null }
  const stack: Frame[] = [root]
  const top = (): Frame => stack.at(-1) ?? root

  for (const token of tokenize(movetext)) {
    const frame = top()
    switch (token.kind) {
      case 'san': {
        const node: PgnNode = {
          san: token.text,
          intro: frame.intro?.text ?? '',
          introShapes: frame.intro?.shapes ?? [],
          comment: '',
          shapes: [],
          paragraphShapes: [],
          commands: {},
          nags: [],
          children: [],
        }
        frame.intro = null
        frame.siblings.push(node)
        frame.parentSiblings = frame.siblings
        frame.siblings = node.children
        frame.last = node
        break
      }
      case 'comment': {
        const { text, shapes, commands } = parseComment(token.text)
        const target = frame.last ?? (stack.length === 1 ? game : null)
        if (target) {
          addComment(target, text, shapes)
          if (frame.last) Object.assign(frame.last.commands, commands)
        } else {
          frame.intro = {
            text: joinText(frame.intro?.text ?? '', text),
            shapes: [...(frame.intro?.shapes ?? []), ...shapes],
          }
        }
        break
      }
      case 'nag':
        if (!frame.last) throw new PgnSyntaxError('Annotation glyph before any move')
        frame.last.nags.push(token.value)
        break
      case 'open':
        if (!frame.parentSiblings) throw new PgnSyntaxError('Variation before any move')
        stack.push({ siblings: frame.parentSiblings, parentSiblings: null, last: null, intro: null })
        break
      case 'close':
        if (stack.length === 1) throw new PgnSyntaxError('Unbalanced ")"')
        if (!frame.last) throw new PgnSyntaxError('Empty variation')
        stack.pop()
        break
    }
  }
  if (stack.length !== 1) throw new PgnSyntaxError('Unterminated variation')
  return game
}

/**
 * Parses a file of one or more games, each starting with its own header block. A lesson
 * chapter uses this for several example positions, each from its `[FEN]`.
 */
export function parsePgnGames(pgn: string): PgnGame[] {
  return pgn
    .trim()
    .split(/\r?\n\s*\r?\n(?=\s*\[)/)
    .reduce<string[]>((games, part) => {
      // A header block on its own belongs to the movetext after it.
      const previous = games.at(-1)
      if (previous !== undefined && /^\s*(\[[^\]]*\]\s*)+$/.test(previous))
        games[games.length - 1] = `${previous}\n\n${part}`
      else games.push(part)
      return games
    }, [])
    .map(parsePgn)
}
