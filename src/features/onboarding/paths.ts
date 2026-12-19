import type { WelcomeEntry } from './model'

export const WELCOME_PATH = '/welcome'

/** The welcome, starting at `from` for a run that skips its beginning. */
export const welcomePath = (from?: WelcomeEntry): string =>
  from && from !== 'hello' ? `${WELCOME_PATH}?from=${from}` : WELCOME_PATH
