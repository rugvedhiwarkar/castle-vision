import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseVideoScript, VideoScriptError } from './videoScript.ts'

const SCRIPT = `# A video

Some notes.

## Scenes

### 1. Opening title (about 8 s)

**Screen:** a title card.

**Viktor:** Hello, and welcome. Let me
show you around.

*Chapter card: Train*

### 2. Puzzles (about 20 s)

**Viktor:** Puzzles sharpen your tactics.
`

describe('parseVideoScript', () => {
  it('reads each scene with its narration joined into one line', () => {
    expect(parseVideoScript(SCRIPT)).toEqual([
      { number: 1, title: 'Opening title', narration: 'Hello, and welcome. Let me show you around.' },
      { number: 2, title: 'Puzzles', narration: 'Puzzles sharpen your tactics.', cardBefore: 'Train' },
    ])
  })

  it('reads a chapter card written with underscores, as Prettier writes it', () => {
    const scenes = parseVideoScript(
      '### 1. A\n\n**Viktor:** Hi.\n\n_Chapter card: Play_\n\n### 2. B\n\n**Viktor:** Go.\n',
    )
    expect(scenes[1]?.cardBefore).toBe('Play')
  })

  it('refuses a scene without narration', () => {
    expect(() => parseVideoScript('### 1. Empty\n\n**Screen:** nothing\n')).toThrow(VideoScriptError)
  })

  it('refuses scenes out of order', () => {
    expect(() => parseVideoScript('### 2. Late\n\n**Viktor:** Hi.\n')).toThrow(/numbered 1/)
  })

  it('refuses a chapter card with no scene after it', () => {
    expect(() => parseVideoScript(`${SCRIPT}\n*Chapter card: End*\n`)).toThrow(/no scene after it/)
  })

  const scripts = readdirSync('docs/video')
    .filter((file) => file.endsWith('-script.md'))
    .map((file) => file.slice(0, -'-script.md'.length))

  it('finds every video, the feature guides included', () => {
    expect(scripts).toEqual(expect.arrayContaining(['introduction', 'hinglish', 'guide-woodpecker']))
  })

  it.each(scripts)('reads docs/video/%s-script.md', (name) => {
    const scenes = parseVideoScript(readFileSync(`docs/video/${name}-script.md`, 'utf8'))
    // A short clip is a hook, a scene or two and an end card; the guides and tours run longer.
    expect(scenes.length).toBeGreaterThanOrEqual(name.startsWith('short-') ? 3 : 6)
    for (const scene of scenes) expect(scene.narration).not.toMatch(/\*\*|Screen:|Chapter card/)
  })
})
