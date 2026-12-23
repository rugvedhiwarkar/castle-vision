/** Hands `value` to the browser as a JSON file to save. */
export function downloadJson(fileName: string, value: unknown): void {
  downloadBlob(fileName, new Blob([JSON.stringify(value)], { type: 'application/json' }))
}

/** Hands `blob` to the browser as a file to save. */
export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName })
  link.click()
  // Give the browser a moment to start the download before the link is revoked.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** A file name safe on every system, from a profile's name and a date. */
export function backupFileName(profileName: string, date: Date, suffix = ''): string {
  const safeName = profileName.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'profile'
  return `castle-vision-${safeName}${suffix}-${date.toISOString().slice(0, 10)}.json`
}
