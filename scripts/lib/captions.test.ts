import { describe, expect, it } from 'vitest'
import { parseSilences, phrases, sentences, timeCaptions } from './captions.ts'

describe('sentences', () => {
  it('splits at full stops, questions and exclamations, keeping the punctuation', () => {
    expect(sentences('e5. Where is it? Most players need two seconds!')).toEqual([
      'e5.',
      'Where is it?',
      'Most players need two seconds!',
    ])
  })

  it('keeps an address whole', () => {
    expect(sentences('Try a round at castlevision.app.')).toEqual(['Try a round at castlevision.app.'])
  })
})

describe('phrases', () => {
  it('cuts a long sentence into short phrases, at commas first', () => {
    const parts = phrases('Pick one near yours, and every game is a fair fight against a person.')
    expect(parts[0]).toBe('Pick one near yours,')
    for (const part of parts) expect(part.length).toBeLessThanOrEqual(30)
    expect(parts.join(' ')).toBe('Pick one near yours, and every game is a fair fight against a person.')
  })

  it('never leaves one word alone at the end', () => {
    expect(phrases('Solve the same puzzles again and again.').at(-1)).toContain(' ')
  })
})

describe('timeCaptions', () => {
  it('covers the speech from start to end, in order, with every word', () => {
    const narration = 'Three minutes. How many puzzles can you solve?'
    const captions = timeCaptions(narration, 4)
    expect(captions[0]?.start).toBe(0)
    expect(captions.at(-1)?.end).toBeCloseTo(4)
    for (const [index, caption] of captions.entries())
      expect(caption.start).toBeCloseTo(captions[index - 1]?.end ?? 0)
    expect(captions.map((caption) => caption.text).join(' ')).toBe(narration)
  })

  it('leaves leading and trailing silence out and snaps sentence ends to pauses', () => {
    const captions = timeCaptions('One two three four. Five six.', 5, [
      { start: 0, end: 0.4 },
      { start: 3.1, end: 3.5 },
      { start: 4.6, end: 5 },
    ])
    expect(captions[0]?.start).toBeCloseTo(0.4)
    expect(captions.at(-1)?.end).toBeCloseTo(4.6)
    const second = captions.find((caption) => caption.text.startsWith('Five'))
    expect(second?.start).toBeCloseTo(3.3)
  })

  it('ignores a pause too far from any sentence end', () => {
    const captions = timeCaptions('A short one. And then a much longer second sentence here.', 6, [
      { start: 5, end: 5.2 },
    ])
    const second = captions.find((caption) => caption.text.startsWith('And'))
    expect(second?.start).toBeLessThan(2)
  })
})

describe('parseSilences', () => {
  it('reads the pauses from the filter log, closing one still open at the end', () => {
    const log = [
      '[silencedetect @ 0x1] silence_start: -0.002',
      '[silencedetect @ 0x1] silence_end: 0.41 | silence_duration: 0.41',
      '[silencedetect @ 0x1] silence_start: 2.5',
      '[silencedetect @ 0x1] silence_end: 2.9 | silence_duration: 0.4',
      '[silencedetect @ 0x1] silence_start: 4.6',
    ].join('\n')
    expect(parseSilences(log, 5)).toEqual([
      { start: 0, end: 0.41 },
      { start: 2.5, end: 2.9 },
      { start: 4.6, end: 5 },
    ])
  })
})
