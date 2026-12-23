import { z } from 'zod'

/**
 * A part of the cloud save as it travels: gzip-compressed JSON of its items, each the text it is stored as on a device
 * and when it was saved. The server stores the bytes as they come; only devices read them.
 */

export const SAVE_FORMAT = 'castle-vision-save'

const partSchema = z.object({
  format: z.literal(SAVE_FORMAT),
  version: z.literal(1),
  items: z.record(z.string(), z.object({ value: z.string(), savedAt: z.number() })),
})

export interface Item {
  value: string
  savedAt: number
}

async function pipe(
  bytes: BufferSource,
  transform: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const stream = new Blob([bytes]).stream().pipeThrough(transform)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export async function encodePart(items: ReadonlyMap<string, Item>): Promise<Uint8Array<ArrayBuffer>> {
  const body = { format: SAVE_FORMAT, version: 1, items: Object.fromEntries(items) }
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(body)), new CompressionStream('gzip'))
  return new Uint8Array(bytes)
}

export class SaveFormatError extends Error {
  override name = 'SaveFormatError'
}

/** The items of a downloaded part. Throws {@link SaveFormatError} for a part a newer version wrote, or a broken one. */
export async function decodePart(bytes: ArrayBuffer): Promise<Map<string, Item>> {
  let data: unknown
  try {
    data = JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('gzip'))))
  } catch {
    throw new SaveFormatError('The cloud save could not be read.')
  }
  const parsed = partSchema.safeParse(data)
  if (!parsed.success)
    throw new SaveFormatError('The cloud save was made by a newer version of Castle Vision.')
  return new Map(Object.entries(parsed.data.items))
}

/** An item's fingerprint: the first 128 bits of its SHA-256, plenty to tell versions of one item apart. */
export async function fingerprint(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
  return Array.from(digest.subarray(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
