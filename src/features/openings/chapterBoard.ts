import type { CompiledChapter } from './repertoire'

/** A chapter at a glance: where its lines branch, or where its first example starts when they share no moves. */
export function chapterBoard(compiled: CompiledChapter | undefined) {
  const move = compiled?.trunk.at(-1)
  return {
    fen: move?.fenAfter ?? compiled?.lines[0]?.moves[0]?.fenBefore,
    lastMove: move ? ([move.uci.from, move.uci.to] as const) : null,
  }
}
