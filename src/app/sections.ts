import {
  Bird,
  Bot,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  Compass,
  Cpu,
  Crown,
  Dumbbell,
  Flag,
  GraduationCap,
  Grid3x3,
  House,
  LayoutGrid,
  Puzzle,
  Search,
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
  { path: '/puzzles', label: 'Puzzles', icon: Shuffle, end: true },
  { path: '/daily', label: 'Daily Puzzle', icon: CalendarDays },
  { path: '/puzzles/themes', label: 'Puzzle Themes', icon: LayoutGrid },
  { path: '/puzzles/storm', label: 'Puzzle Storm', icon: Zap },
  {
    path: '/puzzles/dashboard',
    label: 'Puzzle Dashboard',
    icon: ChartColumn,
  },
  {
    path: '/puzzles/mistakes',
    label: 'Blunder Puzzles',
    icon: TriangleAlert,
  },
  { path: WOODPECKER_PATH, label: 'Woodpecker', icon: Bird },
]

/** Home has no entry of its own in the top bar: the logo leads there. */
export const HOME: Section = {
  path: '/',
  label: 'Home',
  icon: House,
  end: true,
}

export const NAV: readonly NavEntry[] = [
  {
    kind: 'link',
    section: {
      path: '/plan',
      label: 'Training Plan',
      shortLabel: 'Plan',
      icon: CalendarClock,
    },
  },
  {
    kind: 'menu',
    label: 'Train',
    sections: [
      { path: '/coordinates', label: 'Coordinates', icon: Grid3x3 },
      {
        path: '/puzzles',
        label: 'Puzzles',
        icon: Puzzle,
        children: PUZZLE_PAGES,
        alsoActiveUnder: ['/daily'],
      },
      { path: '/courses', label: 'Courses', icon: GraduationCap },
      {
        path: '/opening-practice',
        label: 'Opening Practice',
        icon: Flag,
      },
      { path: '/endgames', label: 'Endgames', icon: Crown },
    ],
  },
  {
    kind: 'link',
    section: { path: '/play', label: 'Play', icon: Bot },
  },
  {
    kind: 'menu',
    label: 'Analyse',
    sections: [
      { path: '/games', label: 'Your Games', icon: Swords },
      { path: '/analysis', label: 'Analysis Board', icon: Cpu },
      {
        path: '/openings/explorer',
        label: 'Opening Explorer',
        icon: Compass,
      },
      { path: '/stats', label: 'Your Stats', icon: TrendingUp },
    ],
  },
]

const PLAN: PageLink = { path: '/plan', label: 'Training Plan', icon: CalendarClock }
const DAILY_PATH = '/daily'

/** The sections of a top bar menu, whose pages the tabs' own pages list too. */
const menuSections = (label: string): readonly Section[] =>
  NAV.flatMap((entry) => (entry.kind === 'menu' && entry.label === label ? entry.sections : []))

/** One of the tabs along the bottom of narrow screens. */
export interface Tab extends PageLink {
  /** Address prefixes that belong to the tab besides its own. */
  areas: readonly string[]
}

/** A tab whose page lists an area's pages in groups. */
export interface Hub extends Tab {
  groups: readonly { title: string; pages: readonly PageLink[] }[]
}

const COURSES_PATH = '/courses'
const practice = menuSections('Train').filter(({ path, children }) => path !== COURSES_PATH && !children)
const analyse = menuSections('Analyse')

export const TRAIN_HUB: Hub = {
  path: '/train',
  label: 'Train',
  icon: Dumbbell,
  areas: [PLAN, ...practice].map(({ path }) => path).concat('/puzzles', DAILY_PATH),
  groups: [
    { title: 'Today', pages: [PLAN, ...PUZZLE_PAGES.filter(({ path }) => path === DAILY_PATH)] },
    { title: 'Puzzles', pages: PUZZLE_PAGES.filter(({ path }) => path !== DAILY_PATH) },
    { title: 'Practice', pages: practice },
  ],
}

export const ANALYSE_HUB: Hub = {
  path: '/analyse',
  label: 'Analyse',
  icon: Search,
  areas: analyse.map(({ path }) => path),
  groups: [
    { title: 'You', pages: analyse.filter(({ path }) => path === '/games' || path === '/stats') },
    { title: 'Boards', pages: analyse.filter(({ path }) => path !== '/games' && path !== '/stats') },
  ],
}

/** Home, then what players come for most; the profile and preferences are behind the picture in the top bar. */
export const TABS: readonly Tab[] = [
  { ...HOME, areas: [] },
  { path: COURSES_PATH, label: 'Courses', icon: GraduationCap, areas: ['/openings/review'] },
  TRAIN_HUB,
  { path: '/play', label: 'Play', icon: Bot, areas: [] },
  ANALYSE_HUB,
]

/** Whether `pathname` is one of the tab's pages, so the tab is marked as the current one. */
export const tabContains = (tab: Tab, pathname: string): boolean =>
  tab.path === '/' ? pathname === '/' : [tab.path, ...tab.areas].some((path) => isAtOrUnder(pathname, path))
