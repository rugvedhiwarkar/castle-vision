import { X } from 'lucide-react'
import { Link } from 'react-router'
import { BESIDE_BOARD } from '@/components/ui/useBesideBoard'
import { themeName } from '@/features/tactics/themeFilter'
import { themeTrainerPath } from '@/features/tactics/themeQuery'
import type { Insights } from './insights'
import styles from './InsightsPanel.module.css'

const PHASE_LABELS = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' } as const

/** On a phone the panel is below the board, out of sight of the link that opened it. */
const showOnPhone = (panel: HTMLElement | null) => {
  if (panel && !window.matchMedia(BESIDE_BOARD).matches) panel.scrollIntoView({ block: 'start' })
}

/**
 * Right of the plan's board in place of the session, opened by "What your games say": where the
 * player loses points, the tactics they miss and how they handle the clock.
 */
export function InsightsPanel({ insights, onClose }: { insights: Insights; onClose: () => void }) {
  const worst = Math.max(1, ...insights.phases.map((phase) => phase.averageLoss))
  const { timeTrouble, conversion } = insights
  return (
    <section ref={showOnPhone} className={styles.card} aria-labelledby="insights-title">
      <div className={styles.header}>
        <h2 id="insights-title" className={styles.title}>
          What your games say
        </h2>
        <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <p className={styles.muted}>
        From {insights.gamesAnalysed} analysed {insights.gamesAnalysed === 1 ? 'game' : 'games'}.
      </p>

      <h3 className={styles.subTitle}>Winning chances lost per move</h3>
      <dl className={styles.bars}>
        {insights.phases.map((phase) => (
          <div key={phase.phase} className={styles.bar}>
            <dt>
              {PHASE_LABELS[phase.phase]}
              {phase.phase === insights.weakestPhase && <span className={styles.badge}>Weakest</span>}
            </dt>
            <dd>
              <span className={styles.track}>
                <span
                  className={styles.fill}
                  style={{ inlineSize: `${(phase.averageLoss / worst) * 100}%` }}
                />
              </span>
              <span className={styles.value}>
                {phase.moves === 0 ? '—' : `${phase.averageLoss.toFixed(1)}%`}
                <span className={styles.muted}>
                  {' '}
                  · {phase.errors} {phase.errors === 1 ? 'error' : 'errors'}
                </span>
              </span>
            </dd>
          </div>
        ))}
      </dl>

      {insights.missedThemes.length > 0 && (
        <>
          <h3 className={styles.subTitle}>Tactics you missed</h3>
          <ul className={styles.chips}>
            {insights.missedThemes.slice(0, 6).map(({ theme, count }) => (
              <li key={theme} className={styles.chip}>
                <Link to={themeTrainerPath({ themes: [theme], match: 'any' })}>{themeName(theme)}</Link> ×{' '}
                {count}
              </li>
            ))}
          </ul>
        </>
      )}

      <dl className={styles.facts}>
        {timeTrouble && (
          <div>
            <dt className={styles.muted}>Mistakes in time trouble</dt>
            <dd>
              {timeTrouble.inTimeTrouble} of {timeTrouble.errors}
            </dd>
          </div>
        )}
        {conversion && conversion.winningGames > 0 && (
          <div>
            <dt className={styles.muted}>Winning positions converted</dt>
            <dd>
              {conversion.won} of {conversion.winningGames}
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}
