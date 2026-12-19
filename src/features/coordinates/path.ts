import { FILES, RANKS, SQUARES, type File, type Rank, type Square } from '@/lib/chess/square'

/** What a question accepts: exactly the square, or any square on its file or rank. */
export type AskFor = 'square' | 'file' | 'rank'

export const PATH_STEP_IDS = ['files', 'ranks', 'a1-d4', 'e1-h4', 'a5-d8', 'e5-h8', 'board'] as const
export type PathStepId = (typeof PATH_STEP_IDS)[number]

export interface PathStep {
  id: PathStepId
  title: string
  detail: string
  ask: AskFor
  squares: readonly Square[]
  /** The first steps keep the board's labels on: they are there to teach what the labels mean. */
  showCoordinates: boolean
}

export const PATH_QUESTIONS = 15
/** About 85%: firm enough to mean the step is known, with room for a slip or two. */
export const PATH_PASS_MARK = 13

const quarter = (files: readonly File[], ranks: readonly Rank[]): Square[] =>
  files.flatMap((file) => ranks.map((rank) => `${file}${rank}` as const))

const quarterStep = (id: PathStepId, files: readonly File[], ranks: readonly Rank[]): PathStep => ({
  id,
  title: `Quarter ${id.replace('-', '–')}`,
  detail: 'Sixteen squares, without the labels',
  ask: 'square',
  squares: quarter(files, ranks),
  showCoordinates: false,
})

const LEFT = FILES.slice(0, 4)
const RIGHT = FILES.slice(4)
const LOWER = RANKS.slice(0, 4)
const UPPER = RANKS.slice(4)

export const PATH_STEPS: readonly PathStep[] = [
  {
    id: 'files',
    title: 'Files',
    detail: 'The columns, a to h',
    ask: 'file',
    squares: SQUARES,
    showCoordinates: true,
  },
  {
    id: 'ranks',
    title: 'Ranks',
    detail: 'The rows, 1 to 8',
    ask: 'rank',
    squares: SQUARES,
    showCoordinates: true,
  },
  quarterStep('a1-d4', LEFT, LOWER),
  quarterStep('e1-h4', RIGHT, LOWER),
  quarterStep('a5-d8', LEFT, UPPER),
  quarterStep('e5-h8', RIGHT, UPPER),
  {
    id: 'board',
    title: 'Whole board',
    detail: 'All 64 squares',
    ask: 'square',
    squares: SQUARES,
    showCoordinates: false,
  },
]

export const stepById = (id: PathStepId): PathStep => PATH_STEPS.find((step) => step.id === id) as PathStep

/** How a question is written: `e-file`, `rank 4` or the square itself. */
export function askLabel(ask: AskFor, target: Square): string {
  if (ask === 'file') return `${target.charAt(0)}-file`
  if (ask === 'rank') return `rank ${target.charAt(1)}`
  return target
}

/** Every square that answers a question. */
export function acceptedSquares(ask: AskFor, target: Square): Square[] {
  if (ask === 'file') return SQUARES.filter((square) => square.charAt(0) === target.charAt(0))
  if (ask === 'rank') return SQUARES.filter((square) => square.charAt(1) === target.charAt(1))
  return [target]
}

/** A step opens once every step before it is passed. */
export function isStepOpen(id: PathStepId, passed: readonly PathStepId[]): boolean {
  const index = PATH_STEP_IDS.indexOf(id)
  return PATH_STEP_IDS.slice(0, index).every((earlier) => passed.includes(earlier))
}

export const hasPassedStep = (correct: number): boolean => correct >= PATH_PASS_MARK

/** What to play after a step: the next one after a pass, the same one again after a fail. */
export function stepAfter(id: PathStepId, correct: number): PathStepId | null {
  if (!hasPassedStep(correct)) return id
  return PATH_STEP_IDS[PATH_STEP_IDS.indexOf(id) + 1] ?? null
}
