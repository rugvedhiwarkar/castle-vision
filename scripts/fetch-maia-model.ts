/**
 * Downloads the Maia-3 network that powers the Play page.
 *
 *   node scripts/fetch-maia-model.ts
 *
 * Maia-3 (CSSLab, University of Toronto) is a human-move prediction model released
 * under GPL-3.0. The file is pinned to an exact upstream commit and verified against a
 * SHA-256 digest, so every checkout serves byte-identical weights. It is ~44 MB and so
 * kept out of git (see .gitignore); the browser downloads it once and caches it.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const UPSTREAM_COMMIT = '0013cc8e6ec52c88f5b3d694781d4cc8427cb91a'
const SOURCE = `https://raw.githubusercontent.com/CSSLab/maia-platform-frontend/${UPSTREAM_COMMIT}/public/maia3/maia3_simplified.onnx`
const SHA256 = '405bf76c15727dad8728b352c06a8f3c1b80fb2760e8d666b32485c63d75b856'
const OUTPUT = resolve('public/models/maia3.onnx')

const digest = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

async function existingIsValid(): Promise<boolean> {
  try {
    return digest(await readFile(OUTPUT)) === SHA256
  } catch {
    return false
  }
}

async function download(): Promise<Uint8Array> {
  const response = await fetch(SOURCE)
  if (!response.ok || !response.body) throw new Error(`Download failed: HTTP ${response.status}`)
  const total = Number(response.headers.get('content-length')) || 0
  const chunks: Uint8Array[] = []
  let received = 0
  let reported = -1
  for await (const chunk of response.body) {
    chunks.push(chunk)
    received += chunk.byteLength
    const percent = total ? Math.floor((received / total) * 100) : -1
    if (percent !== reported && percent % 10 === 0) {
      reported = percent
      console.log(`  ${percent}%`)
    }
  }
  return Buffer.concat(chunks)
}

if (await existingIsValid()) {
  console.log(`Maia-3 model already present and verified: ${OUTPUT}`)
} else {
  console.log(`Downloading Maia-3 model from CSSLab/maia-platform-frontend@${UPSTREAM_COMMIT.slice(0, 7)}…`)
  const bytes = await download()
  const actual = digest(bytes)
  if (actual !== SHA256) {
    throw new Error(`Checksum mismatch: expected ${SHA256}, got ${actual}. The file was not saved.`)
  }
  await mkdir(dirname(OUTPUT), { recursive: true })
  // Write then rename, so an interrupted run never leaves a truncated model behind.
  await writeFile(`${OUTPUT}.partial`, bytes)
  await rename(`${OUTPUT}.partial`, OUTPUT)
  console.log(`Saved ${(bytes.byteLength / 1_048_576).toFixed(1)} MB to ${OUTPUT}`)
}
