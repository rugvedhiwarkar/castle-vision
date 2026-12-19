import { describe, expect, it } from 'vitest'
import { menuFocusTarget } from './menuKeys'
import { HOME, NAV, PUZZLE_PAGES, entryContains, sectionContains } from './sections'

const menu = (label: string) => {
  const entry = NAV.find((candidate) => candidate.kind === 'menu' && candidate.label === label)
  if (!entry) throw new Error(`No menu ${label}`)
  return entry
}

describe('the top bar entries', () => {
  it('start with the plan, then training, playing and analysing', () => {
    const names = NAV.map((entry) =>
      entry.kind === 'menu' ? entry.label : (entry.section.shortLabel ?? entry.section.label),
    )
    expect(names).toEqual(['Plan', 'Train', 'Play', 'Analyse'])
  })

  it('claim their own pages and nothing else', () => {
    expect(entryContains(menu('Train'), '/puzzles/storm')).toBe(true)
    expect(entryContains(menu('Train'), '/courses/vienna')).toBe(true)
    expect(entryContains(menu('Train'), '/games')).toBe(false)
    expect(entryContains(menu('Analyse'), '/games/chesscom:1')).toBe(true)
    expect(entryContains(menu('Analyse'), '/openings/explorer')).toBe(true)
  })

  it('keep Home to its own address', () => {
    expect(sectionContains(HOME, '/')).toBe(true)
    expect(sectionContains(HOME, '/play')).toBe(false)
  })

  it('give every page a one-line description', () => {
    const pages = [
      HOME,
      ...PUZZLE_PAGES,
      ...NAV.flatMap((entry) => (entry.kind === 'menu' ? entry.sections : [entry.section])),
    ]
    expect(pages.filter((page) => page.description.length > 28).map((page) => page.label)).toEqual([])
  })
})

describe('menuFocusTarget', () => {
  it('steps through the links, wrapping round', () => {
    expect(menuFocusTarget('ArrowDown', -1, 3)).toBe(0)
    expect(menuFocusTarget('ArrowDown', 2, 3)).toBe(0)
    expect(menuFocusTarget('ArrowUp', 0, 3)).toBe(2)
    expect(menuFocusTarget('Home', 2, 3)).toBe(0)
    expect(menuFocusTarget('End', 0, 3)).toBe(2)
  })

  it('leaves other keys alone', () => {
    expect(menuFocusTarget('Enter', 0, 3)).toBeNull()
    expect(menuFocusTarget('ArrowDown', -1, 0)).toBeNull()
  })
})
