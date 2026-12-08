import type { Run, SocialEntry } from './run.ts'

type RoleStrategyEffect =
  | { kind: 'illusionist-redirect' | 'good-witch-protect'; targetId?: never }
  | {
      kind: 'medium' | 'doctor-ward' | 'extrasense-check' | 'mayor-ballot' | 'politician-direct'
      targetId: string
    }

function matchesEffect(entry: SocialEntry, day: number, effect: RoleStrategyEffect): boolean {
  if (effect.kind === 'medium') {
    return (
      entry.day <= day &&
      (entry.roleStrategyId === 'medium-consult' || entry.roleStrategyId === 'medium-promise') &&
      entry.suspectId === effect.targetId
    )
  }
  return (
    entry.day === day &&
    entry.roleStrategyId === effect.kind &&
    (effect.targetId === undefined || entry.suspectId === effect.targetId)
  )
}

export function fulfillRoleStrategy(run: Run, actorId: string, effect: RoleStrategyEffect): Run {
  if (actorId !== run.humanId) return run

  // An activation keeps at most one promise per recipient, even if they discussed it again.
  const living = new Set(run.seats.filter(({ exit }) => !exit).map(({ id }) => id))
  const latest = new Map<string, number>()
  run.social.forEach((entry, index) => {
    if (
      entry.kind === 'castle-role-strategy' &&
      entry.actorId === actorId &&
      entry.roleStrategyReply === 'promise' &&
      living.has(entry.recipientId) &&
      matchesEffect(entry, run.day, effect)
    )
      latest.set(entry.recipientId, index)
  })

  const fulfilled = new Set(
    [...latest.values()].filter((index) => run.social[index].roleStrategyFulfilledDay === undefined)
  )
  if (!fulfilled.size) return run
  return {
    ...run,
    social: run.social.map((entry, index) =>
      fulfilled.has(index) ? { ...entry, roleStrategyFulfilledDay: run.day } : entry
    ),
  }
}
