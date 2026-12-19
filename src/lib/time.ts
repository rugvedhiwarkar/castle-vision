/** Calendar arithmetic in local time, so "today" means what it means to the player. */

/** Local midnight of the day containing `at`. */
export const startOfDay = (at: number): number => {
  const date = new Date(at)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** Local midnight `n` days after the day containing `at` (DST-safe). */
export const addDays = (at: number, n: number): number => {
  const date = new Date(at)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n).getTime()
}
