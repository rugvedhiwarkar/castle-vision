import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Download, FileUp, Square } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { ToggleChips } from '@/components/ui/ToggleChips'
import { usePersistentState } from '@/hooks/usePersistentState'
import { fetchChessComGames } from '../chesscom'
import {
  GAME_COUNTS,
  IMPORT_SITES,
  SITE_NAMES,
  SPEEDS,
  type GameCount,
  type ImportOptions,
  type ImportReport,
  type ImportSite,
  type Speed,
} from '../importOptions'
import { fetchLichessGames } from '../lichess'
import { GAME_LABELS } from '../model'
import { gamesFromPgnText } from '../pgnImport'
import { gamesSettingsStore, importGames } from '../store'
import styles from './ImportPanel.module.css'

type Feedback = { tone: 'info' | 'success' | 'error'; text: string; details?: readonly string[] }

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

const SITE_OPTIONS = IMPORT_SITES.map((site) => ({ value: site, label: SITE_NAMES[site] }))
const COUNT_OPTIONS = GAME_COUNTS.map((count) => ({
  value: count,
  label: count === 'all' ? 'All' : String(count),
}))
const SPEED_OPTIONS = SPEEDS.map((speed) => ({ value: speed, label: GAME_LABELS[speed] }))
/** "Later" comes first, as the default: analysing keeps the processor busy for a long time. */
const ANALYSE_OPTIONS = [
  { value: 'later', label: 'Analyse later' },
  { value: 'now', label: 'Analyse now' },
] as const

const FETCHERS = { chesscom: fetchChessComGames, lichess: fetchLichessGames } as const

function summary(added: number, report: ImportReport, analyseNow: boolean): Feedback {
  const details = [
    report.kept > added && `${plural(report.kept - added, 'game')} you had already imported.`,
    report.filtered > 0 && `${plural(report.filtered, 'game')} left out by your settings.`,
    report.unreadable > 0 && `${plural(report.unreadable, 'game')} could not be read.`,
  ].filter((detail): detail is string => typeof detail === 'string')
  if (report.kept === 0) return { tone: 'error', text: 'No games matched your settings.', details }
  const next = analyseNow
    ? 'Stockfish will analyse them in the background.'
    : 'Analyse them whenever you like from the list.'
  return {
    tone: 'success',
    text: added === 0 ? 'No new games.' : `Added ${plural(added, 'new game')}. ${next}`,
    details,
  }
}

/** Fetching from Chess.com or Lichess with the player's choices, and importing PGN from anywhere else. */
export function ImportPanel() {
  const [settings, setSettings] = usePersistentState(gamesSettingsStore)
  const [usernames, setUsernames] = useState<Record<ImportSite, string>>({
    chesscom: settings.chessComUsername,
    lichess: settings.lichessUsername,
  })
  const [running, setRunning] = useState<AbortController | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [pgn, setPgn] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const site = settings.site
  const username = usernames[site]
  // Always from the latest settings, so changes made while a fetch runs are never lost.
  const update = (patch: Partial<typeof settings>) => setSettings((current) => ({ ...current, ...patch }))

  const fetchGames = async (event: FormEvent) => {
    event.preventDefault()
    const name = username.trim()
    if (!name || running) return
    update(site === 'chesscom' ? { chessComUsername: name } : { lichessUsername: name })
    const controller = new AbortController()
    setRunning(controller)
    setFeedback({ tone: 'info', text: `Fetching your games from ${SITE_NAMES[site]}…` })
    const options: ImportOptions = {
      count: settings.count,
      speeds: settings.speeds,
      ratedOnly: settings.ratedOnly,
      skipBots: settings.skipBots,
    }
    try {
      const { games, report } = await FETCHERS[site](name, options, {
        signal: controller.signal,
        onProgress: (found) =>
          setFeedback({ tone: 'info', text: `Fetching… ${plural(found, 'game')} so far` }),
      })
      // The choice as it stands now: fetching can take minutes, and the player may change it meanwhile.
      const { analyseNow } = gamesSettingsStore.get()
      const added = await importGames(games, Date.now(), analyseNow)
      setFeedback(summary(added, report, analyseNow))
    } catch (error) {
      setFeedback(
        controller.signal.aborted
          ? { tone: 'info', text: 'Stopped. Nothing was imported.' }
          : { tone: 'error', text: error instanceof Error ? error.message : String(error) },
      )
    } finally {
      setRunning(null)
    }
  }

  const importText = async (text: string) => {
    const { games, errors } = gamesFromPgnText(text, [settings.chessComUsername, settings.lichessUsername])
    if (games.length === 0) {
      setFeedback({ tone: 'error', text: 'No game could be imported from this PGN.', details: errors })
      return
    }
    const { analyseNow } = gamesSettingsStore.get()
    const added = await importGames(games, Date.now(), analyseNow)
    setFeedback({
      ...summary(added, { kept: games.length, filtered: 0, unreadable: 0 }, analyseNow),
      details: errors,
    })
    setPgn('')
  }

  const importPasted = (event: FormEvent) => {
    event.preventDefault()
    if (pgn.trim()) void importText(pgn)
  }

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    void importText(await file.text())
  }

  return (
    <section className={styles.root} aria-labelledby="import-title">
      <h2 id="import-title" className={styles.title}>
        Import games
      </h2>

      <form className={styles.row} onSubmit={(event) => void fetchGames(event)}>
        <SegmentedControl
          label="From"
          value={site}
          options={SITE_OPTIONS}
          onChange={(value) => update({ site: value })}
          disabled={running !== null}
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
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={settings.skipBots}
            onChange={(event) => update({ skipBots: event.target.checked })}
          />
          Skip games against bots and computers
        </label>
        {site === 'chesscom' && settings.skipBots && (
          <p className={styles.hint}>
            Chess.com never includes games against its bots, so there are none to skip.
          </p>
        )}
        <SegmentedControl
          label="Analysis"
          value={settings.analyseNow ? 'now' : 'later'}
          options={ANALYSE_OPTIONS}
          onChange={(value) => update({ analyseNow: value === 'now' })}
        />

        <div className={styles.controls}>
          {running ? (
            <Button onClick={() => running.abort()}>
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

      <form className={styles.row} onSubmit={importPasted}>
        <label className={styles.label} htmlFor="pgn-text">
          From any other site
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
            Import PGN
          </Button>
          <Button onClick={() => fileInput.current?.click()}>
            <FileUp size={16} aria-hidden="true" />
            Choose a .pgn file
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

      {feedback && (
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
      )}
    </section>
  )
}
