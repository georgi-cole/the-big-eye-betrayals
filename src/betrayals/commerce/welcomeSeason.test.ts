import { beforeEach, expect, it, vi } from 'vitest'
import type { Run } from '../run'
import { firstSeasonOpening } from '../firstSeasonOpening'
import type { BetrayalsAccess } from './catalog'
import {
  completedWelcomeOpening,
  getBetrayalsRunAccess,
  prepareWelcomeSeason,
  recordWelcomeOpeningStarted,
} from './welcomeSeason'

const mocked = vi.hoisted(() => ({
  stored: new Map<string, string>(),
  account: vi.fn(),
  claim: vi.fn(),
  flush: vi.fn(),
}))

vi.mock('../../services/backend/playerSignIn', () => ({
  getCurrentPlayerAccount: mocked.account,
  claimBetrayalsWelcomeSeason: mocked.claim,
}))

vi.mock('../../store/durablePersistence', () => ({
  getDurableItem: (key: string) => mocked.stored.get(key) ?? null,
  setDurableItem: (key: string, value: string) => {
    mocked.stored.set(key, value)
    return true
  },
  removeDurableItem: (key: string) => mocked.stored.delete(key),
  flushDurablePersistence: mocked.flush,
}))

const profile = 'profile-new'
const reservation = { id: '550e8400-e29b-41d4-a716-446655440000', roleSeed: 11, publicSeed: 12 }
const replacement = { ...reservation, id: '550e8400-e29b-41d4-a716-446655440001' }

beforeEach(() => {
  mocked.stored.clear()
  vi.resetAllMocks()
  mocked.account.mockResolvedValue({ id: 'account-a' })
  mocked.flush.mockResolvedValue(true)
})

it('recovers the original reservation and cache when starting the real season is retried', async () => {
  mocked.claim.mockRejectedValueOnce(new Error('The reply was lost')).mockResolvedValueOnce(true)
  await expect(prepareWelcomeSeason(profile, reservation)).rejects.toThrow('The reply was lost')
  expect(mocked.flush).toHaveBeenCalledTimes(1)
  const granted = await prepareWelcomeSeason(profile, replacement)
  expect(granted).toEqual({ ...reservation, accountId: 'account-a', granted: true })
  expect(mocked.claim.mock.calls).toEqual([
    ['account-a', reservation.id],
    ['account-a', reservation.id],
  ])
  expect(await prepareWelcomeSeason(profile, replacement)).toEqual(granted)
  expect(mocked.claim).toHaveBeenCalledTimes(2)
  recordWelcomeOpeningStarted(profile, reservation.id)
  expect(completedWelcomeOpening(profile)).toBe(true)
  expect(completedWelcomeOpening('another-profile')).toBe(false)
})

it('gives guests and accounts with a used welcome offer a standard run', async () => {
  mocked.account.mockResolvedValueOnce(null)
  expect(await prepareWelcomeSeason(profile, reservation)).toBe(reservation)
  expect(mocked.claim).not.toHaveBeenCalled()
  mocked.claim.mockResolvedValue(false)
  const existing = await prepareWelcomeSeason(profile, reservation)
  expect(existing.granted).toBeUndefined()
  mocked.account.mockResolvedValue({ id: 'account-b' })
  mocked.claim.mockResolvedValue(true)
  expect(await prepareWelcomeSeason(profile, replacement)).toMatchObject({
    id: replacement.id,
    granted: true,
    accountId: 'account-b',
  })
})

it('applies only the welcome benefits to the granted run and preserves purchased access', () => {
  const owned: BetrayalsAccess = {
    vip: false,
    myPulse: false,
    realityMode: false,
    dramaMode: false,
    noAds: true,
    premiumGames: false,
    paidLooks: false,
  }
  const run = {
    id: reservation.id,
    firstSeasonOpening: firstSeasonOpening({ accountId: 'account-a', seasonId: reservation.id }),
  } as Run
  expect(getBetrayalsRunAccess(owned, run)).toEqual({
    ...owned,
    myPulse: true,
    realityMode: true,
    dramaMode: true,
  })
  expect(getBetrayalsRunAccess(owned, { ...run, firstSeasonOpening: firstSeasonOpening() })).toBe(
    owned
  )
  expect(getBetrayalsRunAccess(owned, { ...run, id: replacement.id })).toBe(owned)
  expect(getBetrayalsRunAccess(owned)).toBe(owned)
})
