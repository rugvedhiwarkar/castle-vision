import { describe, expect, it } from 'vitest'
import { distinctLines, manifestLines, planRecordings, selectChapters, staleFiles } from './voiceLines.ts'

const CHAPTERS = [
  { course: 'vienna', chapter: 'gambit-ng8', lines: ['Welcome.', 'Push e5.', 'Your move.'] },
  { course: 'vienna', chapter: 'gambit-qe7', lines: ['Welcome.', 'Block with Qe2.'] },
  { course: 'caro', chapter: 'main', lines: ['Play c6.'] },
]

const fileOf = (text: string) => `${text.toLowerCase().replace(/\W/g, '')}.json`

describe('selectChapters', () => {
  it('takes everything when nothing is named', () => {
    expect(selectChapters(CHAPTERS, [])).toEqual(CHAPTERS)
  })

  it('takes a chapter or a whole course', () => {
    expect(selectChapters(CHAPTERS, ['vienna/gambit-qe7']).map((entry) => entry.chapter)).toEqual([
      'gambit-qe7',
    ])
    expect(selectChapters(CHAPTERS, ['vienna']).map((entry) => entry.chapter)).toEqual([
      'gambit-ng8',
      'gambit-qe7',
    ])
    expect(selectChapters(CHAPTERS, ['caro', 'vienna/gambit-ng8'])).toHaveLength(2)
  })

  it('rejects names that match nothing, listing what there is', () => {
    expect(() => selectChapters(CHAPTERS, ['vienna/gambit-ng9'])).toThrow(
      'No chapter matches vienna/gambit-ng9. Chapters with lines: vienna/gambit-ng8, vienna/gambit-qe7, caro/main',
    )
  })
})

describe('planRecordings', () => {
  it('records only the chosen chapters’ lines that have no recording', () => {
    const recorded = new Set(['Welcome.'])
    const plan = planRecordings(CHAPTERS, selectChapters(CHAPTERS, ['vienna']), fileOf, (text) =>
      recorded.has(text),
    )
    expect(plan.toRecord).toEqual(['Push e5.', 'Your move.', 'Block with Qe2.'])
    expect(plan.files.size).toBe(distinctLines(CHAPTERS).length)
  })
})

describe('after recording one chapter', () => {
  const plan = planRecordings(CHAPTERS, selectChapters(CHAPTERS, ['vienna/gambit-ng8']), fileOf, () => false)
  // Earlier runs recorded caro/main; this one recorded gambit-ng8.
  const recorded = new Set(['Play c6.', ...plan.toRecord])

  it('lists the other chapters’ recordings too', () => {
    expect(manifestLines(plan.files, (text) => recorded.has(text))).toEqual({
      'Welcome.': 'welcome.json',
      'Push e5.': 'pushe5.json',
      'Your move.': 'yourmove.json',
      'Play c6.': 'playc6.json',
    })
  })

  it('removes only files no current line uses', () => {
    const present = ['playc6.json', 'welcome.json', 'oldline.json', 'manifest.json']
    expect(staleFiles(present, plan.files, ['manifest.json'])).toEqual(['oldline.json'])
  })
})
