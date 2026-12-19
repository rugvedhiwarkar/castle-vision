import { z } from 'zod'

/**
 * The coach's game review: a word before the game, one remark per key moment (keyed by
 * ply, so the review shows it on that move), and a closing thought. The same shape comes
 * from the templates and from Claude, whose answer is checked against this schema.
 */
export const walkthroughSchema = z.object({
  intro: z.string().min(1).max(2000),
  moments: z.array(z.object({ ply: z.number().int().min(1), text: z.string().min(1).max(2000) })).max(20),
  closing: z.string().min(1).max(2000),
})

export type Walkthrough = z.output<typeof walkthroughSchema>

/** Every piece of text in a walkthrough, for checking the moves it mentions. */
export const walkthroughText = (walkthrough: Walkthrough): string =>
  [walkthrough.intro, ...walkthrough.moments.map((moment) => moment.text), walkthrough.closing].join('\n\n')
