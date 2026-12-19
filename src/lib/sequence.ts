/**
 * Runs `task` for each item in turn, never two at once: for work that must not run in
 * parallel, such as copying large files or respecting a service's rate limits.
 */
export async function inSequence<T>(items: Iterable<T>, task: (item: T) => Promise<void>): Promise<void> {
  await [...items].reduce<Promise<void>>(
    (previous, item) => previous.then(() => task(item)),
    Promise.resolve(),
  )
}
