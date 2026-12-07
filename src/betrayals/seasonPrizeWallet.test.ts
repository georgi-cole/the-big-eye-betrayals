import { configureStore } from '@reduxjs/toolkit'
import { beforeEach, expect, it } from 'vitest'
import profilesReducer, {
  loadProfilesState,
  saveProfilesStateChecked,
} from '../store/profilesSlice'
import { BETRAYALS_REWARD_AMOUNTS, betrayalsRewardEvents, recordBetrayalsEconomy } from './economy'
import { restoreRun, saveRun } from './persistence'
import { createBetrayalsWallet } from './profileWallet'
import { startRun, type EndVote, type Run } from './run'
import { settleRun } from './settlement'

const profileId = 'saved-profile'
const openingBalance = 117
const guests = Array.from({ length: 24 }, (_, index) => ({
  id: 'guest-' + index,
  name: 'Guest ' + index,
}))

function settledSeason(pot: number, choices: EndVote['choice'][], legacy: boolean) {
  const run = startRun(
    { id: 'human', name: 'Player' },
    guests,
    { realityMode: 'off' },
    {
      id: 'prize-season',
      roleSeed: 32,
      publicSeed: 12,
    }
  )
  const survivors = [run.humanId, ...guests.slice(0, 2).map((guest) => guest.id)]
  const final: Run = {
    ...run,
    prizeRulesVersion: legacy ? undefined : run.prizeRulesVersion,
    day: 2,
    pot,
    phase: 'end-vote',
    private: { ...run.private, betrayers: survivors },
    seats: run.seats.map((seat) =>
      survivors.includes(seat.id) ? seat : { ...seat, exit: { cause: 'banished', day: 1 } }
    ),
    fireVotes: survivors.map((voterId, index) => ({ voterId, choice: choices[index] })),
  }
  return recordBetrayalsEconomy(final, settleRun(final, 'betrayers-only'))
}

const walletAfterReload = () => {
  const profiles = loadProfilesState()
  const store = configureStore({
    reducer: { profiles: profilesReducer },
    preloadedState: { profiles },
  })
  return createBetrayalsWallet(store, profileId, profiles.profiles[0].eyeoleans ?? 0)
}

beforeEach(() => {
  localStorage.clear()
  expect(
    saveProfilesStateChecked({
      isGuest: false,
      activeProfileId: profileId,
      profiles: [
        {
          id: profileId,
          name: 'Player',
          avatar: 'eye',
          createdAt: '2026-11-23',
          eyeoleans: openingBalance,
        },
      ],
    })
  ).toBe(true)
})

it.each([
  { name: 'solo', pot: 12407, choices: ['banish', 'end', 'end'], recipients: 1, legacy: false },
  {
    name: 'shared with a remainder',
    pot: 12407,
    choices: ['end', 'end', 'end'],
    recipients: 3,
    legacy: false,
  },
  { name: 'empty', pot: 0, choices: ['end', 'end', 'end'], recipients: 3, legacy: false },
  {
    name: 'burned',
    pot: 12407,
    choices: ['banish', 'banish', 'banish'],
    recipients: 0,
    legacy: false,
  },
  {
    name: 'lost to another guest',
    pot: 12407,
    choices: ['end', 'banish', 'end'],
    recipients: 1,
    legacy: false,
  },
  { name: 'legacy', pot: 120, choices: ['banish', 'end', 'end'], recipients: 1, legacy: true },
] as const)(
  'credits the $name finale through the profile ledger once across reloads',
  async (scenario) => {
    const settled = settledSeason(scenario.pot, [...scenario.choices], scenario.legacy)
    const payouts = settled.result!.payouts
    expect(Object.keys(payouts)).toHaveLength(scenario.recipients)
    const humanShare = payouts[settled.humanId]
    if (scenario.recipients === 3) {
      expect(Object.values(payouts).reduce((sum, value) => sum + value, 0)).toBe(scenario.pot)
      expect([Math.floor(scenario.pot / 3), Math.ceil(scenario.pot / 3)]).toContain(humanShare)
    } else if (scenario.choices[0] === 'banish' && scenario.recipients === 1) {
      expect(humanShare).toBe(scenario.pot)
    } else {
      expect(humanShare).toBeUndefined()
    }
    const award = scenario.legacy ? 10_000 : (humanShare ?? 0)
    const id = 'betrayals:' + settled.id + ':reward:season-winner'
    saveRun(localStorage, profileId, settled)
    for (let claim = 0; claim < 2; claim++) {
      const restored = restoreRun(localStorage, profileId)
      expect(restored.status).toBe('ready')
      if (restored.status !== 'ready') throw new Error('Expected the settled season')
      expect(await walletAfterReload().claimRewards(betrayalsRewardEvents(restored.run))).toBe(true)
      const wallet = walletAfterReload()
      expect(wallet.balance).toBe(openingBalance + BETRAYALS_REWARD_AMOUNTS.seasonCompleted + award)
      const winTransactions = wallet.transactions?.filter((transaction) => transaction.id === id)
      expect(winTransactions).toHaveLength(award ? 1 : 0)
      if (award)
        expect(winTransactions?.[0]).toMatchObject({
          amount: award,
          label: scenario.legacy ? 'Season victory' : 'Season pot share',
        })
      expect(wallet.recordedTransactionIds?.includes(id)).toBe(humanShare !== undefined)
    }
  }
)
