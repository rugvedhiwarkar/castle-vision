/**
 * Resolves in a new task, after the browser has had a chance to paint and handle input. Long
 * searches await it between steps so the page stays responsive. A message channel is used
 * rather than a timer, which browsers clamp and throttle in hidden tabs.
 */
export function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    channel.port1.addEventListener(
      'message',
      () => {
        channel.port1.close()
        resolve()
      },
      { once: true },
    )
    // A port listened to with addEventListener delivers nothing until it is started.
    channel.port1.start()
    channel.port2.postMessage(null)
  })
}
