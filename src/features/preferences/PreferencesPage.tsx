import { useEffect, useState } from 'react'
import {
  Blend,
  Brush,
  ChevronDown,
  Cpu,
  Gauge,
  Grid2x2,
  Hash,
  Highlighter,
  Maximize2,
  MousePointerClick,
  Palette,
  Paintbrush,
  RotateCcw,
  SkipForward,
  Sparkles,
  Volume2,
  SunMoon,
  Swords,
} from 'lucide-react'
import { useLocation } from 'react-router'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { Slider } from '@/components/ui/Slider'
import { SwatchPicker } from '@/components/ui/SwatchPicker'
import { SHARED_BUILD } from '@/app/buildConfig'
import { BOARD_FAMILIES, BOARD_PICKS, PIECE_FAMILIES, PIECE_PICKS } from '@/preferences/lookChoices'
import {
  ARROW_COLORS,
  ARROW_OPACITY,
  ARROW_THICKNESS,
  BOARD_SIZE,
  BOARD_THEMES,
  PIECE_SETS,
  type AnimationSpeed,
  type EngineStrength,
} from '@/preferences/model'
import { offeredPieceSets } from '@/preferences/catalog'
import { pictureSource } from '@/preferences/pictureTheme'
import { PICTURE_THEME_ID, appThemeById } from '@/preferences/themes'
import { usePreferences } from '@/preferences/usePreferences'
import { sounds } from '@/sound/soundPlayer'
import { BackgroundSettings } from './BackgroundSettings'
import { CoachSettings } from './CoachSettings'
import { LookPicker, LookSwatch } from './LookPicker'
import { PreviewBoard } from './PreviewBoard'
import { sectionContentId } from './sectionIds'
import { SettingRow, SettingsSection } from './SettingsSection'
import { ThemePicker } from './ThemePicker'
import styles from './PreferencesPage.module.css'

const SECTIONS = [
  { id: 'theme', title: 'Theme' },
  { id: 'board', title: 'Board' },
  { id: 'arrows', title: 'Arrows' },
  { id: 'training', title: 'Training' },
  { id: 'coach', title: 'AI coach' },
  { id: 'reset', title: 'Reset' },
] as const
type SectionId = (typeof SECTIONS)[number]['id']

type ThemeMode = 'system' | 'picture' | 'theme'

const THEME_MODE_OPTIONS: readonly { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'follow system' },
  { value: 'picture', label: 'match background' },
  { value: 'theme', label: 'choose a theme' },
]

const THEME_OF_MODE: Readonly<Record<ThemeMode, string>> = {
  system: 'system',
  picture: PICTURE_THEME_ID,
  theme: 'dark',
}

const ENGINE_OPTIONS: readonly { value: EngineStrength; label: string }[] = [
  { value: 'lite', label: 'lite · 1.9 MB' },
  { value: 'full', label: 'full · 99 MB' },
]

const ANIMATION_OPTIONS: readonly { value: AnimationSpeed; label: string }[] = [
  { value: 'off', label: 'off' },
  { value: 'fast', label: 'fast' },
  { value: 'normal', label: 'normal' },
  { value: 'slow', label: 'slow' },
]

const ON_OFF = [
  { value: 'off', label: 'off' },
  { value: 'on', label: 'on' },
] as const

function OnOff({
  label,
  value,
  onChange,
}: {
  label: string
  value: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <SegmentedControl
      label={label}
      hideLabel
      value={value ? 'on' : 'off'}
      options={ON_OFF}
      onChange={(next) => onChange(next === 'on')}
    />
  )
}

const percent = (value: number) => `${Math.round(value * 100)}%`

export function PreferencesPage() {
  const { preferences, update, reset } = usePreferences()
  // Every visit starts with the sections closed, except one a link points at (#coach).
  const { hash } = useLocation()
  const linkedSection = SECTIONS.find(({ id }) => `#${id}` === hash)?.id
  const [openSections, setOpenSections] = useState<readonly SectionId[]>(linkedSection ? [linkedSection] : [])
  const pieceSet = PIECE_SETS.find((set) => set.id === preferences.pieceSet)
  const board = BOARD_THEMES.find((theme) => theme.id === preferences.boardTheme)
  const themeMode: ThemeMode =
    preferences.appTheme === 'system'
      ? 'system'
      : preferences.appTheme === PICTURE_THEME_ID
        ? 'picture'
        : 'theme'
  const themeLabel = appThemeById(preferences.appTheme)?.label
  const themeDescription = {
    system: 'Castle Vision dark or light, following your system.',
    picture: pictureSource(preferences)
      ? 'Colours taken from your background picture. A picture from a site that blocks this keeps the default theme.'
      : 'Choose a background picture below to take its colours; until then the default theme is used.',
    theme: `${themeLabel ?? 'Custom'} · themes from Monkeytype.`,
  }[themeMode]

  useEffect(() => {
    if (linkedSection) document.getElementById(linkedSection)?.scrollIntoView()
  }, [linkedSection])

  const isCollapsed = (id: SectionId) => !openSections.includes(id)
  const toggle = (id: SectionId) =>
    setOpenSections((current) =>
      current.includes(id) ? current.filter((section) => section !== id) : [...current, id],
    )

  /** The bar's toggle: a section it opens is also brought into view. */
  const toggleFromBar = (id: SectionId) => {
    toggle(id)
    if (!isCollapsed(id)) return
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }))
  }

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>preferences</h1>
      </header>

      <nav aria-label="Preference sections" className={styles.sectionBar}>
        {SECTIONS.map(({ id, title }) => (
          <button
            key={id}
            type="button"
            className={styles.sectionToggle}
            aria-expanded={!isCollapsed(id)}
            aria-controls={sectionContentId(id)}
            onClick={() => toggleFromBar(id)}
          >
            {title.toLowerCase()}
            <ChevronDown size={14} aria-hidden="true" className={styles.sectionChevron} />
          </button>
        ))}
      </nav>

      <div className={styles.layout}>
        <div className={styles.settings}>
          <SettingsSection
            id="theme"
            title="Theme"
            collapsed={isCollapsed('theme')}
            onToggle={() => toggle('theme')}
          >
            <SettingRow icon={SunMoon} title="app theme" description={themeDescription}>
              <SegmentedControl
                label="Theme mode"
                hideLabel
                value={themeMode}
                options={THEME_MODE_OPTIONS}
                onChange={(mode) => {
                  // Pressing the current mode again must not replace the chosen theme.
                  if (mode !== themeMode) update({ appTheme: THEME_OF_MODE[mode] })
                }}
              />
            </SettingRow>
            {themeMode === 'theme' && (
              <SettingRow icon={Paintbrush} title="colour theme" stacked>
                <ThemePicker value={preferences.appTheme} onChange={(appTheme) => update({ appTheme })} />
              </SettingRow>
            )}
            <SettingRow
              icon={Sparkles}
              title="glass panels"
              description="Frosted, see-through panels over a soft glow in the theme's colours, as on Lichess."
            >
              <OnOff label="Glass panels" value={preferences.glass} onChange={(glass) => update({ glass })} />
            </SettingRow>
            <BackgroundSettings preferences={preferences} update={update} />
            <SettingRow
              icon={Grid2x2}
              title="board"
              description={board ? `${board.label} · Lichess board artwork` : 'Board artwork from Lichess.'}
              stacked
            >
              <LookPicker
                label="Board theme"
                noun="boards"
                value={preferences.boardTheme}
                options={BOARD_THEMES.map(({ id, label }) => ({ value: id, label }))}
                picks={BOARD_PICKS}
                families={BOARD_FAMILIES}
                onChange={(boardTheme) => update({ boardTheme })}
                renderPreview={(id) => <LookSwatch boardTheme={id} pieceSet={preferences.pieceSet} />}
              />
            </SettingRow>
            <SettingRow
              icon={Swords}
              title="pieces"
              description={
                pieceSet &&
                `${pieceSet.label} by ${pieceSet.author} · ${pieceSet.licence}` +
                  (pieceSet.redistribution === 'restricted' ? ' · personal use, not shared in the code' : '')
              }
              stacked
            >
              <LookPicker
                label="Piece set"
                noun="piece sets"
                value={preferences.pieceSet}
                options={offeredPieceSets(SHARED_BUILD).map(({ id, label }) => ({ value: id, label }))}
                picks={PIECE_PICKS}
                families={PIECE_FAMILIES}
                onChange={(set) => update({ pieceSet: set })}
                renderPreview={(id) => <LookSwatch boardTheme={preferences.boardTheme} pieceSet={id} />}
              />
            </SettingRow>
          </SettingsSection>

          <SettingsSection
            id="board"
            title="Board"
            collapsed={isCollapsed('board')}
            onToggle={() => toggle('board')}
          >
            <SettingRow
              icon={Maximize2}
              title="board size"
              description="Drag the handle at the bottom-right corner of any board. Double-click it to reset."
            >
              <div className={styles.sizeRow}>
                <Slider
                  label="Board size"
                  value={preferences.boardSize ?? 640}
                  min={BOARD_SIZE.min}
                  max={BOARD_SIZE.max}
                  step={10}
                  format={(value) => (preferences.boardSize === null ? 'auto' : `${value}px`)}
                  onChange={(boardSize) => update({ boardSize })}
                />
                <Button onClick={() => update({ boardSize: null })} disabled={preferences.boardSize === null}>
                  auto
                </Button>
              </div>
            </SettingRow>
            <SettingRow
              icon={Volume2}
              title="move sounds"
              description="Wooden knocks for moves, captures and checks, and a bell when a game ends."
            >
              <OnOff
                label="Move sounds"
                value={preferences.sound}
                onChange={(sound) => {
                  update({ sound })
                  if (sound) sounds.play('move')
                }}
              />
            </SettingRow>
            {preferences.sound && (
              <SettingRow icon={Volume2} title="volume">
                <Slider
                  label="Sound volume"
                  value={preferences.soundVolume}
                  min={0}
                  max={1}
                  step={0.05}
                  format={percent}
                  onChange={(soundVolume) => {
                    update({ soundVolume: Math.round(soundVolume * 100) / 100 })
                    sounds.play('move')
                  }}
                />
              </SettingRow>
            )}
            <SettingRow
              icon={Hash}
              title="coordinates"
              description="Show a–h and 1–8 inside the edge squares."
            >
              <OnOff
                label="Coordinates"
                value={preferences.showCoordinates}
                onChange={(showCoordinates) => update({ showCoordinates })}
              />
            </SettingRow>
            <SettingRow
              icon={MousePointerClick}
              title="legal move hints"
              description="Dots on the squares a selected piece can move to."
            >
              <OnOff
                label="Legal move hints"
                value={preferences.showLegalMoves}
                onChange={(showLegalMoves) => update({ showLegalMoves })}
              />
            </SettingRow>
            <SettingRow
              icon={Highlighter}
              title="last move"
              description="Highlight the squares of the last move."
            >
              <OnOff
                label="Highlight last move"
                value={preferences.highlightLastMove}
                onChange={(highlightLastMove) => update({ highlightLastMove })}
              />
            </SettingRow>
            <SettingRow
              icon={Gauge}
              title="piece animation"
              description="How fast pieces glide between squares."
            >
              <SegmentedControl
                label="Piece animation"
                hideLabel
                value={preferences.animationSpeed}
                options={ANIMATION_OPTIONS}
                onChange={(animationSpeed) => update({ animationSpeed })}
              />
            </SettingRow>
          </SettingsSection>

          <SettingsSection
            id="arrows"
            title="Arrows"
            collapsed={isCollapsed('arrows')}
            onToggle={() => toggle('arrows')}
          >
            <p className={styles.note}>
              Right-click and drag to draw. Hold <kbd>Shift</kbd> for red, <kbd>Alt</kbd> for blue,{' '}
              <kbd>Alt</kbd>+<kbd>Shift</kbd> for yellow, <kbd>Ctrl</kbd> for purple and <kbd>Alt</kbd>+
              <kbd>Ctrl</kbd> for pink. A right-click on a square highlights it in the same way. Knight moves
              are drawn as an L.
            </p>
            <SettingRow icon={Palette} title="colour" description="Colour of a plain right-click arrow.">
              <SwatchPicker
                label="Arrow colour"
                value={preferences.arrowColor}
                options={ARROW_COLORS.map(({ id, label, color }) => ({ value: id, label, color }))}
                onChange={(arrowColor) => update({ arrowColor })}
              />
            </SettingRow>
            <SettingRow icon={Blend} title="opacity" description="Lower values let the pieces show through.">
              <Slider
                label="Arrow opacity"
                value={preferences.arrowOpacity}
                min={ARROW_OPACITY.min}
                max={ARROW_OPACITY.max}
                step={ARROW_OPACITY.step}
                format={percent}
                onChange={(arrowOpacity) => update({ arrowOpacity: Math.round(arrowOpacity * 100) / 100 })}
              />
            </SettingRow>
            <SettingRow icon={Brush} title="thickness" description="Line width of every arrow.">
              <Slider
                label="Arrow thickness"
                value={preferences.arrowThickness}
                min={ARROW_THICKNESS.min}
                max={ARROW_THICKNESS.max}
                step={ARROW_THICKNESS.step}
                onChange={(arrowThickness) => update({ arrowThickness })}
              />
            </SettingRow>
          </SettingsSection>

          <SettingsSection
            id="training"
            title="Training"
            collapsed={isCollapsed('training')}
            onToggle={() => toggle('training')}
          >
            <SettingRow
              icon={SkipForward}
              title="auto-advance"
              description="Load the next Woodpecker puzzle automatically after a solve."
            >
              <OnOff
                label="Auto-advance"
                value={preferences.autoAdvance}
                onChange={(autoAdvance) => update({ autoAdvance })}
              />
            </SettingRow>
            {/* Shared builds carry the lite engine only (see vite.shared.ts). */}
            {!SHARED_BUILD && (
              <SettingRow
                icon={Cpu}
                title="engine strength"
                description="Lite is far stronger than any human and loads at once. Full strength is a 99 MB download, made the first time you analyse."
              >
                <SegmentedControl
                  label="Engine strength"
                  hideLabel
                  value={preferences.engineStrength}
                  options={ENGINE_OPTIONS}
                  onChange={(engineStrength) => update({ engineStrength })}
                />
              </SettingRow>
            )}
          </SettingsSection>

          <SettingsSection
            id="coach"
            title="AI coach"
            collapsed={isCollapsed('coach')}
            onToggle={() => toggle('coach')}
          >
            <CoachSettings />
          </SettingsSection>

          <SettingsSection
            id="reset"
            title="Reset"
            collapsed={isCollapsed('reset')}
            onToggle={() => toggle('reset')}
          >
            <SettingRow
              icon={RotateCcw}
              title="reset preferences"
              description="Restore every setting on this page to its default. Training progress is kept."
            >
              <Button onClick={reset}>reset to defaults</Button>
            </SettingRow>
          </SettingsSection>
        </div>

        <aside className={styles.previewColumn} aria-label="Preview">
          <PreviewBoard />
        </aside>
      </div>
    </div>
  )
}
