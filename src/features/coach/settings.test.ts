import { describe, expect, it } from 'vitest'
import {
  ANSWERS_PER_GAME,
  coachModelLabel,
  GAMES_WITH_ANSWERS,
  GEMINI_MODEL,
  migrateCoachSettings,
  withAnswer,
  writerChoice,
  type AnswerEntry,
  type CoachSettings,
} from './persistence'

const settings = (patch: Partial<CoachSettings> = {}): CoachSettings => ({
  provider: 'gemini',
  keys: { gemini: '', claude: '' },
  model: 'claude-opus-5-5',
  ...patch,
})

describe('migrateCoachSettings', () => {
  it('keeps a saved Claude key and model, with Claude still chosen', () => {
    expect(migrateCoachSettings({ apiKey: 'sk-ant-1', model: 'claude-haiku-5-5' }, 1)).toEqual({
      provider: 'claude',
      keys: { gemini: '', claude: 'sk-ant-1' },
      model: 'claude-haiku-5-5',
    })
  })

  it('suggests Gemini when no key was saved', () => {
    expect(migrateCoachSettings({ apiKey: '', model: 'claude-opus-5-5' }, 1)).toMatchObject({
      provider: 'gemini',
    })
  })

  it('discards what it cannot read', () => {
    expect(migrateCoachSettings(null, 1)).toBeUndefined()
    expect(migrateCoachSettings({}, 7)).toBeUndefined()
  })
})

describe('writerChoice', () => {
  it('uses the chosen provider when its key is set', () => {
    expect(writerChoice(settings({ keys: { gemini: ' AIza1 ', claude: 'sk-ant-1' } }))).toEqual({
      provider: 'gemini',
      apiKey: 'AIza1',
    })
    expect(
      writerChoice(settings({ provider: 'claude', keys: { gemini: 'AIza1', claude: 'sk-ant-1' } })),
    ).toEqual({
      provider: 'claude',
      apiKey: 'sk-ant-1',
      model: 'claude-opus-5-5',
    })
  })

  it('falls back to the other key, and to none', () => {
    expect(writerChoice(settings({ keys: { gemini: '', claude: 'sk-ant-1' } }))?.provider).toBe('claude')
    expect(writerChoice(settings())).toBeNull()
  })
})

describe('coachModelLabel', () => {
  it('names both providers’ models for the credit under what they wrote', () => {
    expect(coachModelLabel('claude-haiku-5-5')).toBe('Claude Haiku 5.5')
    expect(coachModelLabel(GEMINI_MODEL)).toBe('Gemini 3.8 Flash')
    expect(coachModelLabel('mystery')).toBe('mystery')
  })
})

const entry = (at: number, fen = 'fen'): AnswerEntry => ({
  fen,
  question: 'Why?',
  answer: 'Because.',
  model: null,
  at,
})

describe('withAnswer', () => {
  it('keeps the newest answers of each game', () => {
    let saved: Record<string, AnswerEntry[]> = {}
    for (let at = 0; at <= ANSWERS_PER_GAME; at += 1) saved = withAnswer(saved, 'a', entry(at))
    expect(saved['a']).toHaveLength(ANSWERS_PER_GAME)
    expect(saved['a']?.[0]?.at).toBe(1)
  })

  it('keeps the games asked about most recently', () => {
    let saved: Record<string, AnswerEntry[]> = {}
    for (let game = 0; game <= GAMES_WITH_ANSWERS; game += 1)
      saved = withAnswer(saved, `g${game}`, entry(game))
    expect(Object.keys(saved)).toHaveLength(GAMES_WITH_ANSWERS)
    expect(saved['g0']).toBeUndefined()
  })
})
