import { createContext } from 'react'

/**
 * Where an {@link ActionBar} renders: an element the app shell pins to the bottom of the window,
 * outside the page content, whose frosted pane (a backdrop filter) would otherwise become the
 * containing block of anything fixed inside it. Null outside the shell: the bar then renders in place.
 */
export const ActionBarSlot = createContext<HTMLElement | null>(null)

/**
 * Whether that slot is the bar across the window's bottom edge, or the foot of the panel beside a
 * board (see BoardLayout), where the buttons take no height from the board.
 */
export const ActionBarPlace = createContext<'window' | 'panel'>('window')
