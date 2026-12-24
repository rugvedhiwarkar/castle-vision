/**
 * Builds the picture posts for Instagram (docs/video/shorts-plan.md, "Picture posts"): carousels of
 * 1080×1350 slides, each a headline over a screenshot taken from the app at http://localhost:4173
 * in its phone layout, in a fresh browser profile so no player's own data can appear.
 *
 *   npm run posts:slides                one folder of PNG slides per carousel, in media/posts/
 */
/* oxlint-disable no-await-in-loop -- one screenshot after another, from one page */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium, type Page } from 'playwright'
import { Director, FORMATS } from './lib/videoDirector.ts'
import { button, importOperaGame, skipWelcome } from './video/app.ts'

/** A slide: a headline, a line under it, and what fills the rest. */
interface Slide {
  title: string
  line?: string
  /** A screenshot of the app, taken by `shoot`; none for a slide of words only. */
  shot?: (d: Director) => Promise<Buffer>
}

const OUT = resolve('media/posts')
const WIDTH = 1080
const HEIGHT = 1350
const PHONE = FORMATS.tall

/** What the phone shows from `top` down, without the strip kept free for a scrollbar. */
async function view(d: Director, top = 56): Promise<Buffer> {
  await d.page.mouse.move(-50, -50)
  const width = Number(await d.page.evaluate('document.body.getBoundingClientRect().width'))
  return d.page.screenshot({ clip: { x: 0, y: top, width, height: Math.min(600, PHONE.height - top) } })
}

/** Opens a page and waits until `ready` shows and has settled. */
async function open(d: Director, path: string, ready = 'main') {
  await d.goto(path)
  await d.page.locator(ready).first().waitFor()
  await d.wait(1500)
}

/** The page as a phone shows it, from below the app's top bar or from just above an element. */
async function screen(d: Director, path: string, ready?: string, above?: string): Promise<Buffer> {
  await open(d, path, ready)
  const box = above ? await d.page.locator(above).first().boundingBox() : null
  return view(d, box ? box.y - 14 : undefined)
}

/** A page's board alone, whole: with the page around it, a phone's screen leaves room for half of it only. */
async function pageBoard(d: Director, path: string): Promise<Buffer> {
  await open(d, path, 'cg-board piece')
  await d.page.mouse.move(-50, -50)
  return d.page.locator('cg-container').first().screenshot()
}

/** The board alone, on the analysis board at `fen` (White to move, so White is at the bottom), with Stockfish switched off. */
async function board(d: Director, fen: string): Promise<Buffer> {
  await d.goto(`/analysis?fen=${encodeURIComponent(fen)}`)
  await d.page.locator('cg-board piece').first().waitFor()
  await d.page
    .getByLabel(/best move as an arrow/)
    .first()
    .uncheck()
  await d.page.getByRole('button', { name: 'Stockfish', exact: true }).first().click()
  // Its best-move arrow fades out after the engine stops.
  await d.wait(1800)
  await d.page.mouse.move(-50, -50)
  return d.page.locator('cg-container').first().screenshot()
}

const CAROUSELS: Record<string, Slide[]> = {
  welcome: [
    {
      title: 'Get better at chess. Free.',
      line: 'Puzzles, lessons, endgames and real games, in your browser, for every level.',
      shot: (d) => screen(d, '/puzzles', 'cg-board', 'main >> text=/find the best move/'),
    },
    {
      title: 'Puzzles at your level',
      line: 'From the Lichess puzzle database, rated as you solve them.',
      shot: (d) => screen(d, '/puzzles/storm'),
    },
    {
      title: 'Lessons with a coach',
      line: 'Viktor teaches move by move, from first moves to the Vienna Game.',
      shot: (d) => pageBoard(d, '/courses/endgame-fundamentals/learn/queen-mate'),
    },
    {
      title: 'Endgames against perfect defence',
      line: 'The tablebase defends every ending, so you learn to win it for real.',
      shot: (d) => pageBoard(d, '/endgames'),
    },
    {
      title: 'Play an opponent like a person',
      line: 'Maia learnt from human games, and plays like a player at your level.',
      shot: (d) => screen(d, '/play'),
    },
    {
      title: 'Review your games',
      line: 'Import from Chess.com or Lichess. Stockfish marks every move.',
      shot: async (d) => {
        await importOperaGame(d)
        const table = d.page.getByRole('table').first()
        await table.evaluate((element) => element.scrollIntoView({ block: 'center' }))
        await d.wait(800)
        return view(d, Math.max(56, ((await table.boundingBox())?.y ?? 0) - 14))
      },
    },
    { title: 'Free at castlevision.app', line: 'No account needed. Your progress stays in your browser.' },
  ],
  woodpecker: [
    {
      title: 'The Woodpecker Method',
      line: 'Two grandmasters’ way to make tactics automatic. Swipe →',
    },
    { title: '1. One fixed set', line: 'Pick a set of puzzles a little below your level, and keep it.' },
    { title: '2. Solve it all', line: 'Every puzzle, at your own pace. That’s cycle one.' },
    {
      title: '3. Again, faster',
      line: 'Solve the same set again in about half the time. Seven cycles in all.',
    },
    {
      title: 'Built into Castle Vision',
      line: 'Sets at your level, a daily schedule and a target for every cycle.',
      shot: async (d) => {
        await d.goto('/puzzles/woodpecker/new')
        await d.page.getByLabel('Name').first().fill('Warm-up set')
        await button(d, 'Create').click()
        await d.page.locator('.cg-wrap.manipulable').first().waitFor()
        return screen(d, '/puzzles/woodpecker')
      },
    },
    { title: 'Start a set at castlevision.app', line: 'Free, in your browser.' },
  ],
  'three-rules': [
    { title: 'Three opening rules', line: 'Stop memorising lines. Swipe →' },
    {
      title: '1. A pawn in the centre',
      line: 'e4 or d4 claims the middle and opens lines for your pieces.',
      shot: (d) => board(d, 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'),
    },
    {
      title: '2. Develop your pieces',
      line: 'Knights and bishops out, towards the centre, before the queen.',
      shot: (d) => board(d, 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'),
    },
    {
      title: '3. Castle early',
      line: 'Your king is safe, and your rook joins the game.',
      shot: (d) => board(d, 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 w kq - 6 5'),
    },
    { title: 'Practise them at castlevision.app', line: 'Exercises and games against Maia, free.' },
  ],
}

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')

/** One slide as a page: the app's colours and font, the headline, and the screenshot if any. */
function slidePage(slide: Slide, index: number, count: number, font: string, logo: string, shot?: Buffer) {
  const words = !shot
  // A board is square: shown whole, where a page is cropped from its top.
  const square = shot ? Math.abs(shot.readUInt32BE(16) - shot.readUInt32BE(20)) < 4 : false
  return `<!DOCTYPE html><html><head><style>
    @font-face { font-family: Figtree; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900 }
    * { box-sizing: border-box; margin: 0 }
    body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; font-family: Figtree, sans-serif; color: #f1f5f9;
      background: radial-gradient(ellipse at 50% 20%, #1e4078 0%, #0b1530 55%, #050a1c 100%);
      display: flex; flex-direction: column; padding: 70px 80px 60px }
    .brand { display: flex; align-items: center; gap: 18px; font-size: 30px; letter-spacing: .06em; color: #94a3b8 }
    .brand img { width: 64px; height: 64px }
    h1 { font-size: ${words ? 96 : 68}px; line-height: 1.08; font-weight: 700; margin-top: ${words ? 'auto' : '46px'} }
    p { font-size: ${words ? 44 : 36}px; line-height: 1.35; color: #cbd5e1; margin-top: 24px; max-width: 900px }
    .shot { flex: 1; min-height: 0; margin-top: 48px; border-radius: 28px; overflow: hidden; display: flex; justify-content: center;
      align-items: flex-start; background: #0b1226; box-shadow: 0 24px 60px rgba(0,0,0,.55); border: 2px solid rgba(148,163,184,.25) }
    .shot img { width: 100%; height: 100%; object-fit: ${square ? 'contain' : 'cover'}; object-position: top }
    .foot { display: flex; justify-content: space-between; margin-top: ${words ? 'auto' : '36px'}; font-size: 30px; color: #7dd3fc }
    .foot span:last-child { color: #64748b }
  </style></head><body>
    <div class="brand"><img src="data:image/svg+xml;base64,${logo}">castle vision</div>
    <h1>${escape(slide.title)}</h1>
    ${slide.line ? `<p>${escape(slide.line)}</p>` : ''}
    ${shot ? `<div class="shot"><img src="data:image/png;base64,${shot.toString('base64')}"></div>` : ''}
    <div class="foot"><span>castlevision.app</span><span>${index + 1} / ${count}</span></div>
  </body></html>`
}

async function render(page: Page, html: string, file: string) {
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate('document.fonts.ready')
  await page.screenshot({ path: file })
}

const font = (
  await readFile('node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2')
).toString('base64')
const logo = (await readFile('public/favicon.svg')).toString('base64')
const browser = await chromium.launch({ channel: 'msedge' })
try {
  const app = await browser.newContext({
    viewport: { width: PHONE.width, height: PHONE.height },
    deviceScaleFactor: 2.5,
    colorScheme: 'dark',
    bypassCSP: true,
  })
  // No overlay: a still has no pointer to show.
  const director = new Director(await app.newPage(), PHONE)
  await skipWelcome(director)
  const slides = await (await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT } })).newPage()
  for (const [name, carousel] of Object.entries(CAROUSELS)) {
    const dir = join(OUT, name)
    await mkdir(dir, { recursive: true })
    for (const [index, slide] of carousel.entries()) {
      const shot = slide.shot ? await slide.shot(director) : undefined
      const file = join(dir, `${String(index + 1).padStart(2, '0')}.png`)
      await render(slides, slidePage(slide, index, carousel.length, font, logo, shot), file)
    }
    await writeFile(
      join(dir, 'slides.json'),
      `${JSON.stringify(
        carousel.map(({ title, line }) => ({ title, line })),
        null,
        1,
      )}\n`,
    )
    console.log(`${name}: ${carousel.length} slides in ${dir}`)
  }
} finally {
  await browser.close()
}
