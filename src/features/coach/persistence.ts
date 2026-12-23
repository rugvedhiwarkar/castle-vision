import { z } from 'zod'
import { later, mergeLists, mergeRecords, newestEntries } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { walkthroughSchema } from './walkthrough'

/** The Claude models the coach can write with; Opus writes best, Haiku costs a fraction. */
export const COACH_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: 'Best writing · about 5 cents a game review' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: 'Quick and cheap · well under a cent' },
] as const

export type CoachModel = (typeof COACH_MODELS)[number]['id']

const modelIds = COACH_MODELS.map((model) => model.id) as [CoachModel, ...CoachModel[]]

/** The Gemini model the coach writes with; the one the project's own scripts use (seen working, 2026-11). */
export const GEMINI_MODEL = 'gemini-3.8-flash'

/** The AIs the coach can write with, on the player's own key; Gemini first, for its free allowance. */
export const COACH_PROVIDERS = ['gemini', 'claude'] as const
export type CoachProvider = (typeof COACH_PROVIDERS)[number]

export const PROVIDER_NAMES: Readonly<Record<CoachProvider, string>> = { gemini: 'Gemini', claude: 'Claude' }

/** A model's name as players read it, for crediting what it wrote. */
export const coachModelLabel = (id: string): string =>
  COACH_MODELS.find((model) => model.id === id)?.label ?? (id === GEMINI_MODEL ? 'Gemini 3.8 Flash' : id)

const settingsSchema = z.object({
  /** The AI the coach writes with. When its key is missing, the other one's stands in. */
  provider: z.enum(COACH_PROVIDERS).catch('gemini'),
  /** The player's own API keys. They stay in this browser and are sent only to their provider. */
  keys: z
    .object({ gemini: z.string().max(300).catch(''), claude: z.string().max(300).catch('') })
    .catch({ gemini: '', claude: '' }),
  /** The Claude model, when Claude writes. */
  model: z.enum(modelIds).catch('claude-opus-5-5'),
})

export type CoachSettings = z.output<typeof settingsSchema>

/** Version 1 held one Claude key and model; it becomes the Claude key, with Claude still chosen. */
export function migrateCoachSettings(data: unknown, fromVersion: number): unknown {
  if (fromVersion !== 1 || typeof data !== 'object' || data === null) return undefined
  const { apiKey, model } = data as { apiKey?: unknown; model?: unknown }
  const claude = typeof apiKey === 'string' ? apiKey : ''
  return { provider: claude ? 'claude' : 'gemini', keys: { gemini: '', claude }, model }
}

export const coachSettingsStore = createPersistentStore({
  key: 'coach.settings',
  cloud: false,
  version: 2,
  schema: settingsSchema,
  migrate: migrateCoachSettings,
  fallback: { provider: 'gemini', keys: { gemini: '', claude: '' }, model: 'claude-opus-5-5' },
})

/** Who writes, with which key: what a request to the coach's AI needs. */
export type WriterChoice =
  { provider: 'gemini'; apiKey: string } | { provider: 'claude'; apiKey: string; model: CoachModel }

/** The chosen provider when its key is set, else the other one with a key; null when there is none. */
export function writerChoice(settings: CoachSettings): WriterChoice | null {
  const order: readonly CoachProvider[] =
    settings.provider === 'claude' ? ['claude', 'gemini'] : ['gemini', 'claude']
  for (const provider of order) {
    const apiKey = settings.keys[provider].trim()
    if (!apiKey) continue
    return provider === 'claude' ? { provider, apiKey, model: settings.model } : { provider, apiKey }
  }
  return null
}

const noteSchema = z.object({
  text: z.string(),
  model: z.string(),
  at: z.number(),
})

export type CoachNote = z.output<typeof noteSchema>

/** Commentary kept, so a game is never paid for twice; the oldest go first. */
export const NOTE_LIMIT = 200

/** Written commentary by subject (a game's analysis, or a day's report). */
export const coachNotesStore = createPersistentStore({
  key: 'coach.notes',
  cloud: true,
  version: 1,
  schema: z.record(z.string(), noteSchema),
  fallback: {},
  merge: (versions) => newestEntries(mergeRecords(versions, later), NOTE_LIMIT),
})

/** Adds a note, dropping the oldest beyond {@link NOTE_LIMIT}. */
export function withNote(
  notes: Readonly<Record<string, CoachNote>>,
  key: string,
  note: CoachNote,
): Record<string, CoachNote> {
  const entries = [...Object.entries(notes).filter(([existing]) => existing !== key), [key, note] as const]
  return Object.fromEntries(entries.toSorted(([, a], [, b]) => a.at - b.at).slice(-NOTE_LIMIT))
}

const savedWalkthroughSchema = z.object({
  walkthrough: walkthroughSchema,
  model: z.string(),
  at: z.number(),
})

export type SavedWalkthrough = z.output<typeof savedWalkthroughSchema>

/** Game reviews the coach's AI wrote, by game and analysis, so none is paid for twice. */
export const coachWalkthroughsStore = createPersistentStore({
  key: 'coach.walkthroughs',
  cloud: true,
  version: 1,
  schema: z.record(z.string(), savedWalkthroughSchema),
  fallback: {},
  merge: (versions) => newestEntries(mergeRecords(versions, later), NOTE_LIMIT),
})

/** Adds a walkthrough, dropping the oldest beyond {@link NOTE_LIMIT}. */
export function withWalkthrough(
  saved: Readonly<Record<string, SavedWalkthrough>>,
  key: string,
  entry: SavedWalkthrough,
): Record<string, SavedWalkthrough> {
  const entries = [...Object.entries(saved).filter(([existing]) => existing !== key), [key, entry] as const]
  return Object.fromEntries(entries.toSorted(([, a], [, b]) => a.at - b.at).slice(-NOTE_LIMIT))
}

/** Questions kept per game, and games with questions; the oldest go first. */
export const ANSWERS_PER_GAME = 40
export const GAMES_WITH_ANSWERS = 50
/** Longer questions are cut: a question about a position needs no essay. */
export const QUESTION_LIMIT = 400

const answerEntrySchema = z.object({
  /** The position asked about: a game position or one of the player's own lines. */
  fen: z.string().min(1).max(120),
  question: z.string().max(QUESTION_LIMIT),
  answer: z.string().max(4000),
  /** The model that wrote it; null for an answer by rule, without a key. */
  model: z.string().nullable(),
  at: z.number(),
})

export type AnswerEntry = z.output<typeof answerEntrySchema>

/** The player's questions to the coach in game reviews, and his answers, by game. */
export const coachAnswersStore = createPersistentStore({
  key: 'coach.answers',
  cloud: true,
  version: 1,
  schema: z.record(z.string(), z.array(answerEntrySchema).max(ANSWERS_PER_GAME)),
  fallback: {},
  // Questions asked on two devices all stay, in the order they were asked.
  merge: (versions) =>
    newestGames(
      mergeRecords(versions, (local, remote, base) =>
        mergeLists({ base, local, remote }, (entry) => `${entry.at}|${entry.question}`)
          .toSorted((a, b) => a.at - b.at)
          .slice(-ANSWERS_PER_GAME),
      ),
    ),
})

/** The games with the newest questions, within {@link GAMES_WITH_ANSWERS}. */
function newestGames(saved: Readonly<Record<string, readonly AnswerEntry[]>>): Record<string, AnswerEntry[]> {
  const newest = (entries: readonly AnswerEntry[]) => Math.max(...entries.map((answer) => answer.at))
  return Object.fromEntries(
    Object.entries(saved)
      .toSorted(([, a], [, b]) => newest(b) - newest(a))
      .slice(0, GAMES_WITH_ANSWERS)
      .map(([id, entries]) => [id, [...entries]]),
  )
}

/** Adds an answer to a game's conversation, keeping the newest per game and the newest games. */
export function withAnswer(
  saved: Readonly<Record<string, readonly AnswerEntry[]>>,
  gameId: string,
  entry: AnswerEntry,
): Record<string, AnswerEntry[]> {
  return newestGames({ ...saved, [gameId]: [...(saved[gameId] ?? []), entry].slice(-ANSWERS_PER_GAME) })
}
