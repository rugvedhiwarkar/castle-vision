/**
 * What holds keyboard focus when a key is pressed: nothing in particular (`page`), a control that
 * acts on Enter and Space itself (`control`: a button or link), or a widget that also uses the arrow
 * keys (`arrows`: a slider, a set of radio buttons, a list box or a text field).
 */
export type FocusKind = 'page' | 'control' | 'arrows'

/**
 * Whether `key` asks for the page's Next action. Enter, Space and → all do, as in the puzzle trainer,
 * except where the focused element answers the key itself: a focused button already clicks on Enter
 * and Space (acting twice would skip a step), and a slider or radio group moves on →.
 */
export function isNextKey(key: string, focus: FocusKind): boolean {
  if (key === 'Enter' || key === ' ') return focus === 'page'
  if (key === 'ArrowRight') return focus !== 'arrows'
  return false
}

const ARROW_WIDGETS =
  'input, textarea, select, [contenteditable], [role="slider"], [role="radiogroup"], [role="radio"], ' +
  '[role="tablist"], [role="listbox"], [role="menu"], [role="menubar"]'
const CONTROLS = 'button, a[href], summary, [role="button"], [role="link"]'

/** Classifies a keydown's target for {@link isNextKey}. */
export function focusKind(target: EventTarget | null): FocusKind {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return 'page'
  if (target.closest(ARROW_WIDGETS)) return 'arrows'
  if (target.closest(CONTROLS)) return 'control'
  return 'page'
}

/** The keys a Next button answers to, for its `aria-keyshortcuts`. */
export const NEXT_KEYSHORTCUTS = 'Enter ArrowRight'
