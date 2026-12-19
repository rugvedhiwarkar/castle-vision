/**
 * Reading Lichess's database dumps, which are published as seekable zstd.
 */
import { zstdDecompressSync } from 'node:zlib'

const ZSTD_FRAME_MAGIC = 0xfd2fb528
const isSkippableMagic = (magic: number): boolean => (magic & 0xfffffff0) === 0x184d2a50

/**
 * Splits a zstd file into its data frames. Lichess publishes *seekable* zstd, which
 * interleaves skippable frames (seek tables) that Node's decompressor rejects, so frame
 * boundaries are found by walking the block headers (RFC 8878 §3.1).
 */
function* zstdDataFrames(buffer: Buffer): Generator<Buffer> {
  let offset = 0
  while (offset < buffer.length) {
    const magic = buffer.readUInt32LE(offset)
    if (isSkippableMagic(magic)) {
      offset += 8 + buffer.readUInt32LE(offset + 4)
      continue
    }
    if (magic !== ZSTD_FRAME_MAGIC) {
      throw new Error(`Unknown zstd frame magic 0x${magic.toString(16)} at byte ${offset}`)
    }

    const descriptor = buffer.readUInt8(offset + 4)
    const contentSizeFlag = descriptor >> 6
    const singleSegment = (descriptor >> 5) & 1
    const hasChecksum = (descriptor >> 2) & 1
    const dictionaryIdBytes = [0, 1, 2, 4][descriptor & 3] ?? 0
    const contentSizeBytes = [singleSegment, 2, 4, 8][contentSizeFlag] ?? 0
    let cursor = offset + 5 + (singleSegment ? 0 : 1) + dictionaryIdBytes + contentSizeBytes

    for (let last = 0; !last;) {
      const header = buffer.readUIntLE(cursor, 3)
      last = header & 1
      const type = (header >> 1) & 3
      if (type === 3) throw new Error(`Reserved zstd block type at byte ${cursor}`)
      cursor += 3 + (type === 1 ? 1 : header >>> 3)
    }
    if (hasChecksum) cursor += 4

    yield buffer.subarray(offset, cursor)
    offset = cursor
  }
}

/** Decompresses frame by frame and yields complete lines. */
export function* zstdLines(buffer: Buffer): Generator<string> {
  const decoder = new TextDecoder()
  let carry = ''
  for (const frame of zstdDataFrames(buffer)) {
    const lines = (carry + decoder.decode(zstdDecompressSync(frame), { stream: true })).split('\n')
    carry = lines.pop() ?? ''
    yield* lines
  }
  carry += decoder.decode()
  if (carry) yield carry
}
