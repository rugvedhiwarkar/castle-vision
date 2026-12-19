import { describe, expect, it } from 'vitest'
import {
  CoachError,
  writeAnswer,
  writeCommentary,
  writeLiveRemark,
  writeSlipExplanation,
  writeWalkthrough,
} from './commentary'
import type { GameFacts, WeekFacts } from './facts'
import { COACH } from './persona'
import type { CoachWriter, DraftRequest } from './writer'

const GAME: GameFacts = {
  kind: 'game',
  you: { name: 'Me', color: 'black', rating: 1120, accuracy: 61 },
  opponent: { name: 'Rival', rating: 1180, accuracy: 88 },
  result: 'loss',
  speed: 'Blitz',
  opening: null,
  moves: 4,
  marks: { you: { blunder: 1 }, opponent: {} },
  moments: [
    {
      ply: 6,
      moveNumber: '3...',
      side: 'you',
      played: 'Nf6',
      mark: 'blunder',
      swing: '−0.30 → mated in 1',
      engineLine: ['g6', 'Qf3'],
      better: 'g6',
      nextBest: null,
      punish: null,
      phase: 'opening',
      clockSeconds: 45,
    },
  ],
  allMoves: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'],
}

const WEEK: WeekFacts = {
  kind: 'week',
  name: 'Me',
  ratingGoal: null,
  gamesAnalysed: 3,
  lossByPhase: [],
  weakestPhase: 'middlegame',
  missedTactics: [],
  timeTrouble: null,
  conversion: null,
  puzzleRating: null,
  plan: [],
}

const review = (moments: { ply: number; text: string }[]) =>
  JSON.stringify({ intro: 'You lost a sharp one.', moments, closing: 'Check every check.' })

/** A writer answering each request from `replies` in turn, as any provider would. */
function fakeWriter(replies: (string | Error)[]) {
  const requests: DraftRequest[] = []
  const writer: CoachWriter = {
    name: 'Gemini',
    model: 'test-model',
    draft: async (request) => {
      requests.push(request)
      const reply = replies.shift() ?? new Error('No reply scripted')
      if (reply instanceof Error) throw reply
      request.onText?.(reply)
      return reply
    },
  }
  return { writer, requests }
}

describe('writeCommentary', () => {
  it('sends the coach’s instructions and the facts, and passes the text on as it comes', async () => {
    const { writer, requests } = fakeWriter(['Your middlegame needs work.'])
    const seen: string[] = []
    const text = await writeCommentary(writer, { facts: WEEK, onText: (snapshot) => seen.push(snapshot) })
    expect(text).toBe('Your middlegame needs work.')
    expect(seen.at(-1)).toBe(text)
    expect(requests[0]?.system).toContain(`You are ${COACH.name}`)
    expect(requests[0]?.content).toContain('"weakestPhase": "middlegame"')
    expect(requests[0]?.format).toBeUndefined()
  })

  it('asks once for a rewrite when the text invents a move', async () => {
    const { writer, requests } = fakeWriter(['Play Qe7 more.', 'Train tactics.'])
    expect(await writeCommentary(writer, { facts: WEEK })).toBe('Train tactics.')
    expect(requests[1]?.content).toContain('moves that are not in the facts (Qe7)')
  })

  it('refuses to show text that keeps inventing moves, naming the writer', async () => {
    const { writer } = fakeWriter(['Qe7!', 'Bb4!'])
    await expect(writeCommentary(writer, { facts: WEEK })).rejects.toThrow(
      new CoachError('Gemini mentioned moves that are not in the game (Bb4), so its text was not used.'),
    )
  })

  it('passes on the writer’s own explanation of a failure', async () => {
    const { writer } = fakeWriter([
      new CoachError('Your Gemini API key was not accepted. Check it in Preferences.'),
    ])
    await expect(writeCommentary(writer, { facts: WEEK })).rejects.toThrow(
      'Your Gemini API key was not accepted',
    )
  })

  it('reports an empty answer', async () => {
    const { writer } = fakeWriter([''])
    await expect(writeCommentary(writer, { facts: WEEK })).rejects.toThrow('Gemini returned no text.')
  })
})

describe('writeWalkthrough', () => {
  it('asks for the walkthrough as JSON and returns it once it checks out', async () => {
    const { writer, requests } = fakeWriter([
      review([{ ply: 6, text: '3... Nf6 walked into Qxf7#; 3... g6 held.' }]),
    ])
    const walkthrough = await writeWalkthrough(writer, { facts: GAME })
    expect(walkthrough.moments).toEqual([{ ply: 6, text: '3... Nf6 walked into Qxf7#; 3... g6 held.' }])
    expect(requests[0]?.format?.schema).toMatchObject({ required: ['intro', 'moments', 'closing'] })
    expect(requests[0]?.content).toContain('"played": "Nf6"')
  })

  it('asks again when moments are missing or moves are invented, then gives up', async () => {
    const { writer, requests } = fakeWriter([
      review([]),
      review([{ ply: 6, text: '3... Nf6 lost; Qe7 held.' }]),
    ])
    await expect(writeWalkthrough(writer, { facts: GAME })).rejects.toThrow(
      'Gemini’s review could not be used: it mentioned moves that are not in the facts (Qe7).',
    )
    expect(requests[1]?.content).toContain('did not match the key moments')
  })

  it('rejects text that is not the JSON asked for', async () => {
    const { writer } = fakeWriter(['Well played.', '{"intro": "Hi"}'])
    await expect(writeWalkthrough(writer, { facts: GAME })).rejects.toThrow(
      'did not have the intro, moments and closing',
    )
  })
})

describe('writeLiveRemark', () => {
  const request = {
    facts: { played: 'Qh5', better: 'Nf3' },
    remark: '2. Qh5? A mistake. Nf3 was the move.',
    allowedMoves: ['Qh5', 'Nf3'],
  }

  it('returns a rewording that keeps to the allowed moves', async () => {
    const { writer, requests } = fakeWriter(['Qh5 is early, I am afraid; Nf3 develops.'])
    expect(await writeLiveRemark(writer, request)).toBe('Qh5 is early, I am afraid; Nf3 develops.')
    expect(requests[0]?.content).toContain('Your remark: 2. Qh5? A mistake.')
  })

  it('rejects a rewording that mentions any other move, without asking again', async () => {
    const { writer, requests } = fakeWriter(['Qh5? Bc4 was better.'])
    await expect(writeLiveRemark(writer, request)).rejects.toThrow(
      new CoachError('Gemini mentioned other moves (Bc4).'),
    )
    expect(requests).toHaveLength(1)
  })
})

describe('writeSlipExplanation', () => {
  const request = {
    facts: { move: '3. h3', better: { move: 'Bc4', line: ['Bc4', 'Nf6'] }, differences: [] },
    allowedMoves: ['h3', 'Bc4', 'Nf6'],
  }

  it('sends the facts and returns an explanation that keeps to their moves', async () => {
    const { writer, requests } = fakeWriter(['Bc4 develops a piece; h3 does not.'])
    expect(await writeSlipExplanation(writer, request)).toBe('Bc4 develops a piece; h3 does not.')
    expect(requests[0]?.content).toContain('"move": "3. h3"')
  })

  it('asks once more when a move is invented, then gives up', async () => {
    const { writer, requests } = fakeWriter(['Bb5 pins.', 'Still Bb5.'])
    await expect(writeSlipExplanation(writer, request)).rejects.toThrow(
      new CoachError('Gemini mentioned other moves (Bb5), so its text was not used.'),
    )
    expect(requests).toHaveLength(2)
    expect(requests[1]?.content).toContain('An earlier draft was rejected')
  })

  it('accepts the rewrite when it keeps to the facts', async () => {
    const { writer } = fakeWriter(['Bb5 pins.', 'Bc4 gets a piece out.'])
    expect(await writeSlipExplanation(writer, request)).toBe('Bc4 gets a piece out.')
  })
})

const json = (onTopic: boolean, answer: string) => JSON.stringify({ onTopic, answer })

describe('writeAnswer', () => {
  const request = {
    question: 'Why was Nf6 bad?',
    facts: { lastMove: { move: 'Nf6', better: 'g6' }, lines: [{ moves: ['Qxf7#'] }] },
    allowedMoves: ['Nf6', 'g6', 'Qxf7#'],
    earlier: [{ question: 'What was the plan?', answer: 'Attack f7.' }],
  }

  it('asks for JSON with the question, the facts and the earlier turns, and returns the answer', async () => {
    const { writer, requests } = fakeWriter([json(true, 'Nf6 allowed Qxf7#; g6 kept f7 safe.')])
    expect(await writeAnswer(writer, request)).toEqual({
      onTopic: true,
      answer: 'Nf6 allowed Qxf7#; g6 kept f7 safe.',
    })
    expect(requests[0]?.format?.schema).toMatchObject({ required: ['onTopic', 'answer'] })
    expect(requests[0]?.content).toContain('Question: Why was Nf6 bad?')
    expect(requests[0]?.content).toContain('Q: What was the plan?\nA: Attack f7.')
  })

  it('passes on a question that is not about chess', async () => {
    const { writer } = fakeWriter([json(false, '')])
    expect(await writeAnswer(writer, request)).toEqual({ onTopic: false, answer: '' })
  })

  it('asks once more when a move is invented, then gives up', async () => {
    const { writer, requests } = fakeWriter([json(true, 'Bb5 was better.'), json(true, 'Still Bb5.')])
    await expect(writeAnswer(writer, request)).rejects.toThrow(
      'Gemini’s answer could not be used: it mentioned moves that are not in the facts (Bb5).',
    )
    expect(requests).toHaveLength(2)
  })
})
