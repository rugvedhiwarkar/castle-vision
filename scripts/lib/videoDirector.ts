/**
 * Films the app for the tutorial videos: a Playwright page with a visible pointer that moves
 * like a hand, title cards drawn over the page, and a screencast of every frame the browser draws.
 *
 * Scenes are timed to their narration: `cue(phrase)` waits until Viktor is about to say a phrase,
 * estimated from where it sits in the scene's words, so an action lands on the words that name it.
 */
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CDPSession, Locator, Page } from 'playwright'
import type { Caption } from './captions.ts'
import type { Frame } from './videoFrames.ts'

/** Seconds of picture before the narration starts, and after it ends. */
export const LEAD_SECONDS = 0.6
export const TAIL_SECONDS = 0.9

/** The app's top bar, in page pixels: its menus open on hover. */
const TOP_BAR_HEIGHT = 64

/**
 * A video's shape: the page's size in CSS pixels and the scale it is drawn at. Wide videos fill
 * 1920×1080; tall ones, for Reels and Shorts, fill 1080×1920 with the app in its phone layout.
 */
export interface VideoFormat {
  width: number
  height: number
  scale: number
  /** Tall clips show a fingertip instead of a pointer, and captions, since most are watched muted. */
  tall: boolean
}
export const FORMATS = {
  wide: { width: 1280, height: 720, scale: 1.5, tall: false },
  tall: { width: 432, height: 768, scale: 2.5, tall: true },
} as const satisfies Record<string, VideoFormat>
export type FormatName = keyof typeof FORMATS

/** The wide format's page size and scale, which the guides and tours use. */
export const VIEWPORT = { width: FORMATS.wide.width, height: FORMATS.wide.height }
export const SCALE = FORMATS.wide.scale

export interface Point {
  x: number
  y: number
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** The pointer, the title card and the captions, put into every page the browser opens. */
export const overlayScript = (format: VideoFormat) => `(() => {
  const tall = ${format.tall}
  const install = () => {
    if (document.getElementById('cv-video-pointer')) return
    const style = document.createElement('style')
    style.textContent = \`
      #cv-video-pointer { position: fixed; left: 0; top: 0; width: 26px; height: 26px; margin: -3px 0 0 -4px;
        pointer-events: none; z-index: 2147483647; transition: opacity .2s; opacity: 0;
        filter: drop-shadow(0 2px 3px rgba(0,0,0,.55)); }
      #cv-video-pointer.shown { opacity: 1 }
      .cv-video-ripple { position: fixed; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
        border: 3px solid rgba(56,189,248,.9); pointer-events: none; z-index: 2147483646;
        animation: cv-video-ripple .45s ease-out forwards; }
      @keyframes cv-video-ripple { from { transform: scale(.4); opacity: 1 } to { transform: scale(1.5); opacity: 0 } }
      #cv-video-card { position: fixed; inset: 0; z-index: 2147483645; display: flex; flex-direction: column;
        align-items: center; justify-content: center; gap: 22px; text-align: center; opacity: 0;
        transition: opacity .7s ease; pointer-events: none; color: #ffefd6;
        font-family: var(--font-sans, system-ui, sans-serif);
        background: #232f28; }
      #cv-video-card.shown { opacity: 1 }
      #cv-video-card img { width: 92px; height: 92px }
      #cv-video-card .brand { font-size: 22px; letter-spacing: 0; color: #e5cfa8; text-transform: lowercase }
      #cv-video-card h1 { margin: 0; font-size: 50px; font-weight: 700; max-width: 1000px; line-height: 1.15 }
      #cv-video-card p { margin: 0; font-size: 26px; color: #e5cfa8 }
      .cv-video-tall #cv-video-pointer { width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%;
        background: rgba(255,255,255,.38); border: 2px solid rgba(255,255,255,.85); filter: drop-shadow(0 1px 4px rgba(0,0,0,.5)) }
      .cv-video-tall #cv-video-pointer svg { display: none }
      .cv-video-tall #cv-video-card { gap: 14px; padding: 0 28px }
      .cv-video-tall #cv-video-card img { width: 72px; height: 72px }
      .cv-video-tall #cv-video-card .brand { font-size: 16px }
      .cv-video-tall #cv-video-card h1 { font-size: 34px; max-width: 380px }
      .cv-video-tall #cv-video-card p { font-size: 18px; max-width: 360px }
      #cv-video-caption { position: fixed; left: 50%; transform: translateX(-50%); z-index: 2147483647;
        max-width: 72%; padding: 6px 14px; border-radius: 12px; pointer-events: none; text-align: center;
        font: 700 25px/1.2 var(--font-sans, system-ui, sans-serif); color: #fff; letter-spacing: .005em;
        background: rgba(8,12,28,.78); box-shadow: 0 4px 18px rgba(0,0,0,.45); opacity: 0; transition: opacity .12s }
      #cv-video-caption.shown { opacity: 1 }
      #cv-video-caption.low { bottom: 25% }
      #cv-video-caption.high { top: 9% }
    \`
    document.documentElement.append(style)
    if (tall) document.documentElement.classList.add('cv-video-tall')
    const pointer = document.createElement('div')
    pointer.id = 'cv-video-pointer'
    pointer.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2 L4 19 L8.6 14.8 L11.6 21.4 L14.4 20.1 L11.5 13.6 L17.6 13.6 Z" fill="#fff" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/></svg>'
    document.documentElement.append(pointer)
    const at = JSON.parse(sessionStorage.getItem('cv-video-pointer') || 'null')
    if (at) { pointer.style.transform = 'translate(' + at.x + 'px,' + at.y + 'px)'; pointer.classList.add('shown') }
  }
  addEventListener('mousemove', (event) => {
    install()
    const pointer = document.getElementById('cv-video-pointer')
    pointer.style.transform = 'translate(' + event.clientX + 'px,' + event.clientY + 'px)'
    pointer.classList.add('shown')
    sessionStorage.setItem('cv-video-pointer', JSON.stringify({ x: event.clientX, y: event.clientY }))
  }, true)
  addEventListener('mousedown', (event) => {
    const ripple = document.createElement('div')
    ripple.className = 'cv-video-ripple'
    ripple.style.left = event.clientX + 'px'
    ripple.style.top = event.clientY + 'px'
    document.documentElement.append(ripple)
    setTimeout(() => ripple.remove(), 500)
  }, true)
  window.cvVideoCard = (title, subtitle) => {
    install()
    document.getElementById('cv-video-card')?.remove()
    const card = document.createElement('div')
    card.id = 'cv-video-card'
    const logo = document.createElement('img')
    logo.src = '/favicon.svg'
    const brand = document.createElement('div')
    brand.className = 'brand'
    brand.textContent = 'castle vision'
    const heading = document.createElement('h1')
    heading.textContent = title
    card.append(logo, brand, heading)
    if (subtitle) {
      const line = document.createElement('p')
      line.textContent = subtitle
      card.append(line)
    }
    document.documentElement.append(card)
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('shown')))
  }
  window.cvVideoCaption = (text, place) => {
    install()
    let caption = document.getElementById('cv-video-caption')
    if (!caption) {
      caption = document.createElement('div')
      caption.id = 'cv-video-caption'
      document.documentElement.append(caption)
    }
    caption.className = place
    // A title card says it already, in larger type.
    const carded = document.getElementById('cv-video-card')?.classList.contains('shown')
    if (text && !carded) { caption.textContent = text; caption.classList.add('shown') }
  }
  window.cvVideoUncard = () => document.getElementById('cv-video-card')?.classList.remove('shown')
  window.cvVideoUncardDone = () => document.getElementById('cv-video-card')?.remove()
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', install)
  else install()
})()`

/** The overlay for the wide videos. */
export const OVERLAY_SCRIPT = overlayScript(FORMATS.wide)

/** Collects the browser's frames as JPEG files while it films. */
class Screencast {
  readonly frames: Frame[] = []
  private readonly writes: Promise<void>[] = []
  private readonly session: CDPSession
  private readonly dir: string
  private count = 0

  private readonly format: VideoFormat

  constructor(session: CDPSession, dir: string, format: VideoFormat) {
    this.session = session
    this.dir = dir
    this.format = format
    session.on('Page.screencastFrame', (event) => {
      void session.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => undefined)
      this.count += 1
      const file = join(this.dir, `${String(this.count).padStart(6, '0')}.jpg`)
      const time = event.metadata.timestamp ?? Date.now() / 1000
      this.writes.push(writeFile(file, Buffer.from(event.data, 'base64')))
      this.frames.push({ file, time })
    })
  }

  async start() {
    await this.session.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 92,
      maxWidth: this.format.width * this.format.scale,
      maxHeight: this.format.height * this.format.scale,
      everyNthFrame: 1,
    })
  }

  async stop() {
    await this.session.send('Page.stopScreencast').catch(() => undefined)
    await Promise.all(this.writes)
  }
}

export interface Take {
  frames: Frame[]
  /** When filming started and how long it ran, on the frames' clock. */
  start: number
  length: number
}

/** Where a scene's captions sit: under the middle (the default), or high, above the board. */
export type CaptionPlace = 'low' | 'high'

export class Director {
  private pointer: Point
  private sceneStart = 0
  private narration = ''
  private narrationSeconds = 0
  private captionTimers: ReturnType<typeof setTimeout>[] = []

  readonly page: Page
  readonly format: VideoFormat
  /** Where this scene's captions sit; an act may move them as it goes. */
  captionPlace: CaptionPlace = 'low'

  constructor(page: Page, format: VideoFormat = FORMATS.wide) {
    this.page = page
    this.format = format
    this.pointer = { x: format.width * (format.tall ? 0.5 : 0.62), y: format.height * 0.55 }
  }

  /** Opens an address of the app and shows the pointer where it last was. */
  async goto(path: string) {
    await this.page.goto(`http://localhost:4173${path}`, { timeout: 120_000 })
    // Off camera, so give the page time to settle; downloads in the background may never let it go quiet.
    await this.page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
    await this.page.mouse.move(this.pointer.x, this.pointer.y)
  }

  async wait(ms: number) {
    await sleep(ms)
  }

  /** Seconds since this scene's filming began. */
  elapsed(): number {
    return (performance.now() - this.sceneStart) / 1000
  }

  /** Waits until Viktor is about to say `phrase` in this scene's narration. */
  async cue(phrase: string, early = 0.3) {
    const index = this.narration.indexOf(phrase)
    if (index < 0) throw new Error(`"${phrase}" is not in this scene's narration`)
    const at = LEAD_SECONDS + (index / this.narration.length) * this.narrationSeconds - early
    const ms = (at - this.elapsed()) * 1000
    if (ms > 0) await sleep(ms)
  }

  /** Seconds left before the narration and its tail end: for actions that should stop with it. */
  remaining(): number {
    return LEAD_SECONDS + this.narrationSeconds + TAIL_SECONDS - this.elapsed()
  }

  /** Waits until the narration has ended, plus the tail. */
  async untilEnd() {
    const ms = (LEAD_SECONDS + this.narrationSeconds + TAIL_SECONDS - this.elapsed()) * 1000
    if (ms > 0) await sleep(ms)
  }

  /** The middle of an element, or a point. */
  async pointOf(target: Locator | Point): Promise<Point> {
    if ('x' in target) return target
    // Something animating nearby can keep an element from ever counting as stable; it is
    // pointed at where it is then.
    await target.scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => undefined)
    let box = await target.boundingBox()
    // Scrolled only just into view, it can sit under the pinned top bar or action bar, where a
    // click would land on them instead: bring it to the middle.
    if (box && (box.y < TOP_BAR_HEIGHT + 8 || box.y + box.height > this.format.height - 90)) {
      await target.evaluate((element) => element.scrollIntoView({ block: 'center' })).catch(() => undefined)
      await sleep(250)
      box = await target.boundingBox()
    }
    if (!box) throw new Error(`Cannot point at ${target.toString()}: it is not on screen`)
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }

  /**
   * Moves the pointer there smoothly, taking longer for longer distances. Into or out of the top
   * bar it goes straight up or down, since crossing a menu button on the way opens its menu.
   */
  async point(target: Locator | Point, ms?: number) {
    const to = await this.pointOf(target)
    const from = this.pointer
    const above = (point: Point) => point.y < TOP_BAR_HEIGHT
    if (above(from) !== above(to)) {
      const x = above(from) ? from.x : to.x
      if (Math.abs(to.x - x) > 1 || Math.abs(from.x - x) > 1) await this.glide({ x, y: TOP_BAR_HEIGHT + 30 })
    }
    await this.glide(to, ms)
  }

  private async glide(to: Point, ms?: number) {
    const from = this.pointer
    const distance = Math.hypot(to.x - from.x, to.y - from.y)
    const duration = ms ?? Math.min(900, 260 + distance * 0.75)
    const steps = Math.max(1, Math.round(duration / 16))
    for (let step = 1; step <= steps; step += 1) {
      const t = easeInOut(step / steps)
      // oxlint-disable-next-line no-await-in-loop -- each step is a frame of the movement
      await this.page.mouse.move(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)
      // oxlint-disable-next-line no-await-in-loop
      await sleep(12)
    }
    this.pointer = to
  }

  async click(target: Locator | Point, pause = 350) {
    await this.point(target)
    await sleep(120)
    await this.page.mouse.down()
    await sleep(70)
    await this.page.mouse.up()
    await sleep(pause)
  }

  /** Clicks a field, clears it and types into it at a typing pace. */
  async type(target: Locator, text: string, delay = 70) {
    await this.click(target, 150)
    await target.selectText()
    await this.page.keyboard.press('Backspace')
    await target.pressSequentially(text, { delay })
  }

  async press(key: string, pause = 300) {
    await this.page.keyboard.press(key)
    await sleep(pause)
  }

  /** Scrolls the page under the pointer by `dy` pixels over `ms`. */
  async scroll(dy: number, ms = 900) {
    const steps = Math.max(1, Math.round(ms / 16))
    let done = 0
    for (let step = 1; step <= steps; step += 1) {
      const target = Math.round(dy * easeInOut(step / steps))
      // oxlint-disable-next-line no-await-in-loop -- each step is a frame of the scroll
      await this.page.mouse.wheel(0, target - done)
      done = target
      // oxlint-disable-next-line no-await-in-loop
      await sleep(16)
    }
  }

  /** The middle of a square on the board (the first board on the page unless one is given). */
  async square(square: string, board?: Locator): Promise<Point> {
    const target = board ?? this.page.locator('cg-board').first()
    const box = await target.boundingBox()
    if (!box) throw new Error('No board on screen')
    const black =
      (await target.locator('xpath=ancestor::*[contains(@class, "orientation-black")]').count()) > 0
    const file = square.charCodeAt(0) - 97
    const rank = Number(square[1]) - 1
    const column = black ? 7 - file : file
    const row = black ? rank : 7 - rank
    return { x: box.x + ((column + 0.5) * box.width) / 8, y: box.y + ((row + 0.5) * box.height) / 8 }
  }

  /** Drags a piece from one square to another, as a hand would. */
  async move(from: string, to: string, board?: Locator, pause = 500) {
    await this.point(await this.square(from, board))
    await sleep(100)
    await this.page.mouse.down()
    await this.point(await this.square(to, board), 420)
    await this.page.mouse.up()
    await sleep(pause)
  }

  /** Draws a right-click arrow, holding `modifiers` (Shift, Alt, Control) for its colour. */
  async arrow(from: string, to: string, modifiers: readonly string[] = [], board?: Locator) {
    await this.point(await this.square(from, board))
    // oxlint-disable-next-line no-await-in-loop -- keys go down (and up) one at a time
    for (const key of modifiers) await this.page.keyboard.down(key)
    await this.page.mouse.down({ button: 'right' })
    await this.point(await this.square(to, board), 380)
    await this.page.mouse.up({ button: 'right' })
    // oxlint-disable-next-line no-await-in-loop -- keys go down (and up) one at a time
    for (const key of modifiers) await this.page.keyboard.up(key)
    await sleep(250)
  }

  /** Fades a title card in over the page. */
  async card(title: string, subtitle?: string, fadeMs = 700) {
    await this.page.evaluate(
      `window.cvVideoCard(${JSON.stringify(title)}, ${JSON.stringify(subtitle ?? '')})`,
    )
    await sleep(fadeMs)
  }

  /** Fades the title card out, showing the page beneath. */
  async uncard(fadeMs = 700) {
    await this.page.evaluate('window.cvVideoUncard()')
    await sleep(fadeMs)
    await this.page.evaluate('window.cvVideoUncardDone()')
  }

  /** Moves this scene's captions, from the next phrase on. */
  async moveCaptions(place: CaptionPlace) {
    this.captionPlace = place
    await this.page.evaluate(`window.cvVideoCaption('', ${JSON.stringify(place)})`).catch(() => undefined)
  }

  /**
   * Shows each caption over the page at its time in the narration. Driven from here rather than
   * timed in the page, so a caption survives the page navigating under it.
   */
  private startCaptions(captions: readonly Caption[]) {
    const show = (text: string) =>
      void this.page
        .evaluate(`window.cvVideoCaption(${JSON.stringify(text)}, ${JSON.stringify(this.captionPlace)})`)
        .catch(() => undefined)
    for (const caption of captions) {
      this.captionTimers.push(setTimeout(() => show(caption.text), (LEAD_SECONDS + caption.start) * 1000))
    }
    const last = captions.at(-1)
    if (last) {
      this.captionTimers.push(
        setTimeout(
          () =>
            void this.page
              .evaluate("document.getElementById('cv-video-caption')?.classList.remove('shown')")
              .catch(() => undefined),
          (LEAD_SECONDS + last.end + 0.25) * 1000,
        ),
      )
    }
  }

  private stopCaptions() {
    for (const timer of this.captionTimers) clearTimeout(timer)
    this.captionTimers = []
  }

  /** Films `act` into frames in `dir`, timed to a narration of `seconds`, with `captions` over it. */
  async film(
    dir: string,
    narration: string,
    seconds: number,
    act: (director: Director) => Promise<void>,
    captions: readonly Caption[] = [],
  ) {
    this.narration = narration
    this.narrationSeconds = seconds
    const session = await this.page.context().newCDPSession(this.page)
    const screencast = new Screencast(session, dir, this.format)
    await screencast.start()
    await sleep(150)
    const start = Date.now() / 1000
    this.sceneStart = performance.now()
    this.startCaptions(captions)
    try {
      await act(this)
      await this.untilEnd()
    } finally {
      this.stopCaptions()
    }
    await this.page
      .evaluate("document.getElementById('cv-video-caption')?.classList.remove('shown')")
      .catch(() => undefined)
    const length = this.elapsed()
    // A still page sends no frames; a last move of the pointer marks the end on the frames' clock.
    await this.page.mouse.move(this.pointer.x + 0.5, this.pointer.y)
    await sleep(120)
    await screencast.stop()
    await session.detach().catch(() => undefined)
    const frames = screencast.frames
    // The frames' clock is the browser's; line it up with ours from the first frame's offset.
    return { frames, start: Math.min(start, frames[0]?.time ?? start), length } satisfies Take
  }
}
