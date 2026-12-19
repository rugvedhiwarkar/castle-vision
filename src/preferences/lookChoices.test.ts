import { describe, expect, it } from 'vitest'
import { BOARD_THEMES, PIECE_SETS, offeredPieceSets } from './catalog'
import {
  BOARD_FAMILIES,
  BOARD_PICKS,
  PICK_COUNT,
  PIECE_FAMILIES,
  PIECE_PICKS,
  offeredFamilies,
  shownPicks,
} from './lookChoices'
import { DEFAULT_PREFERENCES } from './model'

const sorted = (ids: readonly string[]) => ids.toSorted()

describe('the look catalogue', () => {
  it('puts every board and piece set in exactly one family', () => {
    expect(sorted(BOARD_FAMILIES.flatMap((family) => family.members))).toEqual(
      sorted(BOARD_THEMES.map((theme) => theme.id)),
    )
    expect(sorted(PIECE_FAMILIES.flatMap((family) => family.members))).toEqual(
      sorted(PIECE_SETS.map((set) => set.id)),
    )
  })

  it('offers a full first row that includes the defaults, also in shared builds', () => {
    const shared = new Set<string>(offeredPieceSets(true).map((set) => set.id))
    expect(BOARD_PICKS).toHaveLength(PICK_COUNT)
    expect(BOARD_PICKS).toContain(DEFAULT_PREFERENCES.boardTheme)
    expect(PIECE_PICKS.filter((id) => shared.has(id))).toHaveLength(PICK_COUNT)
    expect(PIECE_PICKS).toContain(DEFAULT_PREFERENCES.pieceSet)
  })
})

describe('shownPicks', () => {
  const picks = ['a', 'b', 'c', 'd', 'e', 'f']
  const offered = [...picks, 'g']

  it('keeps the picks when the current choice is one of them', () => {
    expect(shownPicks(picks, 'c', offered)).toEqual(picks)
  })

  it('brings another current choice to the front without growing the row', () => {
    expect(shownPicks(picks, 'g', offered)).toEqual(['g', 'a', 'b', 'c', 'd', 'e'])
  })

  it('leaves out what this build does not offer', () => {
    expect(shownPicks(picks, 'z', ['a', 'c'])).toEqual(['a', 'c'])
  })
})

describe('offeredFamilies', () => {
  it('filters members and drops empty families', () => {
    const families = [
      { id: 'x', label: 'x', members: ['a', 'b'] },
      { id: 'y', label: 'y', members: ['c'] },
    ]
    expect(offeredFamilies(families, ['b'])).toEqual([{ id: 'x', label: 'x', members: ['b'] }])
  })
})
