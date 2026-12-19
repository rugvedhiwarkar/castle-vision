import { Cpu, Minus, Plus } from 'lucide-react'
import { cx } from '@/lib/cx'
import type { EngineAnalysis, EngineStatus } from '../engine'
import { formatLine, formatScore } from '../evaluation'
import { ENGINE_LINES, type AnalysisSettings } from '../persistence'
import { ANALYSIS_DEPTH } from '../useLiveAnalysis'
import styles from './EngineLines.module.css'

/** Moves shown per engine line; longer lines are mostly noise. */
const LINE_MOVES = 12

interface EngineLinesProps {
  fen: string
  status: EngineStatus
  analysis: EngineAnalysis | null
  settings: AnalysisSettings
  onSettings: (patch: Partial<AnalysisSettings>) => void
  /** Plays the first move of a line. */
  onPlay: (uci: string) => void
}

const formatNps = (nps: number): string =>
  nps >= 1_000_000 ? `${(nps / 1_000_000).toFixed(1)}M` : `${Math.round(nps / 1000)}k`

function statusText(status: EngineStatus, analysis: EngineAnalysis | null): string {
  switch (status.phase) {
    case 'idle':
      return 'Starting…'
    case 'loading':
      return status.total > 0
        ? `Loading Stockfish… ${Math.floor((status.loaded / status.total) * 100)}%`
        : 'Loading Stockfish…'
    case 'error':
      return status.message
    case 'ready':
      if (!analysis) return 'Thinking…'
      return [
        `depth ${analysis.depth}/${ANALYSIS_DEPTH}`,
        analysis.nps ? `${formatNps(analysis.nps)} nodes/s` : null,
        analysis.done ? 'done' : null,
      ]
        .filter(Boolean)
        .join(' · ')
  }
}

/** Stockfish's best lines for the position, with the controls that shape them. */
export function EngineLines({ fen, status, analysis, settings, onSettings, onPlay }: EngineLinesProps) {
  const noMoves = analysis?.done && analysis.bestMove === null
  return (
    <section className={styles.root} aria-label="Stockfish">
      <header className={styles.header}>
        <button
          type="button"
          className={cx(styles.toggle, settings.engine && styles.on)}
          aria-pressed={settings.engine}
          onClick={() => onSettings({ engine: !settings.engine })}
        >
          <Cpu size={16} aria-hidden="true" />
          Stockfish
        </button>
        <p className={cx(styles.status, status.phase === 'error' && styles.error)} aria-live="polite">
          {settings.engine ? statusText(status, analysis) : 'Off: think for yourself first'}
        </p>
        <div className={styles.count} role="group" aria-label="Number of lines">
          <button
            type="button"
            aria-label="Fewer lines"
            disabled={settings.lines <= ENGINE_LINES.min}
            onClick={() => onSettings({ lines: settings.lines - 1 })}
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <span>{settings.lines}</span>
          <button
            type="button"
            aria-label="More lines"
            disabled={settings.lines >= ENGINE_LINES.max}
            onClick={() => onSettings({ lines: settings.lines + 1 })}
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>
      </header>

      {settings.engine && (
        <ol className={styles.lines}>
          {noMoves && <li className={styles.placeholder}>No legal moves: the game is over.</li>}
          {!noMoves &&
            Array.from({ length: settings.lines }, (_, index) => {
              const line = analysis?.lines[index]
              const text = line ? formatLine(fen, line.pv, LINE_MOVES) : ''
              const first = line?.pv[0]
              return (
                <li key={index}>
                  {line && first ? (
                    <button
                      type="button"
                      className={styles.line}
                      title="Play this move"
                      onClick={() => onPlay(first)}
                    >
                      <span
                        className={cx(
                          styles.score,
                          (line.score.kind === 'mate'
                            ? line.score.winner === 'white'
                            : line.score.value >= 0) && styles.whiteScore,
                        )}
                      >
                        {formatScore(line.score)}
                      </span>
                      <span className={styles.moves}>{text}</span>
                    </button>
                  ) : (
                    <span className={cx(styles.line, styles.empty)} aria-hidden="true" />
                  )}
                </li>
              )
            })}
        </ol>
      )}

      <label className={styles.arrow}>
        <input
          type="checkbox"
          checked={settings.arrow}
          onChange={(event) => onSettings({ arrow: event.target.checked })}
        />
        Show the best move as an arrow
      </label>
    </section>
  )
}
