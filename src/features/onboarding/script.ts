import { COACH } from '@/features/coach/persona'
import type { WelcomeStep } from './model'

/**
 * What the coach says on each welcome screen. Fixed lines, with no names or numbers, so
 * `npm run data:voice` can record them once for every player (`-- app/welcome`).
 */
export const WELCOME_SCRIPT: Readonly<Record<WelcomeStep, string>> = {
  hello:
    `Welcome to Castle Vision! I'm ${COACH.name}, and I'll be your coach. Everything here is free, ` +
    'and it all stays on this device, so there is no account to make. Give me two minutes and I will set things up for you.',
  name: 'First things first: what should I call you?',
  level:
    'How much chess have you played? Pick the one that sounds most like you. There are no wrong answers, ' +
    'and you can change it whenever you like.',
  goals:
    'What would you like to work on? Leave them all on if you are not sure. And how much time do you have on a typical day?',
  games:
    'Do you play on Lichess or Chess.com? Bring your games in, and I will go through them with you and find the ' +
    'moments that matter. You can always do this later.',
  coach:
    'One more thing, and it is optional. With an AI key I can write your game reviews in my own words. ' +
    'Gemini is free to start. Without a key, my built-in notes still explain every move.',
  start: "That's everything I need. Here is where I would begin.",
}

/** Said while the six puzzles of "Find my level" run. */
export const PLACEMENT_LINE =
  "Let's find your level together: six puzzles, each one chosen from how you did on the last. " +
  'Take your time, there is no clock.'

export const WELCOME_LINES: readonly string[] = [...Object.values(WELCOME_SCRIPT), PLACEMENT_LINE]
