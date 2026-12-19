import { MAIA_URL } from '@/app/buildConfig'
import { APP_ID } from '@/lib/storage/names'
import { MaiaEngine, type EngineWorker } from './MaiaEngine'

const MODEL_SHA256 = '405bf76c15727dad8728b352c06a8f3c1b80fb2760e8d666b32485c63d75b856'

/**
 * Maia-3, served from /models (fetched by `npm run data:maia`) or from `MAIA_URL` in a hosted
 * build; the digest prefix versions the cache entry.
 */
export const MAIA3_MODEL = {
  url: `${MAIA_URL ?? `${import.meta.env.BASE_URL}models/maia3.onnx`}?v=${MODEL_SHA256.slice(0, 12)}`,
  bytes: 45_683_686,
  sha256: MODEL_SHA256,
  cacheName: `${APP_ID}-models`,
} as const

/** The app-wide engine. Nothing is downloaded or started until a game needs it. */
export const maiaEngine = new MaiaEngine(
  MAIA3_MODEL,
  () => new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' }) as EngineWorker,
)

export type { Analysis, EngineStatus, Ratings } from './MaiaEngine'
export type { MoveProbability } from './maia3'
