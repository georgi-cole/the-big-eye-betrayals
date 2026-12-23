import type { LiveBallotMemory } from './betrayalsLiveBallots'
import { latestPact } from './social'
import type { Run, SocialEntry, viewFor } from './run'

type NameFor = (id: string) => string | undefined
type CastleView = ReturnType<typeof viewFor>

export function publicCastleChatFacts(run: Run, view: CastleView, name: NameFor) {
  const immune = view.seats.find(({ fullImmunity }) => fullImmunity)
  const banished = view.seats.find(({ id }) => id === run.lastTable?.banishedId)
  const publicShieldWinners = view.publicNightShieldWinnerIds.map(name).filter(Boolean)
  const revealed = banished?.exit?.revealedRole
  return [
    immune && `${name(immune.id)} has Full Immunity.`,
    banished &&
      `Day ${banished.exit?.day}: ${name(banished.id)} was banished${
        revealed ? ' and publicly revealed as ' + revealed : ''
      }.`,
    publicShieldWinners.length > 0 &&
      `Public Safety awards: ${publicShieldWinners.join(', ')} won Night Shields. Current holders may differ.`,
  ]
    .filter(Boolean)
    .join(' ')
}

export function sharedVotePactFacts(
  notes: SocialEntry[],
  memory: LiveBallotMemory,
  playerId: string,
  guestId: string,
  day: number,
  name: NameFor
) {
  const current = latestPact(notes, playerId, guestId, day)
  const currentTarget = current?.suspectId && name(current.suspectId)
  const last = memory.tables.at(-1)
  const settled = last && !last.blind && latestPact(notes, playerId, guestId, last.day)
  const result = settled && settled.pledgeResult
  const priorTarget = settled && settled.suspectId && name(settled.suspectId)
  return [
    currentTarget &&
      !current?.pledgeResult &&
      `You share a formal vote pact concerning ${currentTarget}${
        current?.witnessReportId ? ' if the witness speaks' : ''
      }. It is a commitment for the vote.`,
    priorTarget &&
      result === 'void' &&
      `Your Day ${last?.day} vote pact about ${priorTarget} was void. It cannot count as a broken promise.`,
    priorTarget &&
      result &&
      result !== 'void' &&
      settled &&
      `On the public Day ${last?.day} ballot, ${name(settled.actorId)} ${
        result.actor ? 'kept' : 'broke'
      } and ${name(settled.recipientId)} ${
        result.recipient ? 'kept' : 'broke'
      } the shared vote pact about ${priorTarget}.`,
  ]
    .filter(Boolean)
    .join(' ')
}
