import { describe, expect, it } from 'vitest'
import { menuFocusTarget } from './menuKeys'
import {
  ANALYSE_HUB,
  HOME,
  NAV,
  TABS,
  TRAIN_HUB,
  entryContains,
  sectionContains,
  tabContains,
} from './sections'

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
    expect(entryContains(menu('Train'), '/daily')).toBe(true)
    expect(entryContains(menu('Train'), '/courses/vienna')).toBe(true)
    expect(entryContains(menu('Train'), '/games')).toBe(false)
    expect(entryContains(menu('Analyse'), '/games/chesscom:1')).toBe(true)
    expect(entryContains(menu('Analyse'), '/openings/explorer')).toBe(true)
  })

  it('keep Home to its own address', () => {
    expect(sectionContains(HOME, '/')).toBe(true)
    expect(sectionContains(HOME, '/play')).toBe(false)
  })
})

const tabsAt = (pathname: string) => TABS.filter((tab) => tabContains(tab, pathname)).map((tab) => tab.label)

describe('the tabs of narrow screens', () => {
  it('are five, a thumb wide each', () => {
    expect(TABS.map((tab) => tab.label)).toEqual(['Home', 'Courses', 'Train', 'Play', 'Analyse'])
  })

  it('mark one tab for each page', () => {
    expect(tabsAt('/')).toEqual(['Home'])
    expect(tabsAt('/courses/vienna')).toEqual(['Courses'])
    expect(tabsAt('/openings/review')).toEqual(['Courses'])
    expect(tabsAt('/puzzles/storm')).toEqual(['Train'])
    expect(tabsAt('/plan')).toEqual(['Train'])
    expect(tabsAt('/openings/explorer')).toEqual(['Analyse'])
    expect(tabsAt('/profile')).toEqual([])
  })

  it('lead to every page of the top bar', () => {
    const reachable = new Set(
      [...TABS, ...[TRAIN_HUB, ANALYSE_HUB].flatMap((hub) => hub.groups.flatMap((group) => group.pages))].map(
        ({ path }) => path,
      ),
    )
    const pages = NAV.flatMap((entry) =>
      entry.kind === 'menu'
        ? entry.sections.flatMap((section) => [section, ...(section.children ?? [])])
        : [entry.section],
    )
    for (const page of pages) expect(reachable).toContain(page.path)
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
