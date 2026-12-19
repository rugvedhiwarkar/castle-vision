import type { TreeMove } from './build'

/**
 * Writes a tree as PGN: the first child continues each line, the others become variations.
 * Practical and decisive choices carry `$5` (`!?`), the course's mark for a move chosen on
 * purpose although the engine prefers another.
 */

const DELIBERATE_NAG = '$5'
const LINE_WIDTH = 100

const fullMove = (fen: string): number => Number(fen.split(' ')[5] ?? '1')
const whiteToMove = (fen: string): boolean => fen.split(' ')[1] === 'w'

function moveText(move: TreeMove, numbered: boolean): string {
  const number = fullMove(move.fenBefore)
  const prefix = whiteToMove(move.fenBefore) ? `${number}. ` : numbered ? `${number}... ` : ''
  const nag = move.rule === 'practical' || move.rule === 'decisive' ? ` ${DELIBERATE_NAG}` : ''
  return `${prefix}${move.san}${nag}`
}

function movetext(moves: readonly TreeMove[], numbered: boolean, out: string[]): void {
  const [main, ...variations] = moves
  if (!main) return
  out.push(moveText(main, numbered))
  for (const variation of variations) {
    out.push(`(${moveText(variation, true)}`)
    movetext(variation.children, false, out)
    out.push(')')
  }
  movetext(main.children, variations.length > 0, out)
}

function wrap(tokens: readonly string[]): string {
  const lines: string[] = []
  let line = ''
  for (const token of tokens) {
    const joined = token === ')' || line === '' ? `${line}${token}` : `${line} ${token}`
    if (joined.length > LINE_WIDTH && line !== '') {
      lines.push(line)
      line = token
    } else {
      line = joined
    }
  }
  if (line) lines.push(line)
  return lines.join('\n')
}

export function treePgn(headers: Readonly<Record<string, string>>, moves: readonly TreeMove[]): string {
  const tokens: string[] = []
  movetext(moves, true, tokens)
  const headerText = Object.entries(headers)
    .map(([name, value]) => `[${name} "${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"]`)
    .join('\n')
  return `${headerText}\n\n${wrap([...tokens, '*'])}\n`
}
