/**
 * What the coach's writing needs from an AI provider, whichever it is (Gemini or Claude, with the
 * player's own key): one request in, its text out. Prompts, checks and rewrites live in
 * ./commentary, so both providers write under the same rules.
 */

/** A failure the player can read: the provider's own errors, put in plain words. */
export class CoachError extends Error {
  override name = 'CoachError'
}

/** A JSON Schema the answer must follow, for answers read as data (the game walkthrough). */
export interface JsonFormat {
  schema: Readonly<Record<string, unknown>>
}

export interface DraftRequest {
  system: string
  content: string
  /** Asks for JSON in this shape instead of prose. */
  format?: JsonFormat
  signal?: AbortSignal
  /** Called with the text so far, where the provider streams it. */
  onText?: (text: string) => void
}

export interface CoachWriter {
  /** The provider, as players know it: "Gemini" or "Claude". */
  name: string
  /** The model that writes, recorded with what it wrote. */
  model: string
  /** One answer, trimmed. Throws {@link CoachError} for failures a player can act on. */
  draft: (request: DraftRequest) => Promise<string>
}

/** Whether `error` is a cancelled request, which needs no message. */
export const isAbort = (error: unknown): boolean => error instanceof Error && error.name === 'AbortError'
