import type { CourseDraft } from '../course'
import type { TreeSpec } from '../tree/build'

type Loaders<T> = Record<string, () => Promise<T>>

const fileId = (path: string, suffix: string): string =>
  (path.split('/').at(-1) ?? '').slice(0, -suffix.length)

/**
 * A course's drafts: each tree spec whose PGN and provenance log both exist, in the specs'
 * order. Loaders come from `import.meta.glob` over the course's `drafts/` folder.
 */
export function draftsFrom(
  specs: readonly Pick<TreeSpec, 'id' | 'title'>[],
  pgns: Loaders<string>,
  logs: Loaders<unknown>,
): CourseDraft[] {
  const byId = <T>(loaders: Loaders<T>, suffix: string) =>
    new Map(Object.entries(loaders).map(([path, load]) => [fileId(path, suffix), load]))
  const pgnById = byId(pgns, '.pgn')
  const logById = byId(logs, '.provenance.json')
  return specs.flatMap(({ id, title }) => {
    const pgn = pgnById.get(id)
    const log = logById.get(id)
    if (!pgn || !log) return []
    return [{ id, title, load: async () => ({ pgn: await pgn(), provenance: await log() }) }]
  })
}
