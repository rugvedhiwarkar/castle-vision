/**
 * Runs Maia-3 off the main thread with ONNX Runtime's WebAssembly backend.
 *
 * The model is fetched once, verified against its SHA-256 digest and kept in Cache
 * Storage, so later visits (and offline play) load it without touching the network.
 */
import * as ort from 'onnxruntime-web/wasm'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { BOARD_SHAPE } from './maia3'
import type { ModelSource, WorkerRequest, WorkerResponse } from './protocol'

ort.env.wasm.wasmPaths = { wasm: wasmUrl }
// Multi-threading needs a cross-origin-isolated page; one thread answers in ~0.1 s anyway.
ort.env.wasm.numThreads = 1

const INPUTS = ['tokens', 'elo_self', 'elo_oppo'] as const
const OUTPUTS = ['logits_move', 'logits_value'] as const
/** Send a progress update at most every this many bytes. */
const PROGRESS_STEP = 512 * 1024

const post = (message: WorkerResponse, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer })

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const hex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('')

async function openCache(name: string): Promise<Cache | null> {
  try {
    return await caches.open(name)
  } catch {
    // Cache Storage is unavailable in some private modes; the model is then re-downloaded per visit.
    return null
  }
}

async function download(source: ModelSource): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(source.url)
  if (!response.ok || !response.body) {
    throw new Error(
      response.status === 404
        ? 'The Maia model file is missing. Run `npm run data:maia` and reload.'
        : `Downloading Maia failed (HTTP ${response.status}).`,
    )
  }
  const total = Number(response.headers.get('content-length')) || source.bytes
  const bytes = new Uint8Array(new ArrayBuffer(Math.max(total, source.bytes)))
  const reader = response.body.getReader()
  let loaded = 0
  let reported = 0
  post({ type: 'progress', loaded, total })
  for (;;) {
    // Stream chunks arrive in order; reading them one at a time is inherent.
    // oxlint-disable-next-line no-await-in-loop
    const { done, value } = await reader.read()
    if (done) break
    if (loaded + value.byteLength > bytes.byteLength)
      throw new Error('The Maia model is larger than expected.')
    bytes.set(value, loaded)
    loaded += value.byteLength
    if (loaded - reported >= PROGRESS_STEP) {
      reported = loaded
      post({ type: 'progress', loaded, total })
    }
  }
  post({ type: 'progress', loaded, total })
  const model = bytes.subarray(0, loaded)
  if (hex(await crypto.subtle.digest('SHA-256', model)) !== source.sha256) {
    throw new Error('The downloaded Maia model is corrupt (checksum mismatch). Reload to try again.')
  }
  return model
}

/** Returns the model bytes, from the cache when possible, and keeps only this version cached. */
async function fetchModel(source: ModelSource): Promise<{ bytes: Uint8Array; fromCache: boolean }> {
  const cache = await openCache(source.cacheName)
  const cached = await cache?.match(source.url)
  if (cached) return { bytes: new Uint8Array(await cached.arrayBuffer()), fromCache: true }

  const bytes = await download(source)
  if (cache) {
    try {
      // Drop older model versions so only one copy takes up space.
      const current = new URL(source.url, self.location.href).href
      const stale = (await cache.keys()).filter((request) => request.url !== current)
      await Promise.all(stale.map((request) => cache.delete(request)))
      await cache.put(
        source.url,
        new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } }),
      )
    } catch (error) {
      // Over quota: play still works, the model is just downloaded again next time.
      console.error('Could not cache the Maia model', error)
    }
  }
  return { bytes, fromCache: false }
}

let session: Promise<ort.InferenceSession> | null = null

async function createSession(
  source: ModelSource,
): Promise<{ session: ort.InferenceSession; fromCache: boolean }> {
  const { bytes, fromCache } = await fetchModel(source)
  // 'basic' keeps outputs identical to the unoptimised graph; 'all' perturbs probabilities slightly.
  const created = await ort.InferenceSession.create(bytes, { graphOptimizationLevel: 'basic' })
  const missing = [
    ...INPUTS.filter((name) => !created.inputNames.includes(name)),
    ...OUTPUTS.filter((name) => !created.outputNames.includes(name)),
  ]
  if (missing.length > 0) throw new Error(`Unexpected Maia model: missing ${missing.join(', ')}.`)
  return { session: created, fromCache }
}

async function load(source: ModelSource) {
  if (session) return
  const pending = createSession(source)
  session = pending.then((result) => result.session)
  try {
    const { fromCache } = await pending
    post({ type: 'ready', fromCache })
  } catch (error) {
    session = null
    post({ type: 'load-error', message: errorMessage(error) })
  }
}

/** Set when the model rejects a batch, so later requests go one rating at a time. */
let batchesFail = false

async function run(
  model: ort.InferenceSession,
  tokens: Float32Array,
  eloSelf: Float32Array,
  eloOppo: Float32Array,
): Promise<{ policy: Float32Array; value: Float32Array }> {
  const size = eloSelf.length
  const boards = new Float32Array(tokens.length * size)
  for (let entry = 0; entry < size; entry += 1) boards.set(tokens, entry * tokens.length)
  const outputs = await model.run({
    tokens: new ort.Tensor('float32', boards, [size, ...BOARD_SHAPE]),
    elo_self: new ort.Tensor('float32', eloSelf, [size]),
    elo_oppo: new ort.Tensor('float32', eloOppo, [size]),
  })
  return {
    policy: Float32Array.from(outputs['logits_move']?.data as Float32Array),
    value: Float32Array.from(outputs['logits_value']?.data as Float32Array),
  }
}

function concat(parts: readonly Float32Array[]): Float32Array {
  const joined = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    joined.set(part, offset)
    offset += part.length
  }
  return joined
}

async function infer({ id, tokens, eloSelf, eloOppo }: Extract<WorkerRequest, { type: 'infer' }>) {
  try {
    if (!session) throw new Error('Maia is not loaded.')
    const model = await session
    let answer: { policy: Float32Array; value: Float32Array } | null = null
    if (eloSelf.length === 1 || !batchesFail) {
      try {
        answer = await run(model, tokens, eloSelf, eloOppo)
      } catch (error) {
        if (eloSelf.length === 1) throw error
        batchesFail = true
      }
    }
    if (!answer) {
      const parts: { policy: Float32Array; value: Float32Array }[] = []
      for (const [entry, self] of eloSelf.entries()) {
        // A model with a fixed batch of one answers each rating in turn.
        // oxlint-disable-next-line no-await-in-loop
        parts.push(await run(model, tokens, Float32Array.of(self), Float32Array.of(eloOppo[entry] ?? self)))
      }
      answer = {
        policy: concat(parts.map((part) => part.policy)),
        value: concat(parts.map((part) => part.value)),
      }
    }
    post({ type: 'result', id, ...answer }, [answer.policy.buffer, answer.value.buffer])
  } catch (error) {
    post({ type: 'infer-error', id, message: errorMessage(error) })
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const request = event.data
  if (request.type === 'load') void load(request.source)
  else void infer(request)
})
