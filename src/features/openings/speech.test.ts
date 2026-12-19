import { describe, expect, it } from 'vitest'
import { speakable } from './speech'

describe('speakable', () => {
  it.each([
    ['1.e4!', 'e4'],
    ['5.Nf3! Develop and guard e5.', 'knight f3. Develop and guard e5.'],
    ["2...Nf6: Black's most popular reply.", "knight f6: Black's most popular reply."],
    ['Back to the position after 7.Bd3.', 'Back to the position after bishop d3.'],
    ['8.exf6! Capture en passant.', 'e takes f6. Capture en passant.'],
    ['9.O-O! Castle into safety.', 'castles. Castle into safety.'],
    ['O-O-O and the king is safe', 'castles queenside and the king is safe'],
    ['7.Qb5+ Check!', 'queen b5, check Check!'],
    ['7.Qb5+! Check.', 'queen b5, check. Check.'],
    ['Play Nf3, shown by the arrow.', 'Play knight f3, shown by the arrow.'],
    ['Black plays ...Bb4 next.', 'Black plays bishop b4 next.'],
    ['after 6.Nxe4? dxe4 your knight is chased', 'after knight takes e4 d takes e4 your knight is chased'],
    ['6.Qe2?? or 6.Bb5+?? would lose a piece', 'queen e2 or bishop b5, check would lose a piece'],
    ['Nbd7 and Raxd1', 'knight from b to d7 and rook from a takes d1'],
    ['e8=Q#', 'e8, promoting to a queen, checkmate'],
    ['Play h4+.', 'Play h4, check.'],
    ['Not that one. Follow my arrow and play g3+.', 'Not that one. Follow my arrow and play g3, check.'],
    ['Mate with d8=N#!', 'Mate with d8, promoting to a knight, checkmate'],
    ['The pawn on e4 and the e4 square', 'The pawn on e4 and the e4 square'],
    ['54.e8=Q#', 'e8, promoting to a queen, checkmate'],
    ['the f-file and the e5 square', 'the f-file and the e5 square'],
    [
      'A tricky alternative is 4... d4, attacking your c3 knight.',
      'A tricky alternative is d4, attacking your c3 knight.',
    ],
  ])('reads %j as %j', (text, spoken) => {
    expect(speakable(text)).toBe(spoken)
  })
})
