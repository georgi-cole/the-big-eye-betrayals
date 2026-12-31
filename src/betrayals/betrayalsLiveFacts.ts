import type { LiveBallotMemory } from './betrayalsLiveBallots'
import { firsthandShieldReports, gaveNightShieldToday } from './nightShields'
import { latestPact } from './social'
import { eligibleBanishmentTargets, type Run, type SocialEntry, type viewFor } from './run'

type NameFor = (id: string) => string | undefined
type CastleView = ReturnType<typeof viewFor>
type LiveVotePact = {
  target: string
  status: 'agreed' | 'conditional' | 'immune' | 'ineligible'
}

export type LiveCastleFacts = {
  shieldWinners: string[]
  immunityWinner?: string
  safetyFinished?: true
  banished?: { name: string; day: number; role?: 'loyal' | 'betrayer' }
  dawn?: { day: number; departed?: string }
  privateShield?: 'has' | 'none' | 'gave' | 'received'
  privateVote?: { open: boolean; pact?: LiveVotePact }
}

export function publicCastleChatFacts(run: Run, view: CastleView, name: NameFor) {
  // Only announcements and public exits belong in the shared room. The rewarded
  // Safety reveal is a player-only view, and shield transfers remain private.
  const immune = view.seats.find(({ fullImmunity }) => fullImmunity)
  const immunityWinner =
    immune && run.pendingChallengePrize?.phase !== 'immunity' ? name(immune.id) : undefined
  const safetyFinished =
    run.private.safetyStandings?.day === run.day &&
    run.pendingChallengePrize?.phase !== 'safety' &&
    !run.presentation?.includes('safety-results')
  const shieldWinners = safetyFinished
    ? view.publicNightShieldWinnerIds.flatMap((id) => name(id) ?? [])
    : []
  const seat = view.seats.find(({ id }) => id === run.lastTable?.banishedId)
  const banishedName = seat && name(seat.id)
  const banished =
    seat?.exit?.cause === 'banished' && banishedName
      ? {
          name: banishedName,
          day: seat.exit.day,
          role: run.lastTable?.blind ? undefined : seat.exit.revealedRole,
        }
      : undefined
  const dawn =
    run.lastDawn?.day === run.day
      ? {
          day: run.lastDawn.day,
          departed: run.lastDawn.eliminatedId ? name(run.lastDawn.eliminatedId) : undefined,
        }
      : undefined
  const facts: LiveCastleFacts = {
    shieldWinners,
    immunityWinner,
    ...(safetyFinished && { safetyFinished: true as const }),
    banished,
    dawn,
  }
  return {
    facts,
    context: [
      immunityWinner &&
        `${immunityWinner} has Full Immunity and cannot receive a banishment vote today.`,
      safetyFinished &&
        (shieldWinners.length
          ? `Public Safety awards: ${shieldWinners.join(', ')} won Night Shields. Current holders may differ.`
          : 'Safety has finished. The winners were not publicly announced.'),
      banished &&
        `Day ${banished.day}: ${banished.name} was banished${
          banished.role ? ' and publicly revealed as ' + banished.role : ''
        }.`,
      dawn &&
        (dawn.departed
          ? `Day ${dawn.day}: ${dawn.departed} did not return at Dawn.`
          : `Day ${dawn.day}: nobody was lost overnight.`),
    ]
      .filter(Boolean)
      .join(' '),
  }
}

export function currentSharedVotePact(
  run: Run,
  notes: SocialEntry[],
  guestId: string,
  name: NameFor
): LiveVotePact | undefined {
  const pact = latestPact(notes, run.humanId, guestId, run.day)
  if (!pact?.suspectId || pact.pledgeResult) return
  const id = pact.suspectId
  const target = name(id)
  if (!target) return
  if (id === run.immunityId) return { target, status: 'immune' }
  if (
    !eligibleBanishmentTargets(run, guestId).includes(id) ||
    !eligibleBanishmentTargets(run, run.humanId).includes(id)
  ) {
    return { target, status: 'ineligible' }
  }
  return { target, status: pact.witnessReportId ? 'conditional' : 'agreed' }
}

export function sharedShieldFact(
  notes: SocialEntry[],
  playerId: string,
  guestId: string,
  day: number
): LiveCastleFacts['privateShield'] {
  const report = firsthandShieldReports(notes, playerId, day).get(guestId)
  if (report?.witnessedGift) return 'received'
  return report?.claim ?? (gaveNightShieldToday(notes, guestId, playerId, day) ? 'gave' : undefined)
}

export const shieldFactContext = {
  has: 'You privately claimed to have a Night Shield today. That was a claim.',
  none: 'You privately claimed to have no Night Shield today. That was a claim.',
  gave: 'You handed the player a Night Shield today. The handoff does not establish current holdings.',
  received:
    'The player handed you a Night Shield today. The handoff does not establish current holdings.',
}

export function sharedVotePactFacts(
  notes: SocialEntry[],
  memory: LiveBallotMemory,
  playerId: string,
  guestId: string,
  name: NameFor,
  pact: LiveVotePact | undefined
) {
  const current =
    pact &&
    {
      agreed: `You share a formal vote pact concerning ${pact.target}. It is a commitment for the vote.`,
      conditional: `You share a conditional vote pact concerning ${pact.target}. It only applies if the witness speaks.`,
      immune: `Your earlier vote pact concerned ${pact.target}, who now has Full Immunity. That target is no longer eligible.`,
      ineligible: `Your earlier vote pact concerned ${pact.target}, who is no longer eligible. The pact cannot apply.`,
    }[pact.status]
  const last = memory.tables.at(-1)
  const settled = last && !last.blind && latestPact(notes, playerId, guestId, last.day)
  const result = settled && settled.pledgeResult
  const priorTarget = settled && settled.suspectId && name(settled.suspectId)
  return [
    current,
    priorTarget &&
      result === 'void' &&
      `Your Day ${last?.day} vote pact about ${priorTarget} was void. It cannot count as a broken promise.`,
    priorTarget &&
      result &&
      result !== 'void' &&
      settled &&
      `When the public Day ${last?.day} vote pact was settled, ${name(settled.actorId)} ${
        result.actor ? 'kept' : 'broke'
      } and ${name(settled.recipientId)} ${
        result.recipient ? 'kept' : 'broke'
      } the shared vote pact about ${priorTarget}.`,
  ]
    .filter(Boolean)
    .join(' ')
}
