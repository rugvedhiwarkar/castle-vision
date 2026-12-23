import { describe, expect, it } from 'vitest'
import { concatList } from './videoFrames.ts'

const entries = (list: string) =>
  list
    .trim()
    .split('\n')
    .slice(1)
    .reduce<{ file: string; duration?: number }[]>((all, line) => {
      if (line.startsWith('file ')) all.push({ file: line.slice(6, -1) })
      else (all.at(-1) as { duration?: number }).duration = Number(line.slice(9))
      return all
    }, [])

describe('concatList', () => {
  it('shows each frame until the next one, and the last until the end', () => {
    const list = concatList(
      [
        { file: 'a.jpg', time: 10 },
        { file: 'b.jpg', time: 10.5 },
        { file: 'c.jpg', time: 11 },
      ],
      10,
      3,
    )
    expect(entries(list)).toEqual([
      { file: 'a.jpg', duration: 0.5 },
      { file: 'b.jpg', duration: 0.5 },
      { file: 'c.jpg', duration: 2 },
      { file: 'c.jpg' },
    ])
  })

  it('starts on the frame that was on screen at the start', () => {
    const list = concatList(
      [
        { file: 'old.jpg', time: 1 },
        { file: 'shown.jpg', time: 4 },
        { file: 'next.jpg', time: 6 },
      ],
      5,
      2,
    )
    expect(entries(list)).toEqual([
      { file: 'shown.jpg', duration: 1 },
      { file: 'next.jpg', duration: 1 },
      { file: 'next.jpg' },
    ])
  })

  it('drops frames drawn after the end', () => {
    const list = concatList(
      [
        { file: 'a.jpg', time: 0 },
        { file: 'late.jpg', time: 9 },
      ],
      0,
      2,
    )
    expect(entries(list).map((entry) => entry.file)).toEqual(['a.jpg', 'a.jpg'])
  })

  it('writes Windows paths with forward slashes', () => {
    expect(concatList([{ file: 'C:\\media\\a.jpg', time: 0 }], 0, 1)).toContain("file 'C:/media/a.jpg'")
  })
})
