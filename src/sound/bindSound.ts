import type { PersistentStore } from '@/lib/storage/persistentStore'
import type { Preferences } from '@/preferences/model'
import { sounds } from './soundPlayer'

/** Keeps the sound player in step with the sound preferences; returns an unsubscribe function. */
export function bindSound(store: PersistentStore<Preferences>): () => void {
  const apply = () => {
    const { sound, soundVolume } = store.get()
    sounds.configure({ enabled: sound, volume: soundVolume })
  }
  apply()
  sounds.unlockOnFirstGesture()
  return store.subscribe(apply)
}
