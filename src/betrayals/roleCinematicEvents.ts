import { politicianOrder } from './castleRoleEvents'
import { introvertDay, type CastleRoleId } from './castleRoles'
import { viewFor, type Run } from './run'

/** Films follow outcomes the current player can already see. */
export function roleCinematicsAfter(before: Run, after: Run): CastleRoleId[] {
  if (before.id !== after.id || !after.options.castleRoles) return []
  const humanId = after.humanId
  const playing = after.seats.some(({ id, exit }) => id === humanId && !exit)
  const films = new Set<CastleRoleId>()
  const oldNight = before.private.pendingNight
  const night = after.private.pendingNight

  if (
    after.phase === 'night-resolved' &&
    night?.castleEffect?.kind === 'good-witch' &&
    (before.phase !== 'night-resolved' || oldNight?.castleEffect?.kind !== 'good-witch')
  )
    films.add('good-witch')

  if (
    playing &&
    after.phase === 'social' &&
    before.phase !== 'social' &&
    introvertDay(after, humanId)
  )
    films.add('introvert')

  if (
    night?.sealedBallot?.voterId === humanId &&
    (before.day !== after.day || oldNight?.sealedBallot?.voterId !== humanId)
  )
    films.add('secret-betrayer')

  const order = politicianOrder(after, humanId)
  if (order && politicianOrder(before, humanId)?.day !== order.day) films.add('politician')

  for (const { guestId, used } of after.private.castleRoles ?? []) {
    if (!used) continue
    const previous = before.private.castleRoles?.find((card) => card.guestId === guestId)?.used
    if (previous?.roleId === used.roleId && previous.day === used.day) continue
    if (used.roleId === 'good-witch') continue // Trigger on the resolution of the spell.

    const publicUse =
      used.roleId === 'bad-witch' ||
      used.roleId === 'last-will' ||
      used.roleId === 'kamikaze' ||
      (used.roleId === 'medium' && after.phase === 'dawn')
    const visibleToConclave =
      playing &&
      (used.roleId === 'secret-betrayer' || used.roleId === 'cursed') &&
      viewFor(after, humanId).teammateIds.includes(guestId)
    if (guestId === humanId || publicUse || visibleToConclave) films.add(used.roleId)
  }

  return [...films]
}
