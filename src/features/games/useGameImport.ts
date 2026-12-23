import { useState } from 'react'
import { countUsage } from '@/features/usage/usage'
import { fetchChessComGames } from './chesscom'
import { SITE_NAMES, type ImportReport, type ImportSite } from './importOptions'
import { fetchLichessGames } from './lichess'
import { gamesFromPgnText } from './pgnImport'
import { gamesSettingsStore, importGames } from './store'

export interface ImportFeedback {
  tone: 'info' | 'success' | 'error'
  text: string
  details?: readonly string[]
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

const FETCHERS = { chesscom: fetchChessComGames, lichess: fetchLichessGames } as const

function summary(added: number, report: ImportReport, analyseNow: boolean): ImportFeedback {
  const unreadable = report.unreadable > 0 ? [`${plural(report.unreadable, 'game')} could not be read.`] : []
  if (report.kept === 0) {
    const filtered =
      report.filtered > 0 ? [`${plural(report.filtered, 'game')} left out by your settings.`] : []
    return { tone: 'error', text: 'No games matched your settings.', details: [...filtered, ...unreadable] }
  }
  if (added === 0) return { tone: 'info', text: 'No new games.', details: unreadable }
  const next = analyseNow ? ' Stockfish will analyse them in the background.' : ''
  return { tone: 'success', text: `Added ${plural(added, 'new game')}.${next}`, details: unreadable }
}

/** Importing games, by fetching them or from PGN, and what came of the latest import. */
export function useGameImport() {
  const [running, setRunning] = useState<AbortController | null>(null)
  const [feedback, setFeedback] = useState<ImportFeedback | null>(null)

  const fetchFrom = async (site: ImportSite, username: string) => {
    const name = username.trim()
    if (!name || running) return
    // The settings are read from the store, so they are always the latest ones.
    const { count, speeds, ratedOnly, skipBots } = gamesSettingsStore.get()
    const controller = new AbortController()
    setRunning(controller)
    setFeedback({ tone: 'info', text: `Fetching your games from ${SITE_NAMES[site]}…` })
    try {
      const { games, report } = await FETCHERS[site](
        name,
        { count, speeds, ratedOnly, skipBots },
        {
          signal: controller.signal,
          onProgress: (found) =>
            setFeedback({ tone: 'info', text: `Fetching… ${plural(found, 'game')} so far` }),
        },
      )
      // The choice as it stands now: fetching can take minutes, and the player may change it meanwhile.
      const { analyseNow } = gamesSettingsStore.get()
      const added = await importGames(games, Date.now(), analyseNow)
      countUsage('games-imported', site, added)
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

  /** Whether any game could be read from the text. */
  const importPgn = async (text: string): Promise<boolean> => {
    const { chessComUsername, lichessUsername } = gamesSettingsStore.get()
    const { games, errors } = gamesFromPgnText(text, [chessComUsername, lichessUsername])
    if (games.length === 0) {
      setFeedback({ tone: 'error', text: 'No game could be imported from this PGN.', details: errors })
      return false
    }
    const { analyseNow } = gamesSettingsStore.get()
    const added = await importGames(games, Date.now(), analyseNow)
    countUsage('games-imported', 'pgn', added)
    setFeedback({
      ...summary(added, { kept: games.length, filtered: 0, unreadable: 0 }, analyseNow),
      details: errors,
    })
    return true
  }

  return { running: running !== null, stop: () => running?.abort(), feedback, fetchFrom, importPgn }
}

export type GameImport = ReturnType<typeof useGameImport>
