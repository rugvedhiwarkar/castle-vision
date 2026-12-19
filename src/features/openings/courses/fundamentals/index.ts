import { COACH } from '@/features/coach/persona'
import type { Course } from '../../course'

/**
 * Chess Fundamentals, after José Raúl Capablanca's book of 1921 (docs/plans/community-and-coach.md, Part 4),
 * for players rated about 1000–1600. Only the outline exists: the chapters follow the book's six chapters and
 * its illustrative games, in our own words, until the course's own plan is agreed and the 1921 text checked.
 * Words first printed in 1934 (the new preface, any revised passages) may still be protected in the US and are never
 * quoted (docs/plans/capablanca-course.md).
 */
export const chessFundamentals: Course = {
  id: 'chess-fundamentals',
  title: 'Chess Fundamentals',
  category: 'books',
  kind: 'lessons',
  side: 'white',
  level: { min: 1000, max: 1600 },
  tagline: `Capablanca’s classic of 1921, with ${COACH.name} at your side`,
  description:
    'For players rated about 1000 to 1600. José Raúl Capablanca, world champion from 1921 to 1927, wrote ' +
    'Chess Fundamentals to teach the game the way he saw it: simple, clear and logical. The course follows his ' +
    'book from the basic mates and pawn endings to planning, the initiative and his own games, quoting his words ' +
    `where they are best and with ${COACH.name} explaining them in today’s notation.`,
  sources: ['José Raúl Capablanca, Chess Fundamentals (1921), public domain.'],
  chapters: [
    {
      id: 'first-principles',
      title: 'First principles',
      summary: 'Simple mates, promoting a pawn, winning positions, the value of the pieces and the opening.',
    },
    {
      id: 'endgame-principles',
      title: 'Endgame principles',
      summary: 'Passed pawns, the opposition, knight against bishop, and the bishop and knight mate.',
    },
    {
      id: 'planning-a-win',
      title: 'Planning a win in the middlegame',
      summary: 'Attacking with and without the knights, and winning by an indirect attack.',
    },
    {
      id: 'the-initiative',
      title: 'The initiative',
      summary: 'Keeping the initiative, attacking en masse, the threat and cutting pieces off.',
    },
    {
      id: 'endgame-strategy',
      title: 'Endgame strategy',
      summary: 'Switching the attack, rook endings and keeping your pieces free.',
    },
    {
      id: 'openings-and-middlegames',
      title: 'Openings and middlegames',
      summary: 'Pawn weaknesses, ideas from the Ruy Lopez and the power of a hole.',
    },
    {
      id: 'illustrative-games',
      title: 'Capablanca’s games',
      summary: 'Fourteen of his games from 1909 to 1918, explained move by move.',
    },
  ],
}
