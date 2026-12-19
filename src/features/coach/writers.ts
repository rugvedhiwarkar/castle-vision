import type { WriterChoice } from './persistence'
import type { CoachWriter } from './writer'

/**
 * The writer for the player's choice. Each provider's client loads only when someone asks the
 * coach to write, so pages stay light without a key (the Anthropic SDK above all).
 */
export async function createWriter(choice: WriterChoice): Promise<CoachWriter> {
  if (choice.provider === 'gemini') {
    const { geminiWriter } = await import('./geminiWriter')
    return geminiWriter(choice.apiKey)
  }
  const { claudeWriter, coachClient } = await import('./claudeWriter')
  return claudeWriter(coachClient(choice.apiKey), choice.model)
}
