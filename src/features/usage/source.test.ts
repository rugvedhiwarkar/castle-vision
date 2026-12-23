import { describe, expect, it } from 'vitest'
import { USAGE_EVENTS } from '../../../server/usage'
import { LINK_SOURCES, sourceOf } from './source'

describe('sourceOf', () => {
  it('reads the sources we give out, and nothing else', () => {
    expect(sourceOf('?via=reddit')).toBe('reddit')
    expect(sourceOf('?chapter=x&via=Club-Pune')).toBe('club-pune')
    expect(sourceOf('?via=creator-asha1')).toBe('creator-asha1')
    for (const search of [
      '',
      '?via=',
      '?via=asha@example.com',
      '?via=club-',
      '?via=club-a.b',
      '?from=reddit',
    ])
      expect(sourceOf(search)).toBeNull()
  })

  it('names only sources the server accepts', () => {
    for (const source of [...LINK_SOURCES, 'club-pune', `creator-${'a'.repeat(24)}`]) {
      expect(sourceOf(`?via=${source}`)).toBe(source)
      expect(USAGE_EVENTS['came-from'].safeParse(source).success).toBe(true)
    }
    for (const other of ['elsewhere', 'club-', 'club-a.b', `club-${'a'.repeat(25)}`])
      expect(USAGE_EVENTS['came-from'].safeParse(other).success).toBe(false)
  })
})
