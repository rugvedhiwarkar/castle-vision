/**
 * On screen for the Hinglish video (docs/video/hinglish-script.md): the English videos' scenes, in
 * one film, each acted as before. Their cues are found in the English narration and timed to the
 * same share of the Hinglish clip, since each Hinglish scene says the same things in the same order.
 */
import { readFileSync } from 'node:fs'
import { parseVideoScript } from '../lib/videoScript.ts'
import type { VideoName } from '../lib/videoFiles.ts'
import { cacheMaia, closeSignInCards } from './app.ts'
import { film as featureTour } from './feature-tour.ts'
import type { SceneFilm, VideoFilm } from './film.ts'
import { film as introduction } from './introduction.ts'
import { film as preferences } from './preferences.ts'

const FILMS: Partial<Record<VideoName, VideoFilm>> = {
  introduction,
  'feature-tour': featureTour,
  preferences,
}

/** A scene of an English video, with that video's narration to find its cues in. */
function reuse(name: VideoName, number: number): SceneFilm {
  const scene = FILMS[name]?.scenes[number]
  const english = parseVideoScript(readFileSync(`docs/video/${name}-script.md`, 'utf8')).find(
    (entry) => entry.number === number,
  )
  if (!scene || !english) throw new Error(`${name} has no scene ${number}`)
  return { ...scene, cues: english.narration }
}

export const film: VideoFilm = {
  // The welcome is filmed live, as in the introduction, so the profile starts empty.
  setup: cacheMaia,
  scenes: {
    1: {
      before: async (d) => {
        await d.goto('/welcome')
        await d.card('Castle Vision', 'पूरा tour, Hinglish में', 0)
      },
      act: async (d) => {
        await d.wait(2600)
        await d.uncard()
        await d.point(d.page.getByText('Welcome to Castle Vision!').first())
      },
    },
    2: reuse('introduction', 2),
    3: reuse('introduction', 3),
    4: reuse('feature-tour', 3),
    5: reuse('feature-tour', 4),
    6: reuse('feature-tour', 5),
    7: reuse('feature-tour', 6),
    8: reuse('feature-tour', 7),
    9: reuse('feature-tour', 8),
    10: reuse('feature-tour', 9),
    11: reuse('feature-tour', 10),
    12: reuse('feature-tour', 11),
    13: reuse('feature-tour', 12),
    14: reuse('feature-tour', 13),
    15: reuse('feature-tour', 14),
    16: reuse('feature-tour', 15),
    17: reuse('preferences', 2),
    18: reuse('preferences', 3),
    19: reuse('preferences', 4),
    20: reuse('preferences', 5),
    21: reuse('preferences', 6),
    22: reuse('preferences', 7),
    23: reuse('preferences', 8),
    24: {
      before: async (d) => {
        await d.goto('/')
        await closeSignInCards(d)
      },
      act: async (d) => {
        await d.point(d.page.getByText(/Today/).first())
        await d.cue('सब कुछ free')
        await d.card('castlevision.app', 'Free, आपके browser में')
      },
    },
  },
}
