import { describe, expect, it } from 'vitest'
import { USAGE_EVENTS } from '../../../server/usage'
import { APP_USAGE_EVENTS } from './events'
import { NEWCOMER_STEPS } from './model'

describe('usage events', () => {
  it('are the ones the server accepts, but for those the server counts itself', () => {
    expect(
      [...APP_USAGE_EVENTS, 'signed-in', 'account-created', 'account-from', 'sign-in-failed'].toSorted(),
    ).toEqual(Object.keys(USAGE_EVENTS).toSorted())
  })

  it('carry details the server accepts', () => {
    const samples: [string, string][] = [
      ['app-opened', 'app-phone'],
      ['welcome-finished', 'none'],
      ['chapter-started', 'opening-principles'],
      ['game-finished', 'coach'],
      ['games-imported', 'chesscom'],
      ['puzzle-solved', ''],
      ['daily-finished', 'shown'],
      ['daily-shared', ''],
      ['returning', '2026-12-14'],
      ['sign-in-pressed', 'google'],
      ...NEWCOMER_STEPS.map((step): [string, string] => ['newcomer', `2026-12-14:${step}`]),
    ]
    for (const [event, detail] of samples)
      expect(USAGE_EVENTS[event as keyof typeof USAGE_EVENTS].safeParse(detail).success).toBe(true)
  })
})
