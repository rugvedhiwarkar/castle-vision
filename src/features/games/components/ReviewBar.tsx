import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Lightbulb, ListOrdered, RotateCcw, Star } from 'lucide-react'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { cx } from '@/lib/cx'
import { TOOL_KEYS } from './reviewKeys'
import styles from './ReviewBar.module.css'

/** A view of the move that can be switched on and off: Explain, Best or Retry. */
export interface ReviewTool {
  /** Off when it has nothing to show for this move; the button stays, disabled. */
  available: boolean
  active: boolean
  toggle: () => void
}

interface Step {
  disabled: boolean
  onClick: () => void
  /** What the step does here, for assistive technology: "Next move", "Next step"… */
  label: string
}

interface ReviewBarProps {
  back: Step
  next: Step
  explain: ReviewTool
  best: ReviewTool
  retry: ReviewTool
  onSummary: () => void
}

/**
 * The review's buttons, the same six in the same places on every move: a tool that does not
 * apply is disabled rather than removed, so nothing shifts under the pointer. They sit in the
 * page's action bar, pinned to the bottom of the window: the tools on the left, ‹ and Next on
 * the right, which ← and → also press.
 */
export function ReviewBar({ back, next, explain, best, retry, onSummary }: ReviewBarProps) {
  return (
    <ActionBar
      label="Review controls"
      start={
        <>
          <ToolButton
            tool={explain}
            icon={<Lightbulb size={16} aria-hidden="true" />}
            shortcut={TOOL_KEYS.explain}
          >
            Explain
          </ToolButton>
          <ToolButton tool={best} icon={<Star size={16} aria-hidden="true" />} shortcut={TOOL_KEYS.best}>
            Best
          </ToolButton>
          <ToolButton tool={retry} icon={<RotateCcw size={16} aria-hidden="true" />}>
            Retry
          </ToolButton>
          <Button className={styles.tool} onClick={onSummary} aria-label="Summary">
            <ListOrdered size={16} aria-hidden="true" />
            <span className={styles.label}>Summary</span>
          </Button>
        </>
      }
    >
      <Button
        className={styles.back}
        onClick={back.onClick}
        disabled={back.disabled}
        aria-label={back.label}
        aria-keyshortcuts="ArrowLeft"
        title={`${back.label} (←)`}
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </Button>
      <Button
        variant="primary"
        className={styles.next}
        onClick={next.onClick}
        disabled={next.disabled}
        aria-label={next.label}
        aria-keyshortcuts="ArrowRight"
      >
        Next
        <ChevronRight size={18} aria-hidden="true" />
        <KeyHint>→</KeyHint>
      </Button>
    </ActionBar>
  )
}

function ToolButton({
  tool,
  icon,
  shortcut,
  children,
}: {
  tool: ReviewTool
  icon: ReactNode
  shortcut?: string
  children: string
}) {
  return (
    <Button
      className={cx(styles.tool, tool.active && styles.active)}
      aria-label={children}
      aria-pressed={tool.active}
      aria-keyshortcuts={shortcut?.toUpperCase()}
      disabled={!tool.available}
      onClick={tool.toggle}
    >
      {icon}
      <span className={styles.label}>{children}</span>
      {shortcut && <KeyHint>{shortcut.toUpperCase()}</KeyHint>}
    </Button>
  )
}
