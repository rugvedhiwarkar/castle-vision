/**
 * Packs the board sounds (assets/sounds/wood/*.ogg) into one JSON file.
 *
 *   node scripts/build-sound-pack.ts
 *
 * Serving the clips as individual .ogg files made download managers such as Internet
 * Download Manager intercept every request and pop up a "save file" dialog on each move.
 * A single JSON document of base64-encoded clips is never intercepted, and loads in one
 * request instead of fourteen. Output: public/sounds/wood.v1.json.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, resolve } from 'node:path'

const SOURCE = resolve('assets/sounds/wood')
const OUTPUT = resolve('public/sounds/wood.v1.json')

const files = (await readdir(SOURCE)).filter((file) => extname(file) === '.ogg').toSorted()
if (files.length === 0) throw new Error(`No .ogg files in ${SOURCE}`)

const sounds: Record<string, string> = {}
for (const file of files) {
  // Small files; reading them one after another keeps the output order stable.
  // oxlint-disable-next-line no-await-in-loop
  sounds[basename(file, '.ogg')] = (await readFile(resolve(SOURCE, file))).toString('base64')
}

const pack = {
  version: 1,
  format: 'audio/ogg; codecs=vorbis',
  source: 'Kenney, Impact Sounds (CC0 1.0); see assets/sounds/LICENSES.md',
  sounds,
}
await mkdir(dirname(OUTPUT), { recursive: true })
await writeFile(OUTPUT, `${JSON.stringify(pack)}\n`)
console.log(`Packed ${files.length} sounds into ${OUTPUT}`)
