/**
 * Builds the picture posts of docs/video/content-plan.md, each in its own dated folder with its
 * pictures in swipe order and its caption, ready to upload:
 *
 *   npm run social:posts        every post, in media/ready-to-post-2027/
 *
 * The clips and the lesson (`npm run video:boards`) are copied in beside their covers and texts, so
 * run that first. Positions are reached by playing the moves with chess.js, so a slide can never show an illegal
 * one. Light and dark follow the posting order, which keeps the Instagram grid a chessboard.
 */
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { exists } from './lib/voiceApp.ts'
import {
  at,
  boardPost,
  centred,
  GROUND,
  heading,
  INK,
  MARK,
  reelCover,
  savePictures,
  stepPost,
  thumbnail,
  wordsPost,
  type Picture,
  type Tone,
} from './lib/socialArt.ts'

const OUT = resolve('media/ready-to-post-2027')

/** Morphy's Opera Game (Paris, 1858) before 16.Qb8+. */
const OPERA = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16'
/** Richard Réti's study (1921). */
const RETI = '7K/8/k1P5/7p/8/8/8/8 w - - 0 1'
const QUEEN_ENDING = '7k/Q7/8/6K1/8/8/8/8 w - - 0 1'

/** The position after `moves` (SAN, separated by spaces), with the last move's squares. */
function after(fen: string, moves: string) {
  const game = new Chess(fen)
  const last = moves
    .split(' ')
    .map((move) => game.move(move))
    .at(-1)
  return { fen: game.fen(), squares: last ? [last.from, last.to] : [], game }
}

function check(condition: boolean, claim: string) {
  if (!condition) throw new Error(`Not true on the board: ${claim}`)
}

interface Post {
  folder: string
  caption: string
  pictures: (tone: Tone) => Picture[]
  tone: Tone
}

const step = (file: string, title: string, text: string, tone: Tone, fen: string, moves: string) => {
  const { fen: reached, squares } = after(fen, moves)
  return stepPost(file, title, text, reached, tone, { squares })
}

/** The days given to each round when a 28-day first round is halved every time. */
const ROUNDS = [28, 14, 7, 4, 2, 1]

const roundsPost = (file: string, tone: Tone): Picture => ({
  file,
  width: 1080,
  height: 1350,
  background: GROUND[tone],
  body:
    centred(
      'left:90px;right:90px;top:40px;height:300px',
      heading('Each round takes half the time', 88, tone),
    ) +
    at(
      'left:110px;right:110px;top:420px;display:grid;gap:36px',
      ROUNDS.map(
        (days, index) =>
          `<div style="display:flex;align-items:center;gap:32px;font-size:42px;font-weight:600;color:${INK[tone]}"><span style="width:190px">Round ${index + 1}</span><span style="height:84px;border-radius:20px;background:${MARK};width:${(days / 28) * 420}px"></span><span>${days} ${days === 1 ? 'day' : 'days'}</span></div>`,
      ).join(''),
    ),
})

const stalemate = after(QUEEN_ENDING, 'Qf7')
check(stalemate.game.isStalemate(), 'Qf7 is stalemate')
check(after(QUEEN_ENDING, 'Kg6 Kg8 Qg7').game.isCheckmate(), 'Qg7 is mate')
check(after(OPERA, 'Qb8+ Nxb8 Rd8#').game.isCheckmate(), 'Rd8 is mate')

const POSTS: Post[] = [
  {
    folder: '01-mon-4-jan-puzzle',
    tone: 'light',
    caption: `White mates in two. ♟️

Paul Morphy found it at the opera in Paris in 1858. Write your first move in the comments, then swipe for the answer.

Free chess training for every level: castlevision.app (link in bio)

#chess #chesspuzzle #learnchess #chesstactics`,
    pictures: (tone) => [
      boardPost('01.png', 'White mates in two', OPERA, tone),
      stepPost('02.png', 'A hint', 'Give something away to open the d-file.', OPERA, tone, {
        arrows: [{ from: 'd1', to: 'd8' }],
      }),
      step(
        '03.png',
        'Queen to b8, check',
        'The knight must take her. Black has no other move.',
        tone,
        OPERA,
        'Qb8+',
      ),
      step(
        '04.png',
        'Rook to d8. Checkmate',
        'The knight left d7, so the d-file is open.',
        tone,
        OPERA,
        'Qb8+ Nxb8 Rd8#',
      ),
    ],
  },
  {
    folder: '03-sat-9-jan-stalemate',
    tone: 'light',
    caption: `White is a whole queen up, and the game is a draw. What went wrong?

Before every quiet queen move, ask one question: can the king still move? Save this for your next queen ending.

Practise it free at castlevision.app (link in bio)

#chess #endgame #learnchess #chesstips`,
    pictures: (tone) => [
      boardPost('01.png', 'What went wrong here?', stalemate.fen, tone),
      stepPost(
        '02.png',
        'It is stalemate',
        'Black to move is not in check and has no legal move. That is a draw.',
        stalemate.fen,
        tone,
        { squares: ['g8', 'g7', 'h7'] },
      ),
      stepPost(
        '03.png',
        'One move earlier',
        'The king still had g8. The queen went to f7 and took it away.',
        QUEEN_ENDING,
        tone,
        { squares: ['g8'], arrows: [{ from: 'a7', to: 'f7' }] },
      ),
      step(
        '04.png',
        'Bring your king instead',
        'King to g6 leaves g8 free, so Black can move.',
        tone,
        QUEEN_ENDING,
        'Kg6',
      ),
      step(
        '05.png',
        'Now it is checkmate',
        'The king goes to g8, and your queen lands on g7, guarded by your king.',
        tone,
        QUEEN_ENDING,
        'Kg6 Kg8 Qg7',
      ),
      wordsPost('06.png', 'Ask every time: can the king still move?', 'Q', tone),
    ],
  },
  {
    folder: '04-mon-11-jan-puzzle',
    tone: 'dark',
    caption: `White to move. Lost, or a draw?

The black pawn is far ahead and the white king is in the corner. Richard Réti published this in 1921, and it still surprises people. Swipe when you have decided.

Free chess training for every level: castlevision.app (link in bio)

#chess #endgame #chesspuzzle #learnchess`,
    pictures: (tone) => [
      boardPost('01.png', 'White to move. Lost, or a draw?', RETI, tone),
      step(
        '02.png',
        'A draw, with king to g7',
        'It is the only move that saves the game.',
        tone,
        RETI,
        'Kg7',
      ),
      stepPost(
        '03.png',
        'One path, two targets',
        'The diagonal leads to the black pawn and to White’s own.',
        RETI,
        tone,
        {
          squares: ['h5', 'c6'],
          arrows: [
            { from: 'h8', to: 'g7' },
            { from: 'g7', to: 'f6' },
            { from: 'f6', to: 'e5' },
          ],
        },
      ),
      step(
        '04.png',
        'If Black takes the pawn',
        'The white king is in time to catch the h-pawn. A draw.',
        tone,
        RETI,
        'Kg7 h4 Kf6 Kb6 Ke5 Kxc6 Kf4 h3 Kg3 h2 Kxh2',
      ),
      step(
        '05.png',
        'If Black runs',
        'The king helps its own pawn, and both sides get a queen. A draw.',
        tone,
        RETI,
        'Kg7 h4 Kf6 Kb6 Ke5 h3 Kd6 h2 c7 h1=Q c8=Q',
      ),
    ],
  },
  {
    folder: '06-sat-16-jan-woodpecker',
    tone: 'dark',
    caption: `Solve the same puzzles again and again. It sounds strange, but it trains one thing very well: seeing patterns at once.

It is called the Woodpecker Method, from the book by Axel Smith and Hans Tikkanen. How many rounds would you last?

Build a set at your level, free, at castlevision.app (link in bio)

#chess #chesstactics #learnchess #chesstraining`,
    pictures: (tone) => [
      wordsPost('01.png', 'Same puzzles. Half the time.', 'N', tone),
      stepPost('02.png', '1. Pick one set', 'Choose puzzles you can solve with some thought.', OPERA, tone),
      step(
        '03.png',
        '2. Solve every one',
        'Take your time, and find the whole line before you move.',
        tone,
        OPERA,
        'Qb8+ Nxb8 Rd8#',
      ),
      roundsPost('04.png', tone),
      wordsPost('05.png', 'Stop when you know them at sight', 'Q', tone),
    ],
  },
]

/** Covers for the clips, and thumbnails for the two long videos. */
const COVERS: Picture[] = [
  reelCover('02-wed-6-jan-clip/cover.png', 'Stop memorising openings', 'N', 'dark'),
  reelCover('05-wed-13-jan-clip/cover.png', 'Too slow? Or is it?', 'K', 'light'),
  thumbnail(
    'youtube-sat-9-jan-lesson/thumbnail.png',
    'Three opening rules',
    'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R',
    'dark',
  ),
  thumbnail(
    'youtube-sat-16-jan-guide/thumbnail.png',
    'Where do I start?',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR',
    'light',
  ),
]

interface Video {
  folder: string
  /** Its name in media/boards. */
  film: string
  texts: Record<string, string>
}

const VIDEOS: Video[] = [
  {
    folder: '02-wed-6-jan-clip',
    film: 'three-rules',
    texts: {
      'caption.txt': `Three rules that work in almost every opening.

A pawn in the centre. Knights and bishops out. Castle early. Which one do you forget most often?

Practise them free at castlevision.app (link in bio). Viktor's voice is made by AI.

#chess #chessopenings #learnchess #chesstips`,
      'youtube-short.txt': `TITLE
Stop Memorising Openings: Learn Three Rules #shorts

DESCRIPTION
A pawn in the centre, knights and bishops out, castle early. Three rules that work in almost every chess opening.

Practise them free: https://castlevision.app
Viktor is a character: his voice is made by AI.`,
    },
  },
  {
    folder: '05-wed-13-jan-clip',
    film: 'draw-or-win',
    texts: {
      'caption.txt': `This king is too slow. Or is it?

Richard Réti's study from 1921: one king, two pawns to chase, and a path that does both. Did you see it before Viktor showed it?

Free endgame lessons at castlevision.app (link in bio). Viktor's voice is made by AI.

#chess #endgame #chesspuzzle #learnchess`,
      'youtube-short.txt': `TITLE
This King Is Too Slow. Or Is It? #shorts

DESCRIPTION
Richard Réti's famous chess study from 1921. White looks lost, and draws by chasing two pawns at once.

Free endgame lessons: https://castlevision.app
Viktor is a character: his voice is made by AI.`,
    },
  },
  {
    folder: 'youtube-sat-9-jan-lesson',
    film: 'three-rules-lesson',
    texts: {
      'youtube.txt': `TITLE
Three Rules for Every Chess Opening

DESCRIPTION
You don't need to memorise openings to start a game well. Viktor explains three rules, move by move, and stops to let you find the next move yourself.

0:00 Three rules
0:16 A pawn in the centre
3:28 Knights and bishops out
5:13 Castle

Practise the rules free: https://castlevision.app
Viktor is a character: his picture and voice are made by AI.`,
    },
  },
]

const pictures = POSTS.flatMap(({ folder, tone, pictures: draw }) =>
  draw(tone).map((picture) => Object.assign(picture, { file: `${folder}/${picture.file}` })),
)
await Promise.all([savePictures(pictures, OUT), savePictures(COVERS, OUT)])
await Promise.all(
  POSTS.map(async ({ folder, caption }) => {
    await mkdir(join(OUT, folder), { recursive: true })
    await writeFile(join(OUT, folder, 'caption.txt'), `${caption}\n`)
  }),
)
const missing: string[] = []
await Promise.all(
  VIDEOS.map(async ({ folder, film, texts }) => {
    await mkdir(join(OUT, folder), { recursive: true })
    await Promise.all(
      Object.entries(texts).map(([file, text]) => writeFile(join(OUT, folder, file), `${text}\n`)),
    )
    const source = resolve('media/boards', film)
    if (!(await exists(`${source}.mp4`))) return missing.push(film)
    await copyFile(`${source}.mp4`, join(OUT, folder, 'video.mp4'))
    await copyFile(`${source}.srt`, join(OUT, folder, 'captions.srt'))
  }),
)
if (missing.length > 0) console.log(`Not filmed yet: npm run video:boards -- ${missing.join(' ')}`)
console.log(`${POSTS.length} posts, ${pictures.length + COVERS.length} pictures in ${OUT}`)
