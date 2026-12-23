import { useMediaQuery } from '@/hooks/useMediaQuery'

/** Where BoardLayout has room for a panel on each side; keep in step with BoardLayout.module.css. */
export const BESIDE_BOARD = '(min-width: 961px)'

export const useBesideBoard = () => useMediaQuery(BESIDE_BOARD)
