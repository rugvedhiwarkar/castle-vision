import Anthropic, {
  APIConnectionError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  PermissionDeniedError,
  RateLimitError,
} from '@anthropic-ai/sdk'
import type { CoachModel } from './persistence'
import { CoachError, type CoachWriter, type DraftRequest } from './writer'

/** The slice of the Anthropic client the coach uses; injectable for tests. */
export type CoachClient = Pick<Anthropic, 'beta'>

/** The Anthropic errors a player can act on, in plain words. */
function explain(error: unknown): Error {
  if (error instanceof CoachError) return error
  if (error instanceof APIUserAbortError) return new DOMException('The request was cancelled.', 'AbortError')
  if (error instanceof AuthenticationError || error instanceof PermissionDeniedError) {
    return new CoachError('Your Claude API key was not accepted. Check it in Preferences.')
  }
  if (error instanceof RateLimitError) {
    return new CoachError('Claude is busy or your usage limit is reached. Try again in a minute.')
  }
  if (error instanceof APIConnectionError) {
    return new CoachError('Could not reach Claude. Check your internet connection.')
  }
  if (error instanceof APIError)
    return new CoachError(`Claude reported an error (${error.status ?? 'unknown'}).`)
  return error instanceof Error ? error : new CoachError(String(error))
}

/** The coach writing with Claude: streamed, at medium effort, JSON through structured outputs. */
export function claudeWriter(client: CoachClient, model: CoachModel): CoachWriter {
  const opus = model === 'claude-opus-5-5'
  return {
    name: 'Claude',
    model,
    draft: async ({ system, content, format, signal, onText }: DraftRequest) => {
      try {
        const stream = client.beta.messages.stream(
          {
            model,
            max_tokens: 16_000,
            system,
            messages: [{ role: 'user', content }],
            output_config: format
              ? { effort: 'medium', format: { type: 'json_schema', schema: { ...format.schema } } }
              : { effort: 'medium' },
            // If a safety check declines the request, the API retries it on a suitable model.
            ...(opus ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
          },
          { signal },
        )
        stream.on('text', (_delta, snapshot) => onText?.(snapshot))
        const message = await stream.finalMessage()
        if (message.stop_reason === 'refusal')
          throw new CoachError('Claude declined to write this commentary.')
        return message.content
          .flatMap((block) => (block.type === 'text' ? [block.text] : []))
          .join('')
          .trim()
      } catch (error) {
        throw explain(error)
      }
    },
  }
}

/** A client for the player's key. Calling from the browser is safe here: the key is theirs and never leaves this device except to Anthropic. */
export const coachClient = (apiKey: string): CoachClient =>
  new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 })
