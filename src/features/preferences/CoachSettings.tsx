import { Sparkles } from 'lucide-react'
import { KeyGuide } from '@/features/coach/KeyGuide'
import { SettingRow } from './SettingsSection'

/** The AI the coach writes with, and the player's key for it (see KeyGuide). */
export function CoachSettings() {
  return (
    <SettingRow icon={Sparkles} title="the coach's ai" stacked>
      <KeyGuide />
    </SettingRow>
  )
}
