/** Messages between the page and the Maia worker (see maia.worker.ts). */

export interface ModelSource {
  url: string
  /** Exact size in bytes, for progress when the server sends no length. */
  bytes: number
  /** Hex SHA-256 of the file; a download that does not match is rejected. */
  sha256: string
  /** Cache Storage bucket the model is kept in between visits. */
  cacheName: string
}

/**
 * One position, asked at one or more pairs of ratings in a single model run (a batch):
 * the answer holds one policy and one value per pair, in order.
 */
export interface InferenceInput {
  /** 64 × 12 one-hot board for the side to move. */
  tokens: Float32Array
  /** Rating of the side to move (Maia), one per batch entry. */
  eloSelf: Float32Array
  /** Rating of its opponent (the player), one per batch entry. */
  eloOppo: Float32Array
}

export type WorkerRequest =
  { type: 'load'; source: ModelSource } | ({ type: 'infer'; id: number } & InferenceInput)

export type WorkerResponse =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready'; fromCache: boolean }
  | { type: 'load-error'; message: string }
  /** Policies and values of every batch entry, one after another. */
  | { type: 'result'; id: number; policy: Float32Array; value: Float32Array }
  | { type: 'infer-error'; id: number; message: string }
