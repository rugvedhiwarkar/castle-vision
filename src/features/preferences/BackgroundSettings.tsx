import { useId, useState, type ChangeEvent } from 'react'
import { Blend, Droplets, Expand, ImageUp, Layers, Link2, Maximize, Snowflake, Wallpaper } from 'lucide-react'
import { ChoiceGrid } from '@/components/ui/ChoiceGrid'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { Slider } from '@/components/ui/Slider'
import { deleteBlob, putBlob } from '@/lib/storage/blobStore'
import { BACKGROUND_BLOB_KEY, refreshBackground } from '@/preferences/appearance'
import { backgroundTargetEdge, prepareBackgroundImage } from '@/preferences/backgroundImage'
import {
  BACKGROUND_BLUR,
  BACKGROUND_DIM,
  PANEL_BLUR,
  PANEL_OPACITY,
  type BackgroundFit,
  type BackgroundKind,
  type PanelSize,
  type Preferences,
} from '@/preferences/model'
import { BACKGROUND_GRADIENTS } from '@/preferences/themes'
import { SettingRow } from './SettingsSection'
import styles from './BackgroundSettings.module.css'

const KIND_OPTIONS: readonly { value: BackgroundKind; label: string }[] = [
  { value: 'none', label: 'none' },
  { value: 'default', label: 'default' },
  { value: 'gradient', label: 'gradient' },
  { value: 'upload', label: 'my image' },
  { value: 'url', label: 'image link' },
]

const FIT_OPTIONS: readonly { value: BackgroundFit; label: string }[] = [
  { value: 'fit', label: 'whole picture' },
  { value: 'fill', label: 'fill screen' },
]

const PANEL_SIZE_OPTIONS: readonly { value: PanelSize; label: string }[] = [
  { value: 'framed', label: 'framed' },
  { value: 'full', label: 'full screen' },
]

/** Very high-resolution photos are welcome: anything beyond screen size is scaled down once on upload. */
const MAX_UPLOAD_MB = 500
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

/**
 * Asks the browser to keep this site's storage under pressure, so a large picture is not
 * silently evicted, and reports whether there is room for `bytes` more.
 */
async function prepareStorage(bytes: number): Promise<boolean> {
  const storage = navigator.storage as StorageManager | undefined
  if (!storage) return true
  await storage.persist?.().catch(() => false)
  const estimate = await storage.estimate?.().catch(() => undefined)
  if (!estimate?.quota) return true
  return estimate.quota - (estimate.usage ?? 0) > bytes
}

const percent = (value: number) => `${Math.round(value * 100)}%`

interface BackgroundSettingsProps {
  preferences: Preferences
  update: (patch: Partial<Preferences>) => void
}

/** A picture or gradient behind the app, as Lichess's "Picture" background. */
export function BackgroundSettings({ preferences, update }: BackgroundSettingsProps) {
  const fileId = useId()
  const urlId = useId()
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadNote, setUploadNote] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [draftUrl, setDraftUrl] = useState(preferences.backgroundUrl)
  const kind = preferences.backgroundKind

  const onUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setUploadError('That file is not an image.')
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(`Please choose an image under ${MAX_UPLOAD_MB} MB.`)
      return
    }
    setUploadError(null)
    setUploadNote(null)
    setPreparing(true)
    try {
      const screenSize = { width: window.screen.width, height: window.screen.height }
      let prepared
      try {
        prepared = await prepareBackgroundImage(
          file,
          backgroundTargetEdge(screenSize, window.devicePixelRatio),
        )
      } catch {
        setUploadError(
          'This browser could not open the image; it may be too large for it. Try a smaller copy.',
        )
        return
      }
      if (!(await prepareStorage(prepared.blob.size))) {
        setUploadError('Not enough free storage for this image. Free up disk space or choose a smaller one.')
        return
      }
      try {
        await putBlob(BACKGROUND_BLOB_KEY, prepared.blob)
      } catch (error) {
        console.error('Could not store the background image', error)
        setUploadError(
          error instanceof DOMException && error.name === 'QuotaExceededError'
            ? 'Not enough free storage for this image. Free up disk space or choose a smaller one.'
            : 'The image could not be saved. Close other Castle Vision tabs and try again.',
        )
        return
      }
      const { original, stored } = prepared
      if (stored.width !== original.width) {
        setUploadNote(
          `Scaled from ${original.width}×${original.height} to ${stored.width}×${stored.height}, more than your screen can show, without compression.`,
        )
      }
      update({ backgroundKind: 'upload' })
      refreshBackground({ ...preferences, backgroundKind: 'upload' })
    } finally {
      setPreparing(false)
    }
  }

  const removeUpload = async () => {
    await deleteBlob(BACKGROUND_BLOB_KEY).catch(() => undefined)
    update({ backgroundKind: 'none' })
  }

  return (
    <>
      <SettingRow
        icon={Wallpaper}
        title="background"
        description="Put a picture or gradient behind the app. Panels turn see-through to show it."
      >
        <SegmentedControl
          label="Background"
          hideLabel
          value={kind}
          options={KIND_OPTIONS}
          onChange={(backgroundKind) => update({ backgroundKind })}
        />
      </SettingRow>

      {kind === 'gradient' && (
        <SettingRow icon={Wallpaper} title="gradient" stacked>
          <ChoiceGrid
            label="Background gradient"
            hideLabel
            value={preferences.backgroundGradient}
            options={BACKGROUND_GRADIENTS.map(({ id, label }) => ({ value: id, label }))}
            onChange={(backgroundGradient) => update({ backgroundGradient })}
            renderPreview={(id) => (
              <span
                className={styles.gradient}
                style={{ background: BACKGROUND_GRADIENTS.find((gradient) => gradient.id === id)?.css }}
              />
            )}
          />
        </SettingRow>
      )}

      {kind === 'upload' && (
        <SettingRow
          icon={ImageUp}
          title="your image"
          description={`Up to ${MAX_UPLOAD_MB} MB. Stays on this device; it is never uploaded anywhere.`}
        >
          <div className={styles.upload}>
            <label className={styles.fileButton} htmlFor={fileId} aria-disabled={preparing}>
              {preparing ? 'preparing…' : 'choose image…'}
            </label>
            <input
              id={fileId}
              type="file"
              accept="image/*"
              className="visually-hidden"
              disabled={preparing}
              onChange={(event) => void onUpload(event)}
            />
            <button type="button" className={styles.linkButton} onClick={() => void removeUpload()}>
              remove
            </button>
          </div>
          {uploadError && (
            <p className={styles.error} role="alert">
              {uploadError}
            </p>
          )}
          {uploadNote && (
            <p className={styles.note} role="status">
              {uploadNote}
            </p>
          )}
        </SettingRow>
      )}

      {kind === 'url' && (
        <SettingRow
          icon={Link2}
          title="image link"
          description="Address of an image on the web, e.g. https://…/photo.jpg"
        >
          <form
            className={styles.urlForm}
            onSubmit={(event) => {
              event.preventDefault()
              update({ backgroundUrl: draftUrl.trim() })
            }}
          >
            <label htmlFor={urlId} className="visually-hidden">
              Image link
            </label>
            <input
              id={urlId}
              type="url"
              inputMode="url"
              placeholder="https://"
              value={draftUrl}
              onChange={(event) => setDraftUrl(event.target.value)}
              onBlur={() => update({ backgroundUrl: draftUrl.trim() })}
            />
            <button type="submit" className={styles.fileButton}>
              apply
            </button>
          </form>
        </SettingRow>
      )}

      {(kind === 'default' || kind === 'upload' || kind === 'url') && (
        <SettingRow
          icon={Maximize}
          title="fit"
          description={
            preferences.backgroundFit === 'fit'
              ? 'Shows the whole picture, never enlarged past its own resolution, so it stays sharp.'
              : 'Covers the screen; edges are cropped and small pictures are enlarged.'
          }
        >
          <SegmentedControl
            label="Picture fit"
            hideLabel
            value={preferences.backgroundFit}
            options={FIT_OPTIONS}
            onChange={(backgroundFit) => update({ backgroundFit })}
          />
        </SettingRow>
      )}

      {kind !== 'none' && (
        <>
          <SettingRow
            icon={Droplets}
            title="blur"
            description="Soften the background so it does not distract."
          >
            <Slider
              label="Background blur"
              value={preferences.backgroundBlur}
              {...BACKGROUND_BLUR}
              format={(value) => `${value}px`}
              onChange={(backgroundBlur) => update({ backgroundBlur })}
            />
          </SettingRow>
          <SettingRow
            icon={Blend}
            title="dim"
            description="Lay the theme colour over the background for contrast."
          >
            <Slider
              label="Background dim"
              value={preferences.backgroundDim}
              {...BACKGROUND_DIM}
              format={percent}
              onChange={(backgroundDim) => update({ backgroundDim: Math.round(backgroundDim * 100) / 100 })}
            />
          </SettingRow>
          <SettingRow
            icon={Expand}
            title="page panel"
            description={
              preferences.panelSize === 'full'
                ? 'The panel under the pages reaches every edge of the window.'
                : 'The panel under the pages floats inside the window, with the picture around it.'
            }
          >
            <SegmentedControl
              label="Page panel size"
              hideLabel
              value={preferences.panelSize}
              options={PANEL_SIZE_OPTIONS}
              onChange={(panelSize) => update({ panelSize })}
            />
          </SettingRow>
          <SettingRow
            icon={Layers}
            title="panel opacity"
            description="How much of the picture shows through the panel. More opacity, easier reading."
          >
            <Slider
              label="Panel opacity"
              value={preferences.panelOpacity}
              {...PANEL_OPACITY}
              format={percent}
              onChange={(panelOpacity) => update({ panelOpacity: Math.round(panelOpacity * 100) / 100 })}
            />
          </SettingRow>
          <SettingRow
            icon={Snowflake}
            title="panel frost"
            description="How much the panel blurs what shows through it."
          >
            <Slider
              label="Panel frost"
              value={preferences.panelBlur}
              {...PANEL_BLUR}
              format={(value) => `${value}px`}
              onChange={(panelBlur) => update({ panelBlur })}
            />
          </SettingRow>
        </>
      )}
    </>
  )
}
