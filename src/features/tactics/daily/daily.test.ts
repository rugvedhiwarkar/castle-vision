import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { preparePuzzle } from '../puzzle'
import { decodePool } from '../puzzlePool'
import { dailyStreak, marksOf, missedDaily, shareText, type DailyMark, type DailyResult } from './model'
import { dailyResultsStore } from './persistence'
import { dayAt, FIRST_DAY, puzzleFor, puzzleNumber, shiftDay } from './schedule'

const result = (at: number, ...marks: DailyMark[]): DailyResult => ({ puzzleId: `p${at}`, at, marks })
const text = (data: unknown) => JSON.stringify({ v: 1, data })

describe('the daily schedule', () => {
  it('goes by the player’s own date and numbers the days from 1', () => {
    expect(dayAt(new Date(2027, 0, 3, 0, 5).getTime())).toBe('2027-01-03')
    expect(dayAt(new Date(2027, 0, 3, 23, 55).getTime())).toBe('2027-01-03')
    expect(puzzleNumber(FIRST_DAY)).toBe(1)
    expect(puzzleNumber('2027-01-01')).toBe(9)
    // Across a change to summer time.
    expect(puzzleNumber('2027-07-01') - puzzleNumber('2027-03-01')).toBe(122)
    expect(shiftDay('2027-03-01', -1)).toBe('2027-02-28')
  })

  it('starts the list over at its end, and copes with a clock set too early', () => {
    const list = ['a', 'b', 'c']
    expect([0, 1, 2, 3].map((days) => puzzleFor(list, shiftDay(FIRST_DAY, days)))).toEqual([
      'a',
      'b',
      'c',
      'a',
    ])
    expect(puzzleFor(list, '2020-01-01')).toBe('a')
    expect(() => puzzleFor([], FIRST_DAY)).toThrow(RangeError)
  })
})

describe('the bundled daily puzzles', () => {
  const { puzzles } = decodePool(JSON.parse(readFileSync('public/data/daily-puzzles.v1.json', 'utf8')))

  it('are all playable and never repeat', () => {
    for (const puzzle of puzzles) expect(() => preparePuzzle(puzzle)).not.toThrow()
    expect(new Set(puzzles.map(({ id }) => id)).size).toBe(puzzles.length)
    expect(puzzles.length).toBeGreaterThan(3 * 360)
  }, 30_000)

  it('climb from Monday to Sunday', () => {
    // 2026-12-28 is a Monday.
    for (let week = 0; week < 100; week += 1) {
      const ratings = Array.from(
        { length: 7 },
        (_, index) => puzzleFor(puzzles, shiftDay('2026-12-28', week * 7 + index)).rating,
      )
      expect(ratings).toEqual(ratings.toSorted((a, b) => a - b))
    }
  })

  it('stay as they were on days already played', () => {
    expect(puzzles.slice(0, 3).map(({ id }) => id)).toMatchInlineSnapshot(`
      [
        "ZK5J6",
        "iCYlr",
        "QYDXX",
      ]
    `)
  })
})

describe('daily results', () => {
  it('mark the moves the solution gave away', () => {
    expect(marksOf({ gaveUp: false, marks: ['first', 'helped'] }, 3)).toEqual(['first', 'helped'])
    expect(marksOf({ gaveUp: true, marks: ['first'] }, 5)).toEqual(['first', 'shown', 'shown'])
  })

  it('count days solved in a row, today still open or not', () => {
    const results = {
      '2027-01-01': result(1, 'shown'),
      '2027-01-02': result(2, 'first'),
      '2027-01-03': result(3, 'helped'),
    }
    expect(dailyStreak(results, '2027-01-03')).toBe(2)
    expect(dailyStreak(results, '2027-01-04')).toBe(2)
    expect(dailyStreak(results, '2027-01-05')).toBe(0)
    expect(dailyStreak({ ...results, '2027-01-04': result(4, 'first', 'shown') }, '2027-01-04')).toBe(0)
  })

  it('send every puzzle that needed help to Blunder Puzzles', () => {
    const results = { '2027-01-01': result(1, 'first'), '2027-01-02': result(2, 'first', 'helped') }
    expect(missedDaily(results).map(({ puzzleId }) => puzzleId)).toEqual(['p2'])
  })

  it('are shared without giving a move away', () => {
    const shared = { day: '2027-01-01', origin: 'https://castlevision.app' }
    expect(shareText({ ...shared, marks: ['first', 'helped', 'shown'], streak: 0 })).toBe(
      'Castle Vision Daily Puzzle #9\n🟩🟨⬛\nhttps://castlevision.app/daily?via=daily',
    )
    expect(shareText({ ...shared, marks: ['first'], streak: 4 })).toContain('🟩 · 4 days in a row')
  })

  it('from two devices add up, a day’s first result standing', () => {
    const merged = dailyResultsStore.merge?.({
      base: undefined,
      local: text({ '2027-01-01': result(5, 'first') }),
      remote: text({ '2027-01-01': result(2, 'helped'), '2027-01-02': result(9, 'first') }),
    })
    expect(JSON.parse(merged ?? '')).toMatchObject({
      data: { '2027-01-01': { at: 2 }, '2027-01-02': { at: 9 } },
    })
  })
})
