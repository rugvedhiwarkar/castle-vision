import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { INITIAL_FEN, positionProblem } from '@/lib/chess/position'
import { AnalysisBoard } from './components/AnalysisBoard'
import styles from './AnalysisPage.module.css'

/** A free analysis board; `?fen=` opens a given position, so positions can be linked to. */
export function AnalysisPage() {
  const [params, setParams] = useSearchParams()
  const requested = params.get('fen')?.trim() ?? ''
  const linkProblem = requested ? positionProblem(requested) : null
  const fen = requested && !linkProblem ? requested : INITIAL_FEN
  const [draft, setDraft] = useState('')
  const [error, setError] = useState(linkProblem)

  const load = (event: FormEvent) => {
    event.preventDefault()
    const next = draft.trim()
    const problem = positionProblem(next)
    setError(problem)
    if (problem) return
    setDraft('')
    setParams({ fen: next })
  }

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>Analysis Board</h1>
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
