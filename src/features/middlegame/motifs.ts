/**
 * The motifs of the course Middlegame: Foundation (docs/plans/middlegame-course.md): each is a
 * set of Lichess puzzle themes, so a chapter's puzzles, its "practise more" link and a part's
 * Woodpecker set all mean the same thing. Theme names are Lichess's (CC0). This file has no
 * imports, so the data scripts can read it directly.
 */

export const MOTIF_IDS = [
  'hanging-piece',
  'mate-in-1',
  'mate-in-2',
  'fork',
  'pin',
  'skewer',
  'discovered',
  'remove-defender',
  'deflection',
  'trapped-piece',
  'in-between',
  'back-rank',
  'smothered',
  'anastasia',
  'arabian',
  'boden',
  'hook',
  'epaulette',
  'double-bishop',
  'king-in-centre',
  'castled-king',
  'weak-f7',
  'sacrifice',
] as const

export type MotifId = (typeof MOTIF_IDS)[number]

export const isMotifId = (value: string): value is MotifId => (MOTIF_IDS as readonly string[]).includes(value)

export interface Motif {
  id: MotifId
  /** The name on buttons and in the counts; never shown during a review. */
  title: string
  /** A puzzle belongs to the motif when it has any of these Lichess themes. */
  themes: readonly string[]
}

export const MOTIFS: readonly Motif[] = [
  { id: 'hanging-piece', title: 'Hanging pieces', themes: ['hangingPiece'] },
  { id: 'mate-in-1', title: 'Mate in one', themes: ['mateIn1'] },
  { id: 'mate-in-2', title: 'Mate in two', themes: ['mateIn2'] },
  { id: 'fork', title: 'Forks and double attacks', themes: ['fork'] },
  { id: 'pin', title: 'Pins', themes: ['pin'] },
  { id: 'skewer', title: 'Skewers', themes: ['skewer'] },
  {
    id: 'discovered',
    title: 'Discovered attacks and double check',
    themes: ['discoveredAttack', 'discoveredCheck', 'doubleCheck'],
  },
  { id: 'remove-defender', title: 'Removing the defender', themes: ['capturingDefender'] },
  { id: 'deflection', title: 'Deflection and decoy', themes: ['deflection', 'attraction'] },
  { id: 'trapped-piece', title: 'Trapped pieces', themes: ['trappedPiece'] },
  { id: 'in-between', title: 'The in-between move', themes: ['intermezzo'] },
  { id: 'back-rank', title: 'Back-rank mate', themes: ['backRankMate'] },
  { id: 'smothered', title: 'Smothered mate', themes: ['smotheredMate'] },
  { id: 'anastasia', title: 'Anastasia’s mate', themes: ['anastasiaMate'] },
  { id: 'arabian', title: 'Arabian mate', themes: ['arabianMate'] },
  { id: 'boden', title: 'Boden’s mate', themes: ['bodenMate'] },
  { id: 'hook', title: 'Hook mate', themes: ['hookMate'] },
  { id: 'epaulette', title: 'Epaulette mate', themes: ['epauletteMate'] },
  { id: 'double-bishop', title: 'Double bishop mate', themes: ['doubleBishopMate'] },
  { id: 'king-in-centre', title: 'The king in the centre', themes: ['exposedKing'] },
  { id: 'castled-king', title: 'Attacking the castled king', themes: ['kingsideAttack'] },
  { id: 'weak-f7', title: 'The weak f7 and f2 squares', themes: ['attackingF2F7'] },
  { id: 'sacrifice', title: 'Sacrifices', themes: ['sacrifice'] },
]

const BY_ID = new Map(MOTIFS.map((motif) => [motif.id, motif]))

export function motifById(id: MotifId): Motif {
  const motif = BY_ID.get(id)
  if (!motif) throw new RangeError(`Unknown motif ${id}`)
  return motif
}

/** The course's rating band: its puzzles and real games come from here. */
export const COURSE_BAND = { min: 800, max: 1400 } as const
