/**
 * Where focus moves among a menu's `count` links when `key` is pressed on the link at
 * `index` (-1 when none has focus): arrows step and wrap round, Home and End jump to the
 * ends. Null for keys the menu leaves alone.
 */
export function menuFocusTarget(key: string, index: number, count: number): number | null {
  if (count === 0) return null
  switch (key) {
    case 'ArrowDown':
      return (index + 1) % count
    case 'ArrowUp':
      return (index - 1 + count) % count
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}
