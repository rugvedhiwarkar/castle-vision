import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { INITIAL_FEN, sideToMove } from '@/lib/chess/position'
import { AnalysisBoard } from './components/AnalysisBoard'
import styles from './AnalysisPage.module.css'

const isValidFen = (fen: string): boolean => {
  try {
    sideToMove(fen)
    return true
  } catch {
    return false
  }
}

/** A free analysis board; `?fen=` opens a given position, so positions can be linked to. */
export function AnalysisPage() {
  const [params, setParams] = useSearchParams()
  const requested = params.get('fen')?.trim() ?? ''
  const fen = requested && isValidFen(requested) ? requested : INITIAL_FEN
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = (event: FormEvent) => {
    event.preventDefault()
    const next = draft.trim()
    if (!isValidFen(next)) {
      setError('That is not a valid position (FEN).')
      return
    }
    setError(null)
    setDraft('')
    setParams({ fen: next })
  }

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>analysis board</h1>
        <p className={styles.lead}>Play any moves and see what Stockfish thinks. Arrow keys step, F flips.</p>
      </header>

      <AnalysisBoard key={fen} game={{ fen }}>
        <form className={styles.load} onSubmit={load}>
          <label className={styles.label} htmlFor="analysis-fen">
            Set up a position
          </label>
          <div className={styles.row}>
            <input
              id="analysis-fen"
              className={styles.input}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Paste a FEN"
              spellCheck={false}
              autoComplete="off"
              aria-invalid={error !== null}
              aria-describedby={error ? 'analysis-fen-error' : undefined}
            />
            <Button type="submit" disabled={draft.trim() === ''}>
              Load
            </Button>
            {fen !== INITIAL_FEN && <Button onClick={() => setParams({})}>Starting position</Button>}
          </div>
          {error && (
            <p id="analysis-fen-error" className={styles.error} role="alert">
              {error}
            </p>
          )}
        </form>
      </AnalysisBoard>
    </div>
  )
}
