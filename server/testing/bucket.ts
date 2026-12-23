import type { Bucket } from '../env'

/** Cloudflare R2, played by a Map: enough of its behaviour (a listing's first page, batch delete) to test the save's logic. */
export function memoryBucket({ pageSize = 1000 }: { pageSize?: number } = {}): Bucket & {
  objects: Map<string, ArrayBuffer>
} {
  const objects = new Map<string, ArrayBuffer>()
  return {
    objects,
    get: async (key) => {
      const value = objects.get(key)
      return value ? { arrayBuffer: async () => value.slice(0) } : null
    },
    put: async (key, value) => void objects.set(key, value.slice(0)),
    delete: async (keys) => {
      for (const key of typeof keys === 'string' ? [keys] : keys) objects.delete(key)
    },
    list: async ({ prefix }) => ({
      objects: [...objects.keys()]
        .filter((key) => key.startsWith(prefix))
        .toSorted()
        .slice(0, pageSize)
        .map((key) => ({ key })),
    }),
  }
}
