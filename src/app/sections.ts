import {
  Bird,
  Bot,
  CalendarClock,
  ChartColumn,
  Compass,
  Cpu,
  Crown,
  Flag,
  GraduationCap,
  Grid3x3,
  House,
  LayoutGrid,
  Puzzle,
  Shuffle,
  Swords,
  TrendingUp,
  TriangleAlert,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { WOODPECKER_PATH } from '@/features/woodpecker/paths'

/** A page the menus link to. */
export interface PageLink {
  path: string
  label: string
  icon: LucideIcon
  /** One line under the label in the menus; keep it to about 25 characters. */
  description: string
  /** Active only on this exact path, not on paths beneath it. */
  end?: boolean
}

/** An area of the app: one page, or a main page with sub-pages (Puzzles). */
export interface Section extends PageLink {
  /** The name in the top bar when it has its own entry there, if shorter than `label`. */
  shortLabel?: string
  /** Pages within the section, listed under it in the menus. */
  children?: readonly PageLink[]
  /** Other address prefixes that also belong to the section, for pages kept at older addresses. */
  alsoActiveUnder?: readonly string[]
}

/** A top bar entry: a dropdown of sections, or a single section linked directly. */
export type NavEntry =
  { kind: 'menu'; label: string; sections: readonly Section[] } | { kind: 'link'; section: Section }

const isAtOrUnder = (pathname: string, path: string): boolean =>
  pathname === path || pathname.startsWith(path === '/' ? '/' : `${path}/`)

/** Whether `pathname` is one of the section's pages, as its menu entry counts them. */
export const sectionContains = (section: Section, pathname: string): boolean =>
  (section.end ? pathname === section.path : isAtOrUnder(pathname, section.path)) ||
  (section.alsoActiveUnder ?? []).some((prefix) => isAtOrUnder(pathname, prefix))

/** Whether `pathname` belongs to the entry: one of a menu's sections, or the linked section. */
export const entryContains = (entry: NavEntry, pathname: string): boolean =>
  entry.kind === 'menu'
    ? entry.sections.some((section) => sectionContains(section, pathname))
    : sectionContains(entry.section, pathname)

export const PUZZLE_PAGES: readonly PageLink[] = [
  { path: '/puzzles', label: 'Puzzles', icon: Shuffle, description: 'Random, at your level', end: true },
  { path: '/puzzles/themes', label: 'Puzzle themes', icon: LayoutGrid, description: 'Drill chosen motifs' },
  { path: '/puzzles/storm', label: 'Puzzle Storm', icon: Zap, description: 'Race the clock' },
  {
    path: '/puzzles/dashboard',
    label: 'Puzzle dashboard',
    icon: ChartColumn,
    description: 'Your rating and weak spots',
  },
  {
    path: '/puzzles/mistakes',
    label: 'Blunder puzzles',
    icon: TriangleAlert,
    description: 'Retry your misses',
  },
  { path: WOODPECKER_PATH, label: 'Woodpecker', icon: Bird, description: 'One set, faster each time' },
]

/** Home has no entry of its own in the top bar: the logo leads there. */
export const HOME: Section = {
  path: '/',
  label: 'Home',
  icon: House,
  description: 'Today at a glance',
  end: true,
}

export const NAV: readonly NavEntry[] = [
  {
    kind: 'link',
    section: {
      path: '/plan',
      label: 'Training plan',
      shortLabel: 'Plan',
      icon: CalendarClock,
      description: 'What to train next',
    },
  },
  {
    kind: 'menu',
    label: 'Train',
    sections: [
      { path: '/coordinates', label: 'Coordinates', icon: Grid3x3, description: 'Name and find squares' },
      {
        path: '/puzzles',
        label: 'Puzzles',
        icon: Puzzle,
        description: 'Tactics at your level',
        children: PUZZLE_PAGES,
      },
      { path: '/courses', label: 'Courses', icon: GraduationCap, description: 'Lessons for every level' },
      {
        path: '/opening-practice',
        label: 'Opening practice',
        icon: Flag,
        description: 'Rules of the first moves',
      },
      { path: '/endgames', label: 'Endgames', icon: Crown, description: 'Win the basic endings' },
    ],
  },
  {
    kind: 'link',
    section: { path: '/play', label: 'Play', icon: Bot, description: 'Maia or the coach' },
  },
  {
    kind: 'menu',
    label: 'Analyse',
    sections: [
      { path: '/games', label: 'Your games', icon: Swords, description: 'Import and review games' },
      { path: '/analysis', label: 'Analysis board', icon: Cpu, description: 'Any position, with Stockfish' },
      {
        path: '/openings/explorer',
        label: 'Opening explorer',
        icon: Compass,
        description: 'Popular moves and results',
      },
      { path: '/stats', label: 'Your stats', icon: TrendingUp, description: 'Progress over time' },
    ],
  },
]
