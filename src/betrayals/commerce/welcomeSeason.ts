import {
  claimBetrayalsWelcomeSeason,
  getCurrentPlayerAccount,
} from '../../services/backend/playerSignIn'
import {
  flushDurablePersistence,
  getDurableItem,
  removeDurableItem,
  setDurableItem,
} from '../../store/durablePersistence'
import type { Run } from '../run'
import type { BetrayalsAccess } from './catalog'

export type WelcomeReservation = {
  id: string
  roleSeed: number
  publicSeed: number
  accountId?: string
  granted?: true
}

export function reserveSeason(): WelcomeReservation {
  const [roleSeed, publicSeed] = crypto.getRandomValues(new Uint32Array(2))
  return { id: crypto.randomUUID(), roleSeed, publicSeed }
}

const openingKey = (profileScope: string) => 'big-eye:betrayals:welcome-opening:v1:' + profileScope
const reserveKey = (profileScope: string) => 'big-eye:betrayals:welcome-season:v1:' + profileScope

export function completedWelcomeOpening(profileScope: string) {
  return getDurableItem(openingKey(profileScope)) !== null
}

export function recordWelcomeOpeningStarted(profileScope: string, runId: string) {
  // The committed run itself is also a receipt. Keep the profile eligibility independent of it.
  setDurableItem(openingKey(profileScope), runId)
  removeDurableItem(reserveKey(profileScope))
}

function readReservation(key: string) {
  try {
    const saved = JSON.parse(getDurableItem(key) ?? 'null') as WelcomeReservation | null
    if (
      saved &&
      /^[a-f0-9-]{36}$/i.test(saved.id) &&
      Number.isSafeInteger(saved.roleSeed) &&
      Number.isSafeInteger(saved.publicSeed) &&
      typeof saved.accountId === 'string'
    )
      return saved
  } catch {
    // Older builds and devices without a saved reservation start with an empty slot.
  }
}

async function persistReservation(key: string, reservation: WelcomeReservation) {
  return setDurableItem(key, JSON.stringify(reservation)) && (await flushDurablePersistence())
}

export async function prepareWelcomeSeason(profileScope: string, fallback: WelcomeReservation) {
  const key = reserveKey(profileScope)
  const saved = readReservation(key)
  const account = await getCurrentPlayerAccount()
  if (!account) return fallback
  if (saved?.accountId === account.id && saved.granted === true) return saved

  const reservation =
    saved?.accountId === account.id ? saved : { ...fallback, accountId: account.id }
  if (!(await persistReservation(key, reservation)))
    throw new Error('Unable to reserve the first season.')
  const grant = await claimBetrayalsWelcomeSeason(account.id, reservation.id)
  if (!grant) return reservation

  const granted = { ...reservation, granted: true as const }
  if (!(await persistReservation(key, granted)))
    throw new Error('Unable to cache the first season.')
  return granted
}

export const WELCOME_REALITY_PRESET = 'tv' as const

export function getBetrayalsRunAccess(access: BetrayalsAccess, run?: Run | null): BetrayalsAccess {
  if (!run || run.firstSeasonOpening?.grant?.seasonId !== run.id) return access
  return { ...access, realityMode: true, dramaMode: true, myPulse: true }
}
