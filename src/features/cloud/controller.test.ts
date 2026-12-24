import { describe, expect, it, vi } from 'vitest'
import { SaveApiError } from './api'
import { createCloudController, QUIET_MS, type ControllerDeps } from './controller'
import { SaveFormatError } from './format'
import type { SyncOutcome, SyncRequest } from './sync'

const ASHA = 'a'.repeat(32)
const SIGNED_IN = { accountId: ASHA, cloudSave: true }

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function setup(overrides: Partial<ControllerDeps> = {}) {
  let linked: string | null = ASHA
  const timers: { run: () => void; ms: number }[] = []
  const outcomes: (SyncOutcome | Error)[] = []
  const requests: SyncRequest[] = []
  const deps: ControllerDeps = {
    run: vi.fn<ControllerDeps['run']>(async (request) => {
      requests.push(request)
      const next = outcomes.shift() ?? { kind: 'synced', applied: false }
      if (next instanceof Error) throw next
      if (next.kind === 'synced') linked = request.accountId
      return next
    }),
    linkedAccount: () => linked,
    lastSyncedAt: () => 500,
    hasLocalProgress: async () => true,
    cloudHasSave: async () => true,
    otherProfileWith: () => null,
    recordChange: vi.fn<ControllerDeps['recordChange']>(),
    flushChanges: vi.fn<ControllerDeps['flushChanges']>(),
    reload: vi.fn<ControllerDeps['reload']>(),
    now: () => 1000,
    setTimer: (run, ms) => timers.push({ run, ms }),
    clearTimer: vi.fn<ControllerDeps['clearTimer']>(),
    ...overrides,
  }
  const controller = createCloudController(deps)
  return {
    controller,
    deps,
    timers,
    outcomes,
    requests,
    /** As if never synced, or last synced with `other`. */
    unlink: (other: string | null = null) => void (linked = other),
  }
}

describe('the cloud controller', () => {
  it('stays off without a signed-in account on a server with cloud save', async () => {
    const { controller, deps } = setup()
    controller.setAccount(null)
    controller.setAccount({ accountId: ASHA, cloudSave: false })
    await settle()
    expect(controller.status()).toEqual({ phase: 'off' })
    expect(deps.run).not.toHaveBeenCalled()
  })

  it('syncs once signed in, without taking changes into the open page', async () => {
    const { controller, requests } = setup()
    controller.setAccount(SIGNED_IN)
    await settle()
    expect(requests).toHaveLength(1)
    expect(requests[0]?.canApply()).toBe(false)
    expect(controller.status()).toEqual({ phase: 'ready', syncedAt: 500, problem: null })
  })

  it('syncs two minutes after the last change', async () => {
    const { controller, deps, timers, requests } = setup()
    controller.setAccount(SIGNED_IN)
    await settle()
    controller.noteChange({ part: 'entries', key: 'preferences' })
    controller.noteChange({ part: 'games', key: 'g1' })
    expect(deps.recordChange).toHaveBeenCalledWith({ part: 'games', key: 'g1' }, 1000)
    expect(deps.clearTimer).toHaveBeenCalledTimes(1)
    expect(timers.at(-1)?.ms).toBe(QUIET_MS)
    timers.at(-1)?.run()
    await settle()
    expect(requests).toHaveLength(2)
    expect(deps.flushChanges).toHaveBeenCalled()
  })

  it('offers the Load bar when another device saved, and reloads once loaded', async () => {
    const { controller, deps, outcomes, requests } = setup()
    outcomes.push({ kind: 'needs-load' })
    controller.setAccount(SIGNED_IN)
    await settle()
    expect(controller.status()).toEqual({ phase: 'load-waiting', syncedAt: 500 })
    await controller.syncNow()
    expect(requests).toHaveLength(1)
    outcomes.push({ kind: 'synced', applied: true })
    await controller.load()
    expect(requests[1]?.canApply()).toBe(true)
    expect(deps.reload).toHaveBeenCalled()
  })

  it('says what went wrong, and tries again on the next occasion', async () => {
    const { controller, outcomes } = setup()
    outcomes.push(new SaveApiError('unavailable'))
    controller.setAccount(SIGNED_IN)
    await settle()
    expect(controller.status()).toMatchObject({ phase: 'ready', problem: 'offline' })
    outcomes.push(new SaveFormatError('newer'))
    await controller.syncNow()
    expect(controller.status()).toMatchObject({ problem: 'newer-version' })
    outcomes.push(new SaveApiError('too-large'))
    await controller.syncNow()
    expect(controller.status()).toMatchObject({ problem: 'too-large' })
    await controller.syncNow()
    expect(controller.status()).toMatchObject({ problem: null })
    outcomes.push(new SaveApiError('signed-out'))
    await controller.syncNow()
    expect(controller.status()).toEqual({ phase: 'off' })
  })

  describe('at a first sign-in', () => {
    it('uploads this profile’s progress to an account without a save', async () => {
      const { controller, requests, unlink } = setup({ cloudHasSave: async () => false })
      unlink()
      controller.setAccount(SIGNED_IN)
      await settle()
      expect(requests.map((request) => request.strategy)).toEqual(['local'])
    })

    it('brings the save into a profile without progress, and reloads', async () => {
      const { controller, deps, outcomes, requests, unlink } = setup({
        hasLocalProgress: async () => false,
      })
      unlink()
      outcomes.push({ kind: 'synced', applied: true })
      controller.setAccount(SIGNED_IN)
      await settle()
      expect(requests.map((request) => request.strategy)).toEqual(['remote'])
      expect(deps.reload).toHaveBeenCalled()
    })

    it('combines both without asking when both have progress, and reloads', async () => {
      const { controller, deps, outcomes, requests, unlink } = setup()
      unlink()
      outcomes.push({ kind: 'synced', applied: true })
      controller.setAccount(SIGNED_IN)
      await settle()
      expect(requests.map((request) => request.strategy)).toEqual(['join'])
      expect(requests[0]?.canApply()).toBe(true)
      expect(deps.reload).toHaveBeenCalled()
    })

    it('asks when this progress was last saved to another account, and does what the player chose', async () => {
      const { controller, requests, unlink } = setup()
      unlink('b'.repeat(32))
      controller.setAccount(SIGNED_IN)
      await settle()
      expect(controller.status()).toEqual({ phase: 'choose' })
      expect(requests).toHaveLength(0)
      controller.noteChange({ part: 'entries', key: 'preferences' })
      await controller.syncNow()
      expect(requests).toHaveLength(0)
      await controller.choose('join')
      expect(requests.map((request) => request.strategy)).toEqual(['join'])
      expect(requests[0]?.canApply()).toBe(true)
    })

    it('asks before saving another account’s progress to one without a save', async () => {
      const { controller, requests, unlink } = setup({ cloudHasSave: async () => false })
      unlink('b'.repeat(32))
      controller.setAccount(SIGNED_IN)
      await settle()
      expect(controller.status()).toEqual({ phase: 'choose' })
      expect(requests).toHaveLength(0)
    })

    it('refuses an account another profile here already syncs with', async () => {
      const { controller, requests, unlink } = setup({ otherProfileWith: () => 'Sam' })
      unlink()
      controller.setAccount(SIGNED_IN)
      await settle()
      expect(controller.status()).toEqual({ phase: 'taken', profileName: 'Sam' })
      expect(requests).toHaveLength(0)
    })
  })

  it('saves everything before a profile leaves the device, taking the cloud’s changes without reloading', async () => {
    const { controller, deps, outcomes, requests } = setup()
    controller.setAccount(SIGNED_IN)
    await settle()
    outcomes.push({ kind: 'synced', applied: true })
    expect(await controller.saveBeforeLeaving()).toBe(true)
    expect(requests.at(-1)?.canApply()).toBe(true)
    expect(deps.flushChanges).toHaveBeenCalled()
    expect(deps.reload).not.toHaveBeenCalled()

    outcomes.push(new SaveApiError('unavailable'))
    expect(await controller.saveBeforeLeaving()).toBe(false)
    expect(controller.status()).toMatchObject({ phase: 'ready', problem: 'offline' })
    outcomes.push({ kind: 'busy' })
    expect(await controller.saveBeforeLeaving()).toBe(false)
  })

  it('saves nothing before leaving while the profile is not linked to the account', async () => {
    const { controller, deps, unlink } = setup()
    unlink()
    expect(await controller.saveBeforeLeaving()).toBe(false)
    controller.setAccount(null)
    expect(await controller.saveBeforeLeaving()).toBe(false)
    expect(deps.run).not.toHaveBeenCalled()
  })
})
