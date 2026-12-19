/** Reads one `NAME=value` line of a dotenv file; surrounding quotes are dropped, blanks count as unset. */
export function envValue(text: string, name: string): string | undefined {
  const line = text.split(/\r?\n/).find((entry) => entry.startsWith(`${name}=`))
  const value = line
    ?.slice(name.length + 1)
    .trim()
    .replace(/^"(.*)"$/, '$1')
  return value || undefined
}
