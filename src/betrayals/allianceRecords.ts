import type { CastleAlliance, SocialEntry } from './run.ts'

export const CASTLE_ALLIANCE_CHANGES = [
  'invite',
  'leave',
  'rename',
  'suggest-rename',
  'clear-coleader',
  'dissolve',
  'remove',
  'suggest-remove',
  'appoint',
  'transfer',
] as const

export type CastleAllianceChange = (typeof CASTLE_ALLIANCE_CHANGES)[number]

export function socialEntryVisibleTo(entry: SocialEntry, actorId: string): boolean {
  return (
    entry.kind === 'live-table' ||
    entry.meeting?.participantIds.includes(actorId) === true ||
    entry.actorId === actorId ||
    entry.recipientId === actorId ||
    Boolean(entry.accepted && entry.alliance?.memberIds.includes(actorId))
  )
}

export function castleAlliances(entries: readonly SocialEntry[]): CastleAlliance[] {
  const latest = new Map<string, CastleAlliance>()
  for (const entry of entries) {
    if (
      entry.accepted &&
      entry.alliance &&
      (entry.kind === 'found-alliance' || entry.kind === 'alliance-update')
    ) {
      latest.set(entry.alliance.id, entry.alliance)
    }
  }
  return [...latest.values()].filter((alliance) => !alliance.closed)
}

/** Recover the generated founder name for both current and older season saves. */
export function defaultAllianceFounder(
  { id, name }: Pick<CastleAlliance, 'id' | 'name'>,
  entries: readonly SocialEntry[]
) {
  const founder = /^(.+)'s alliance$/.exec(name)?.[1]
  if (!founder) return
  const created = entries.findIndex(
    (entry) =>
      entry.kind === 'found-alliance' &&
      entry.accepted &&
      entry.alliance?.id === id &&
      entry.alliance.name === name
  )
  const renamed = entries.some(
    (entry) =>
      entry.accepted &&
      entry.alliance?.id === id &&
      (entry.allianceChange === 'rename' || entry.allianceChange === 'suggest-rename')
  )
  if (created < 0 || renamed) return
  const createdBy = entries[created].actorId
  const number =
    entries
      .slice(0, created)
      .filter(
        ({ actorId, accepted, kind }) =>
          actorId === createdBy && accepted && kind === 'found-alliance'
      ).length + 1
  return { name: founder, number }
}

export function castleAllianceTitle(
  { name, conclave }: Pick<CastleAlliance, 'name' | 'conclave'>,
  founder: ReturnType<typeof defaultAllianceFounder>,
  t: (key: string, values: { name: string; number: number }) => string
) {
  if (!founder) return name
  const title = conclave ? "{name}'s Conclave alliance" : "{name}'s alliance"
  return t(founder.number > 1 ? title + ' {number}' : title, founder)
}

export function activeCastleAlliances(
  entries: readonly SocialEntry[],
  activeIds: ReadonlySet<string>
): CastleAlliance[] {
  return castleAlliances(entries).flatMap((group) => {
    const memberIds = group.memberIds.filter((id) => activeIds.has(id))
    if (memberIds.length < 2) return []
    const deputy = memberIds.find((id) => id === group.coLeaderId)
    const leaderId = memberIds.includes(group.leaderId) ? group.leaderId : (deputy ?? memberIds[0])
    return [{ ...group, memberIds, leaderId, coLeaderId: deputy === leaderId ? undefined : deputy }]
  })
}

export function canManageCastleAlliance(
  group: CastleAlliance,
  actorId: string,
  change: CastleAllianceChange,
  targetId?: string
): boolean {
  if (group.closed || !group.memberIds.includes(actorId)) return false
  if (group.conclave && change !== 'invite' && change !== 'leave' && change !== 'dissolve')
    return false
  const leader = group.leaderId === actorId
  const officer = leader || group.coLeaderId === actorId
  const otherMember = targetId !== actorId && group.memberIds.some((id) => id === targetId)
  switch (change) {
    case 'invite':
    case 'leave':
      return true
    case 'rename':
    case 'dissolve':
      return leader
    case 'suggest-rename':
      return !leader
    case 'clear-coleader':
      return leader && Boolean(group.coLeaderId)
    case 'appoint':
      return leader && otherMember && group.coLeaderId !== targetId
    case 'transfer':
      return leader && otherMember
    case 'remove':
      return (
        officer &&
        otherMember &&
        targetId !== group.leaderId &&
        (leader || targetId !== group.coLeaderId)
      )
    case 'suggest-remove':
      return !officer && otherMember && targetId !== group.leaderId && targetId !== group.coLeaderId
  }
}
