import { getCastlePersonality } from './characterPersonality.ts'
import { mulberry32 } from '../store/rng.ts'
import type { Ballot, Run, SocialEntry, TableArgument } from './run.ts'
import { hashId } from './run.ts'

export const TABLE_PRESSURE = {
  question: 0.045,
  press: 0.13,
  case: 0.16,
  campaign: 0.24,
  ballot: 0.22,
  defense: 0.12,
} as const
export type TablePressure = keyof typeof TABLE_PRESSURE

export function liveTableBond(entry: SocialEntry, observerId: string, peerId: string) {
  const { liveTable, actorId, recipientId } = entry
  const listenerId = actorId === peerId ? observerId : actorId === observerId ? peerId : undefined
  if (!liveTable || !listenerId) return 0
  const traits = getCastlePersonality(listenerId)
  const personal = Boolean(liveTable.directed && recipientId === listenerId)
  switch (liveTable.reaction) {
    case 'supportive':
      return personal ? 0.06 + traits.loyalty * 0.06 : 0.012 * traits.warmth
    case 'reconciling':
      return recipientId === listenerId ? 0.04 + traits.forgiveness * 0.09 : 0
    case 'challenging':
      return personal ? -0.025 * traits.emotionalReactivity : 0
    case 'hostile':
      return personal
        ? -0.1 - traits.emotionalReactivity * 0.09
        : -0.06 + traits.publicConflictComfort * 0.04
    case 'disruptive':
      return -0.045 + traits.publicConflictComfort * 0.027
  }
}

export function liveTableDisruption(
  entries: readonly SocialEntry[],
  day: number,
  candidateId: string,
  voterId: string
) {
  let weight = 0
  for (const { day: heardDay, actorId, recipientId, liveTable } of entries) {
    if (heardDay !== day || actorId !== candidateId || !liveTable) continue
    if (liveTable.reaction === 'hostile')
      weight += liveTable.directed && recipientId === voterId ? 0.34 : 0.19
    if (liveTable.reaction === 'disruptive') weight += 0.14
    if (liveTable.reaction === 'reconciling' && recipientId === voterId)
      weight = Math.max(0, weight - 0.16)
  }
  if (!weight) return 0
  const traits = getCastlePersonality(voterId)
  return Math.min(0.65, weight) * (1.13 - traits.publicConflictComfort * 0.42)
}

export function liveTableArguments(run: Run): TableArgument[] {
  return run.social.flatMap(({ day, actorId, recipientId, liveTable }) => {
    if (day !== run.day || !liveTable?.directed) return []
    if (liveTable.reaction !== 'challenging' && liveTable.reaction !== 'supportive') return []
    return [
      {
        speakerId: actorId,
        targetId: recipientId,
        tone: 'careful',
        basis: 'impression',
        ...(liveTable.reaction === 'supportive' && { stance: 'defend' }),
      },
    ]
  })
}

function addTablePressure(
  day: number,
  social: SocialEntry[],
  actorId: string,
  targetId: string,
  tablePressure: TablePressure
): SocialEntry[] {
  if (
    actorId === targetId ||
    social.some(
      (entry) =>
        entry.kind === 'table-pressure' &&
        entry.day === day &&
        entry.actorId === actorId &&
        entry.recipientId === targetId &&
        entry.tablePressure === tablePressure
    )
  )
    return social
  return [
    ...social,
    {
      day,
      actorId,
      recipientId: targetId,
      kind: 'table-pressure',
      tablePressure,
    },
  ]
}

export function rememberTableSpeech(run: Run, argument: TableArgument): SocialEntry[] {
  const forceful = argument.tone === 'forceful'
  const pressure =
    argument.stance === 'question'
      ? forceful
        ? 'press'
        : 'question'
      : forceful
        ? 'campaign'
        : 'case'
  return addTablePressure(
    run.day,
    run.social,
    argument.speakerId,
    argument.targetId,
    argument.stance === 'defend' ? 'defense' : pressure
  )
}

export function rememberOpenBallot(
  run: Pick<Run, 'day'>,
  social: SocialEntry[],
  ballots: readonly Ballot[] | undefined
) {
  return (
    ballots?.reduce(
      (entries, { voterId, targetId }) =>
        addTablePressure(run.day, entries, voterId, targetId, 'ballot'),
      social
    ) ?? social
  )
}

export function publicTableMemory(
  entries: readonly SocialEntry[],
  speakerId: string,
  targetId: string,
  minDay = 1,
  maxDay = Number.POSITIVE_INFINITY
) {
  const byDay = new Map<number, number>()
  let repaired = 0
  let spoke = false
  let voted = false
  for (const entry of entries) {
    if (entry.day < minDay || entry.day > maxDay) continue
    if (
      entry.kind === 'table-pressure' &&
      entry.actorId === speakerId &&
      entry.recipientId === targetId &&
      entry.tablePressure
    ) {
      if (entry.tablePressure === 'defense') continue
      const pressure = TABLE_PRESSURE[entry.tablePressure]
      byDay.set(entry.day, Math.min(0.52, (byDay.get(entry.day) ?? 0) + pressure))
      spoke ||= entry.tablePressure !== 'question' && entry.tablePressure !== 'ballot'
      voted ||= entry.tablePressure === 'ballot'
    } else if (
      byDay.size > 0 &&
      entry.kind === 'mend-fences' &&
      entry.reaction === 'repaired' &&
      ((entry.actorId === speakerId && entry.recipientId === targetId) ||
        (entry.actorId === targetId && entry.recipientId === speakerId))
    ) {
      repaired += 0.12
    }
  }
  const total = [...byDay.values()].reduce((sum, pressure) => sum + pressure, 0)
  return { strain: Math.min(0.75, Math.max(0, total - repaired)), spoke, voted }
}

function tableAftermath(
  entries: readonly SocialEntry[],
  seed: number,
  day: number,
  speakerId: string,
  targetId: string
) {
  const { strain } = publicTableMemory(entries, speakerId, targetId, day - 1, day - 1)
  if (strain < TABLE_PRESSURE.press) return { strain, reaction: 'ignore' } as const
  const profile = getCastlePersonality(targetId)
  const roll = mulberry32(seed ^ hashId(`table-after:${day}:${speakerId}:${targetId}`))()
  const retaliate = 0.035 + profile.dramaSeeking * 0.11 + profile.riskTolerance * 0.025
  if (strain >= TABLE_PRESSURE.ballot && roll < retaliate)
    return { strain, reaction: 'revenge' } as const
  if (roll < 0.43 + profile.warmth * 0.36) return { strain, reaction: 'explain' } as const
  return { strain, reaction: 'distance' } as const
}

export function tableAftermathFor(
  run: Pick<Run, 'day' | 'humanId' | 'publicSeed' | 'social'>,
  guestId: string
) {
  return tableAftermath(run.social, run.publicSeed, run.day, run.humanId, guestId).reaction
}

/** Grudges move the guest's own judgement; they don't manufacture a clue or a public vote. */
export function tableRevengeWeight(
  entries: readonly SocialEntry[],
  seed: number,
  day: number,
  speakerId: string,
  targetId: string
) {
  const { reaction, strain } = tableAftermath(entries, seed, day, speakerId, targetId)
  return reaction === 'revenge' ? 0.22 + strain * 0.4 : 0
}
