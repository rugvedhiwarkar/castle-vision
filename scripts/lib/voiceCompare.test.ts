import { describe, expect, it } from 'vitest'
import { comparePageHtml } from './voiceCompare.ts'

describe('the voice comparison page', () => {
  const html = comparePageHtml({
    chapter: 'opening-principles/introduction',
    groupSize: 5,
    requests: 4,
    bubbles: [
      { text: 'Knights & <bishops>', alone: 'alone-1.mp3', together: 'together-1.mp3' },
      { text: 'Castle.', alone: 'alone-2.mp3', respoken: true },
    ],
  })

  it('puts both recordings of a bubble side by side', () => {
    expect(html).toContain('src="alone-1.mp3"')
    expect(html).toContain('src="together-1.mp3"')
  })

  it('escapes the text and says what is missing or was spoken again', () => {
    expect(html).toContain('Knights &amp; &lt;bishops&gt;')
    expect(html).toContain('Not recorded yet')
    expect(html).toContain('1 bubble was spoken again')
  })
})
