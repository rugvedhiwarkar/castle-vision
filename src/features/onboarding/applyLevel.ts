import { playRatingsFor } from '@/features/play/maiaPlay'
import { playSettingsStore, type PlaySettings } from '@/features/play/persistence'
import type { Level } from '@/features/profiles/level'
import { activeProfile, updateProfile } from '@/features/profiles/model'
import { profilesStore } from '@/features/profiles/persistence'
import { startingGlicko, type Glicko } from '@/features/tactics/trainer/glicko'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'

/**
 * Telling the app your level tunes the settings that start from a guess. Pages that only
 * suggest (Woodpecker's preset, the courses, the plan) read the level themselves.
 */

export interface LevelChanges {
  /** The puzzle rating to start from, or null to keep one the player has already earned. */
  glicko: Glicko | null
  play: PlaySettings
}

export function levelChanges(
  level: Level,
  current: { puzzlesPlayed: number; play: PlaySettings },
): LevelChanges {
  return {
    glicko: current.puzzlesPlayed === 0 ? startingGlicko(level.rating) : null,
    play: { ...current.play, ...playRatingsFor(level.rating) },
  }
}

/** Saves the active profile's level and applies it to puzzles and Play. */
export function setLevel(level: Level): void {
  const { glicko, play } = levelChanges(level, {
    puzzlesPlayed: trainerProgressStore.get().history.length,
    play: playSettingsStore.get(),
  })
  profilesStore.set((state) => updateProfile(state, activeProfile(state).id, { level }))
  if (glicko) trainerProgressStore.set((progress) => ({ ...progress, glicko }))
  playSettingsStore.set(play)
}
