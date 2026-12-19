/** The review page of one game; ids contain colons, so they are encoded. */
export const gamePath = (id: string): string => `/games/${encodeURIComponent(id)}`
