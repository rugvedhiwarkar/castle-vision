import type { BoardThemeId, PieceSetId } from './catalog'

/** Choices of one kind, so a long catalogue is browsed a small group at a time. */
export interface LookFamily<T extends string> {
  id: string
  label: string
  members: readonly T[]
}

/** How many choices show before the player asks for more. */
export const PICK_COUNT = 6

/** A varied, widely liked first row: enough for most players to stop looking. */
export const BOARD_PICKS: readonly BoardThemeId[] = ['wood4', 'brown', 'blue', 'green', 'maple', 'grey']

export const PIECE_PICKS: readonly PieceSetId[] = [
  'maestro',
  'cburnett',
  'merida',
  'california',
  'staunty',
  'sbs-wood',
]

export const BOARD_FAMILIES: readonly LookFamily<BoardThemeId>[] = [
  {
    id: 'wood',
    label: 'wood',
    members: ['wood', 'wood2', 'wood3', 'wood4', 'maple', 'maple2', 'brown', 'leather', 'horsey', 'sbs-wood'],
  },
  { id: 'blue', label: 'blue', members: ['blue', 'blue2', 'blue3', 'blue-marble', 'canvas'] },
  { id: 'green', label: 'green', members: ['green', 'green-plastic', 'marble', 'olive'] },
  { id: 'neutral', label: 'neutral', members: ['grey', 'metal', 'newspaper', 'ic'] },
  { id: 'colour', label: 'colourful', members: ['pink', 'purple', 'purple-diag'] },
]

export const PIECE_FAMILIES: readonly LookFamily<PieceSetId>[] = [
  {
    id: 'classic',
    label: 'classic',
    members: [
      'cburnett',
      'merida',
      'alpha',
      'leipzig',
      'companion',
      'kosal',
      'reillycraig',
      'chess7',
      'riohacha',
      'mpchess',
      'pirouetti',
      'governor',
    ],
  },
  {
    id: 'refined',
    label: 'refined',
    members: [
      'maestro',
      'california',
      'staunty',
      'cardinal',
      'tatiana',
      'gioco',
      'fresca',
      'dubrovny',
      'cooke',
      'monarchy',
      'sbs-wood',
      'icpieces',
      'shahi-ivory-brown',
    ],
  },
  {
    id: 'modern',
    label: 'modern',
    members: [
      'chessnut',
      'spatial',
      'fantasy',
      'celtic',
      'firi',
      'rhosgfx',
      'caliente',
      'minimal-warmth',
      'mono',
    ],
  },
  {
    id: 'playful',
    label: 'playful',
    members: [
      'pixel',
      'horsey',
      'anarcandy',
      'xkcd',
      'papercut',
      'totoy',
      'disguised',
      'letter',
      'shapes',
      'kiwen-suwi',
    ],
  },
]

/** The first row: the picks this build offers, with the current choice always among them. */
export function shownPicks<T extends string>(
  picks: readonly T[],
  current: T,
  offered: readonly T[],
): readonly T[] {
  const available = picks.filter((pick) => offered.includes(pick)).slice(0, PICK_COUNT)
  if (available.includes(current) || !offered.includes(current)) return available
  return [current, ...available.slice(0, PICK_COUNT - 1)]
}

/** The families with what this build offers; a family left empty disappears. */
export const offeredFamilies = <T extends string>(
  families: readonly LookFamily<T>[],
  offered: readonly T[],
): readonly LookFamily<T>[] =>
  families
    .map((family) => ({ ...family, members: family.members.filter((id) => offered.includes(id)) }))
    .filter((family) => family.members.length > 0)
