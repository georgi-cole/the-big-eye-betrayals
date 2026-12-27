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
  privateShield?: 'has' | 'none' | 'gave' | 'received'
  privateVote?: { open: boolean; pact?: LiveVotePact }
}

export function publicCastleChatFacts(run: Run, view: CastleView, name: NameFor) {
  const immune = view.seats.find(({ fullImmunity }) => fullImmunity)
  const banished = view.seats.find(({ id }) => id === run.lastTable?.banishedId)
  const shieldWinners = view.publicNightShieldWinnerIds.flatMap((id) => name(id) ?? [])
  const revealed = banished?.exit?.revealedRole
  return {
    shieldWinners,
    context: [
      immune && `${name(immune.id)} has Full Immunity.`,
      banished &&
        `Day ${banished.exit?.day}: ${name(banished.id)} was banished${
          revealed ? ' and publicly revealed as ' + revealed : ''
        }.`,
      shieldWinners.length > 0 &&
        `Public Safety awards: ${shieldWinners.join(', ')} won Night Shields. Current holders may differ.`,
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
