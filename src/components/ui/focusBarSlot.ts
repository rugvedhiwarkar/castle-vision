import { createContext } from 'react'
import { useMediaQuery } from '@/hooks/useMediaQuery'

/** Where a {@link FocusBar} renders: the app shell's place for it. Null outside the shell. */
export const FocusBarSlot = createContext<HTMLElement | null>(null)

/** Where the shell swaps the top bar's menus for the tab bar; keep in step with AppLayout.module.css. */
export const COMPACT_SHELL = '(max-width: 900px)'

export const useCompactShell = () => useMediaQuery(COMPACT_SHELL)
