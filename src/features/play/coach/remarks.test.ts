import { describe, expect, it } from 'vitest'
import { forGame, withJudgedMove, withReworded, type Remark } from './remarks'

const remark = (ply: number, text = `move ${ply}`): Remark => ({ ply, text, by: 'rules' })

describe('remarks', () => {
  it('starts fresh for a new game', () => {
    const old = { gameId: 'a', judgedPly: 4, remarks: [remark(3)] }
    expect(forGame(old, 'b', 0)).toEqual({ gameId: 'b', judgedPly: 0, remarks: [] })
    expect(forGame(null, 'b', 0)).toEqual({ gameId: 'b', judgedPly: 0, remarks: [] })
  })

  it('trims judged moves and remarks after a takeback, and keeps the same state otherwise', () => {
    const state = { gameId: 'a', judgedPly: 6, remarks: [remark(3), remark(6)] }
    expect(forGame(state, 'a', 6)).toBe(state)
    expect(forGame(state, 'a', 4)).toEqual({ gameId: 'a', judgedPly: 4, remarks: [remark(3)] })
  })

  it('records judged moves in order, with or without a remark', () => {
    let state = withJudgedMove(null, 'a', 1, null)
    state = withJudgedMove(state, 'a', 3, remark(3))
    state = withJudgedMove(state, 'a', 2, remark(2))
    expect(state).toEqual({ gameId: 'a', judgedPly: 3, remarks: [remark(2), remark(3)] })
  })

  it('rewords a remark that is still on the board, and ignores one taken back', () => {
    const state = { gameId: 'a', judgedPly: 3, remarks: [remark(3)] }
    expect(withReworded(state, 'a', 3, 'Better said.')?.remarks).toEqual([
      { ply: 3, text: 'Better said.', by: 'claude' },
    ])
    expect(withReworded(state, 'a', 5, 'Too late.')).toBe(state)
    expect(withReworded(state, 'b', 3, 'Other game.')).toBe(state)
  })
})
