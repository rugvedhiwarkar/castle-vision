/**
 * Builds the app colour themes from Monkeytype's theme list (GPL-3.0).
 *
 *   node scripts/build-app-themes.ts
 *
 * Reads frontend/src/ts/constants/themes.ts at a pinned commit and keeps the six
 * colours the app uses. Output: src/preferences/appThemes.json.
 */
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const MONKEYTYPE_COMMIT = '476fe5e0779f9ab02a84424501e6f2510333a4da'
const SOURCE = `https://raw.githubusercontent.com/monkeytypegame/monkeytype/${MONKEYTYPE_COMMIT}/frontend/src/ts/constants/themes.ts`
const OUTPUT = resolve('src/preferences/appThemes.json')

const COLOURS = ['bg', 'main', 'sub', 'subAlt', 'text', 'error'] as const
type Colour = (typeof COLOURS)[number]

/** Theme names are mostly snake_case; a few need hand-made labels. */
const LABELS: Readonly<Record<string, string>> = { '8008': '8008', '9009': '9009', iv_clover: 'IV clover' }

const label = (id: string): string => LABELS[id] ?? id.replaceAll('_', ' ')

/** Ids the app uses for its own themes; Monkeytype themes with these names get a prefix. */
const RESERVED = new Set(['system', 'dark', 'light'])
const appId = (id: string): string => (RESERVED.has(id) ? `monkeytype_${id}` : id)

const response = await fetch(SOURCE)
if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`)
const source = await response.text()

const body = source.slice(source.indexOf('export const themes'))
const entry = /"?([\w-]+)"?:\s*\{([^{}]*)\}/g
const themes: { id: string; label: string; colors: Record<Colour, string> }[] = []

for (const [, id = '', fields = ''] of body.matchAll(entry)) {
  const colors: Partial<Record<Colour, string>> = {}
  for (const colour of COLOURS) {
    const value = new RegExp(`\\b${colour}:\\s*"(#[0-9a-fA-F]{3,8})"`).exec(fields)?.[1]
    if (value) colors[colour] = value.toLowerCase()
  }
  if (COLOURS.every((colour) => colors[colour])) {
    themes.push({ id: appId(id), label: label(id), colors: colors as Record<Colour, string> })
  }
}

if (themes.length < 100)
  throw new Error(`Only ${themes.length} themes parsed; the source format may have changed.`)
themes.sort((a, b) => a.label.localeCompare(b.label))
await writeFile(OUTPUT, `${JSON.stringify(themes, null, 2)}\n`)
console.log(`Wrote ${themes.length} themes to ${OUTPUT}`)
