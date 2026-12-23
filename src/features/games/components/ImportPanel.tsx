import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Download, FileUp, Square } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { ToggleChips } from '@/components/ui/ToggleChips'
import { usePersistentState } from '@/hooks/usePersistentState'
import {
  GAME_COUNTS,
  IMPORT_SITES,
  SITE_NAMES,
  SPEEDS,
  type GameCount,
  type ImportSite,
  type Speed,
} from '../importOptions'
import { GAME_LABELS } from '../model'
import { gamesSettingsStore } from '../store'
import type { GameImport, ImportFeedback } from '../useGameImport'
import styles from './ImportPanel.module.css'

const SITE_OPTIONS = IMPORT_SITES.map((site) => ({ value: site, label: SITE_NAMES[site] }))
const COUNT_OPTIONS = GAME_COUNTS.map((count) => ({
  value: count,
  label: count === 'all' ? 'All' : String(count),
}))
const SPEED_OPTIONS = SPEEDS.map((speed) => ({ value: speed, label: GAME_LABELS[speed] }))

/** Fetching from Chess.com or Lichess with the player's choices. */
export function ImportPanel({ running, stop, fetchFrom }: GameImport) {
  const [settings, setSettings] = usePersistentState(gamesSettingsStore)
  const [usernames, setUsernames] = useState<Record<ImportSite, string>>({
    chesscom: settings.chessComUsername,
    lichess: settings.lichessUsername,
  })
  const site = settings.site
  const username = usernames[site]
  // Always from the latest settings, so changes made while a fetch runs are never lost.
  const update = (patch: Partial<typeof settings>) => setSettings((current) => ({ ...current, ...patch }))

  const fetchGames = (event: FormEvent) => {
    event.preventDefault()
    const name = username.trim()
    if (!name || running) return
    update(site === 'chesscom' ? { chessComUsername: name } : { lichessUsername: name })
    void fetchFrom(site, name)
  }

  return (
    <section className={styles.root} aria-labelledby="import-title">
      <h2 id="import-title" className={styles.title}>
        Import games
      </h2>

      <form className={styles.row} onSubmit={fetchGames}>
        <SegmentedControl
          label="From"
          value={site}
          options={SITE_OPTIONS}
          onChange={(value) => update({ site: value })}
          disabled={running}
        />
        <label className={styles.label} htmlFor="import-username">
          {SITE_NAMES[site]} username
        </label>
        <input
          id="import-username"
          className={styles.input}
          value={username}
          onChange={(event) => setUsernames({ ...usernames, [site]: event.target.value })}
          placeholder="Your username"
          autoComplete="off"
          spellCheck={false}
        />

        <SegmentedControl<GameCount>
          label="How many"
          value={settings.count}
          options={COUNT_OPTIONS}
          onChange={(count) => update({ count })}
        />
        {settings.count === 'all' && (
          <p className={styles.hint}>
            Every game you have played. A long history takes a while to fetch, and analysis takes about a
            minute and a half per game.
          </p>
        )}
        <ToggleChips<Speed>
          label="Speeds"
          options={SPEED_OPTIONS}
          selected={settings.speeds}
          onChange={(speeds) => update({ speeds })}
        />
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={settings.ratedOnly}
            onChange={(event) => update({ ratedOnly: event.target.checked })}
          />
          Rated games only
        </label>
        {/* Chess.com never includes games against its bots, so there is nothing to choose. */}
        {site === 'lichess' && (
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={settings.skipBots}
              onChange={(event) => update({ skipBots: event.target.checked })}
            />
            Skip games against bots
          </label>
        )}
        <div className={styles.controls}>
          {running ? (
            <Button onClick={stop}>
              <Square size={16} aria-hidden="true" />
              Stop
            </Button>
          ) : (
            <Button type="submit" variant="primary" disabled={username.trim() === ''}>
              <Download size={16} aria-hidden="true" />
              Import games
            </Button>
          )}
        </div>
      </form>
    </section>
  )
}

/** "Later" comes first, as the default: analysing keeps the processor busy for a long time. */
const ANALYSE_OPTIONS = [
  { value: 'later', label: 'Later' },
  { value: 'now', label: 'Now' },
] as const

/** Whether Stockfish analyses imported games straight away. */
export function AnalysisChoice() {
  const [settings, setSettings] = usePersistentState(gamesSettingsStore)
  return (
    <SegmentedControl
      label="Analyse new games"
      value={settings.analyseNow ? 'now' : 'later'}
      options={ANALYSE_OPTIONS}
      onChange={(value) => setSettings((current) => ({ ...current, analyseNow: value === 'now' }))}
    />
  )
}

/** Games from anywhere else, pasted or from a file. */
export function PgnPanel({ importPgn }: GameImport) {
  const [pgn, setPgn] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const importPasted = (event: FormEvent) => {
    event.preventDefault()
    if (!pgn.trim()) return
    void importPgn(pgn).then((imported) => {
      if (imported) setPgn('')
    })
  }

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void importPgn(await file.text())
  }

  return (
    <section className={styles.root} aria-label="Import PGN">
      <form className={styles.row} onSubmit={importPasted}>
        <label className={styles.title} htmlFor="pgn-text">
          Other sites
        </label>
        <textarea
          id="pgn-text"
          className={styles.textarea}
          value={pgn}
          onChange={(event) => setPgn(event.target.value)}
          placeholder="Paste one or more games in PGN"
          rows={3}
          spellCheck={false}
        />
        <div className={styles.controls}>
          <Button type="submit" disabled={pgn.trim() === ''}>
            Import
          </Button>
          <Button onClick={() => fileInput.current?.click()}>
            <FileUp size={16} aria-hidden="true" />
            File
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".pgn,application/x-chess-pgn,text/plain"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => void importFile(event)}
          />
        </div>
      </form>
    </section>
  )
}

export function ImportResult({ feedback }: { feedback: ImportFeedback }) {
  return (
    <div className={styles[feedback.tone]} role={feedback.tone === 'error' ? 'alert' : 'status'}>
      <p>{feedback.text}</p>
      {feedback.details && feedback.details.length > 0 && (
        <ul>
          {feedback.details.slice(0, 5).map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
