import { useState } from 'react'
import { Cpu } from 'lucide-react'
import { Button, type ButtonProps } from '@/components/ui/Button'
import type { AnalysisGame } from './AnalysisBoard'
import { AnalysisDialog } from './AnalysisDialog'

interface AnalyseButtonProps extends Omit<ButtonProps, 'onClick' | 'children'> {
  /** Built when clicked, so the button can sit on a page that is still changing. */
  game: AnalysisGame | (() => AnalysisGame)
  /** Heading of the analysis, e.g. "Puzzle 0aB1c". */
  title?: string
  label?: string
}

/** Opens the Stockfish analysis board over the page. */
export function AnalyseButton({
  game,
  title = 'Analysis',
  label = 'Analyse with Stockfish',
  ...buttonProps
}: AnalyseButtonProps) {
  const [open, setOpen] = useState<AnalysisGame | null>(null)
  return (
    <>
      <Button {...buttonProps} onClick={() => setOpen(typeof game === 'function' ? game() : game)}>
        <Cpu size={16} aria-hidden="true" />
        {label}
      </Button>
      {open && <AnalysisDialog game={open} title={title} onClose={() => setOpen(null)} />}
    </>
  )
}
