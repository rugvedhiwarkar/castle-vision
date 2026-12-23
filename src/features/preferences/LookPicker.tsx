import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { ChoiceGrid } from '@/components/ui/ChoiceGrid'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { cx } from '@/lib/cx'
import { boardImageUrl, pieceImageUrl } from '@/preferences/appearance'
import { offeredFamilies, shownPicks, type LookFamily } from '@/preferences/lookChoices'
import { boardThemeById } from '@/preferences/model'
import styles from './LookPicker.module.css'

interface LookPickerProps<T extends string> {
  label: string
  /** What the choices are, in the plural: "boards", "piece sets". */
  noun: string
  value: T
  options: readonly { value: T; label: string }[]
  picks: readonly T[]
  families: readonly LookFamily<T>[]
  renderPreview: (value: T) => ReactNode
  onChange: (value: T) => void
}

/**
 * A long catalogue kept from overwhelming: one row of good picks, and on request the rest
 * one small family at a time, opening on the family of the current choice.
 */
export function LookPicker<T extends string>({
  label,
  noun,
  value,
  options,
  picks,
  families,
  renderPreview,
  onChange,
}: LookPickerProps<T>) {
  const [expanded, setExpanded] = useState(false)
  const [chosenFamily, setChosenFamily] = useState<string | null>(null)
  const offered = options.map((option) => option.value)
  const available = offeredFamilies(families, offered)
  const family =
    available.find((candidate) => candidate.id === chosenFamily) ??
    available.find((candidate) => candidate.members.includes(value)) ??
    available[0]
  const shown = expanded ? (family?.members ?? []) : shownPicks(picks, value, offered)
  const visible = shown.flatMap((id) => options.filter((option) => option.value === id))

  return (
    <div className={styles.root}>
      {expanded && family && (
        <SegmentedControl
          label={`${label} family`}
          hideLabel
          value={family.id}
          options={available.map(({ id, label: name }) => ({ value: id, label: name }))}
          onChange={setChosenFamily}
        />
      )}
      <ChoiceGrid
        dense
        label={label}
        hideLabel
        value={value}
        options={visible}
        onChange={onChange}
        renderPreview={renderPreview}
      />
      <button
        type="button"
        className={styles.more}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? 'Show fewer' : `All ${options.length} ${noun}`}
        <ChevronDown size={14} aria-hidden="true" className={cx(expanded && styles.flipped)} />
      </button>
    </div>
  )
}

/**
 * A close-up of a real board corner with real pieces, at the artwork's full resolution:
 * both pieces stand on dark squares, where contrast is hardest to get right.
 */
export function LookSwatch({ boardTheme, pieceSet }: { boardTheme: string; pieceSet: string }) {
  const base = import.meta.env.BASE_URL
  return (
    <span className={styles.swatch}>
      <img
        className={styles.board}
        src={boardImageUrl(boardThemeById(boardTheme).file, base)}
        alt=""
        loading="lazy"
        decoding="async"
      />
      <img
        className={cx(styles.piece, styles.topRight)}
        src={pieceImageUrl(pieceSet, 'bQ', base)}
        alt=""
        loading="lazy"
        decoding="async"
      />
      <img
        className={cx(styles.piece, styles.bottomLeft)}
        src={pieceImageUrl(pieceSet, 'wN', base)}
        alt=""
        loading="lazy"
        decoding="async"
      />
    </span>
  )
}
