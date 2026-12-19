/**
 * Builds the puzzle theme catalogue shown on the Puzzles page, as on lichess.org/training/themes.
 *
 *   node scripts/build-puzzle-themes.ts
 *
 * Names and descriptions come from lila's translation/source/puzzleTheme.xml (CC0 1.0);
 * the grouping mirrors PuzzleTheme.categorized in lila. Output:
 * src/features/tactics/puzzleThemes.json.
 */
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const LILA_COMMIT = 'eb880c521ccbf5b7dc573f9f84ff061ba1724ccd'
const RAW = `https://raw.githubusercontent.com/lichess-org/lila/${LILA_COMMIT}`
const STRINGS = `${RAW}/translation/source/puzzleTheme.xml`
/** Says which translation keys name and describe each theme (several descriptions were renamed). */
const DEFINITIONS = `${RAW}/modules/puzzle/src/main/PuzzleTheme.scala`
const OUTPUT = resolve('src/features/tactics/puzzleThemes.json')

/** Lichess's categories and their themes, in Lichess's order ("Recommended" is the mix). */
const CATEGORIES: readonly { id: string; label: string; themes: readonly string[] }[] = [
  {
    id: 'phases',
    label: 'Phases',
    themes: [
      'opening',
      'middlegame',
      'endgame',
      'rookEndgame',
      'bishopEndgame',
      'pawnEndgame',
      'knightEndgame',
      'queenEndgame',
      'queenRookEndgame',
    ],
  },
  {
    id: 'motifs',
    label: 'Motifs',
    themes: [
      'advancedPawn',
      'attackingF2F7',
      'capturingDefender',
      'discoveredAttack',
      'doubleCheck',
      'exposedKing',
      'fork',
      'hangingPiece',
      'kingsideAttack',
      'pin',
      'queensideAttack',
      'sacrifice',
      'skewer',
      'trappedPiece',
    ],
  },
  {
    id: 'advanced',
    label: 'Advanced',
    themes: [
      'attraction',
      'clearance',
      'collinearMove',
      'discoveredCheck',
      'defensiveMove',
      'deflection',
      'interference',
      'intermezzo',
      'quietMove',
      'xRayAttack',
      'zugzwang',
    ],
  },
  { id: 'mates', label: 'Mates', themes: ['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5'] },
  {
    id: 'mate-patterns',
    label: 'Mate patterns',
    themes: [
      'anastasiaMate',
      'arabianMate',
      'backRankMate',
      'balestraMate',
      'blindSwineMate',
      'bodenMate',
      'cornerMate',
      'doubleBishopMate',
      'dovetailMate',
      'epauletteMate',
      'hookMate',
      'killBoxMate',
      'pillsburysMate',
      'morphysMate',
      'operaMate',
      'swallowstailMate',
      'triangleMate',
      'vukovicMate',
      'smotheredMate',
    ],
  },
  {
    id: 'special-moves',
    label: 'Special moves',
    themes: ['castling', 'enPassant', 'promotion', 'underPromotion'],
  },
  { id: 'goals', label: 'Goals', themes: ['equality', 'advantage', 'crushing', 'mate'] },
  { id: 'lengths', label: 'Lengths', themes: ['oneMove', 'short', 'long', 'veryLong'] },
  { id: 'origin', label: 'Origin', themes: ['master', 'masterVsMaster', 'superGM'] },
]

const decodeXml = (text: string): string =>
  text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll("\\'", "'")
    .replaceAll('&amp;', '&')

async function download(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status} for ${url}`)
  return response.text()
}

const [xml, scala] = await Promise.all([download(STRINGS), download(DEFINITIONS)])

/** theme key → [name key, description key], from `val fork = PuzzleTheme(i.fork, i.forkOpposingPiecesDescription)`. */
const keys = new Map(
  [...scala.matchAll(/val (\w+) =\s*PuzzleTheme\(i\.(\w+),\s*i\.(\w+)\)/g)].map(
    ([, key = '', name = '', description = '']) => [key, { name, description }],
  ),
)
const strings = new Map(
  [...xml.matchAll(/<string name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g)].map(([, name = '', value = '']) => [
    name,
    decodeXml(value.trim()),
  ]),
)

const themes: Record<string, { name: string; description: string }> = {}
for (const key of new Set(CATEGORIES.flatMap((category) => category.themes))) {
  const definition = keys.get(key)
  const name = definition && strings.get(definition.name)
  const description = definition && strings.get(definition.description)
  if (!name || !description) throw new Error(`No name or description for theme "${key}"`)
  themes[key] = { name, description }
}

const output = {
  source: 'lichess-org/lila translation/source/puzzleTheme.xml (CC0 1.0)',
  categories: CATEGORIES,
  themes,
}
await writeFile(OUTPUT, `${JSON.stringify(output, null, 2)}\n`)
console.log(`Wrote ${Object.keys(themes).length} themes in ${CATEGORIES.length} categories to ${OUTPUT}`)
