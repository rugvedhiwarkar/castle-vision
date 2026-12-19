/**
 * The coach who narrates lessons, plays and talks through games, and reviews them: Viktor,
 * a club coach in his fifties, warm and encouraging, who explains plainly and expects
 * good habits. Every place that names the coach takes it from here.
 */
export const COACH = {
  name: 'Viktor',
  /** For Claude's prompts: who the coach is and how he speaks. */
  character:
    'a club coach in his fifties: warm, patient and encouraging, plain-spoken, with high standards for good habits',
  /**
   * The recorded lessons' voice (`npm run data:voice`), chosen by the owner by ear from
   * `npm run voice:samples` (2026-11-14) because its tone stays the same from bubble to bubble:
   * a stored remix of Gemini's Bodi (made by voice:samples from the description in its REMIX;
   * Google keeps a stored voice for a year after its last use), a short style, and a low
   * temperature with a fixed seed. Changing any of those records every line again.
   *
   * `together` only sets how many bubbles share a request, which stretches the daily quota and
   * keeps existing recordings. The owner compared 5 with single takes by ear (`npm run
   * voice:compare`, 2026-11-18) and heard no real difference.
   */
  voice: {
    id: 'voice_s5rkyy97yjxb',
    style: 'calm and encouraging',
    temperature: 0.2,
    seed: 7,
    together: 5,
  },
} as const

/**
 * The reader of the Classic books courses (docs/plans/capablanca-course.md, "The reader: Elias"):
 * Elias, about 70, who keeps the shelf of classic books and reads their authors' words aloud. He
 * never coaches or judges a move; the coach does that, so the two voices stay easy to tell apart.
 * His portrait is the owner's painting, cropped to `elias.webp`.
 */
export const READER = {
  name: 'Elias',
  /** For Claude's prompts: who the reader is and how he speaks. */
  character:
    'a charismatic, scholarly man of about 70 who keeps a shelf of classic chess books: warm, steady and ' +
    'conversational, with a dry, gentle wit and a refined British accent',
  /**
   * Chosen by the owner by ear from `npm run voice:elias` (2026-11-23, version C): a stored remix of
   * the Sadaltager remix of their description, remixed again to be less dramatic, read with a steady
   * style at the coach's low temperature and fixed seed. Google keeps a stored voice for a year after
   * its last use; changing any of these records every line again.
   */
  voice: {
    id: 'voice_8tq3ap6quzbg',
    style: 'warm and gently witty, at a steady, natural pace',
    temperature: 0.2,
    seed: 7,
    together: 5,
  },
} as const
