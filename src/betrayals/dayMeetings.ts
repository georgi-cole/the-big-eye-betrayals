import type { Phase, Run, SocialEntry } from './run.ts'
import { eligibleBanishmentTargets, hashId } from './run.ts'
import { getCastlePersonality } from './characterPersonality.ts'
import { mulberry32 } from '../store/rng.ts'
import { activeConfrontation } from './betrayerConfrontation.ts'
import { getSocialView, relationship } from './perception.ts'
import { betrayerSocialContacts } from './social.ts'

export const SECRET_MEETING_AGENDAS = ['banish', 'warn', 'cover', 'night', 'cut-loose'] as const
export type SecretMeetingAgenda = (typeof SECRET_MEETING_AGENDAS)[number]

export type DayMeeting = {
  id: string
  participantIds: string[]
  agenda?: SecretMeetingAgenda
  phase?: Phase
}

export function isSecretMeetingAgenda(value: unknown): value is SecretMeetingAgenda {
  return SECRET_MEETING_AGENDAS.some((agenda) => agenda === value)
}

export const CONCLAVE_VOTE_PLANS_PER_DAY = 2

export function isConclaveVoteAgenda(agenda: SecretMeetingAgenda | undefined) {
  return agenda === 'banish' || agenda === 'cut-loose'
}

export function conclaveMeetingHistory(
  entries: readonly SocialEntry[],
  actorId: string,
  day: number
) {
  const usedAgendas = new Set<SecretMeetingAgenda>()
  const votePlans = new Map<string, string>()
  for (const entry of entries) {
    const { meeting, suspectId } = entry
    if (
      entry.kind !== 'secret-meeting' ||
      entry.actorId !== actorId ||
      entry.day !== day ||
      !meeting?.agenda
    )
      continue
    usedAgendas.add(meeting.agenda)
    if (isConclaveVoteAgenda(meeting.agenda) && suspectId) votePlans.set(meeting.id, suspectId)
  }
  const latestVotePlan = [...votePlans].at(-1)
  return { usedAgendas, votePlans, latestVotePlan }
}

export function conclaveVotePlanOpen(
  history: ReturnType<typeof conclaveMeetingHistory>,
  eligibleIds: readonly string[]
) {
  const targetId = history.latestVotePlan?.[1]
  const replacement = targetId !== undefined && !eligibleIds.includes(targetId)
  return history.votePlans.size < CONCLAVE_VOTE_PLANS_PER_DAY + Number(replacement)
}

export function meetingDayRoll(run: Run, listenerId: string, subject: string) {
  return mulberry32(run.publicSeed ^ hashId(`${run.day}:meeting:${listenerId}:${subject}`))()
}

function visiblePressure(run: Run, id: string) {
  return (
    (run.lastTable?.blind === false && (run.lastTable.tally[id] ?? 0) > 0) ||
    getSocialView(run, run.humanId).some(
      ({ day, kind, suspectId }) =>
        day >= run.day - 1 &&
        suspectId === id &&
        (kind === 'question' || kind === 'share-suspicion' || kind === 'vote-plan')
    )
  )
}

export function secretMeetingEntries(
  run: Run,
  agenda: SecretMeetingAgenda,
  subjectId?: string,
  participants?: readonly string[]
): SocialEntry[] {
  const actorId = run.humanId
  const known = betrayerSocialContacts(run)
  const invited = known.filter((id) => !participants || participants.includes(id))
  if (agenda === 'cut-loose' && (!subjectId || !invited.includes(subjectId))) return []
  if (agenda === 'banish' && (!subjectId || known.includes(subjectId))) return []
  if (agenda !== 'cut-loose' && agenda !== 'banish' && subjectId) return []
  const guests = invited.filter((id) => id !== subjectId)
  if (!guests.length) return []

  const meeting: DayMeeting = {
    id: `meeting:${run.revision}`,
    participantIds: [actorId, ...guests],
    agenda,
  }
  return guests.map((recipientId) => {
    const entry: SocialEntry = {
      day: run.day,
      kind: 'secret-meeting',
      actorId,
      recipientId,
      meeting,
    }
    const { bond, reliability } = relationship(run.social, recipientId, actorId)
    if (agenda === 'warn') {
      entry.suspectId = visiblePressure(run, recipientId) ? recipientId : undefined
      entry.reaction = entry.suspectId ? 'landed' : 'held-back'
    } else if (agenda === 'night') {
      const outsiders = eligibleBanishmentTargets(run, actorId).filter((id) => !known.includes(id))
      if (bond + reliability > -0.15) {
        entry.suspectId = outsiders
          .map((id) => ({
            id,
            value:
              -relationship(run.social, recipientId, id).bond +
              meetingDayRoll(run, recipientId, id) * 0.35,
          }))
          .sort((a, b) => b.value - a.value)[0]?.id
      }
    } else {
      entry.suspectId = subjectId
      const { riskTolerance } = getCastlePersonality(recipientId)
      const roll = meetingDayRoll(run, recipientId, agenda + (subjectId ?? ''))
      const targetBond = subjectId ? relationship(run.social, recipientId, subjectId).bond : 0
      const score =
        0.48 + (bond + reliability) * 0.55 + riskTolerance * 0.18 - Math.max(0, targetBond)
      entry.accepted =
        activeConfrontation(run, recipientId)?.outcome !== 'retaliates' && score >= roll
    }
    return entry
  })
}

export function secretMeetingReply(entry: Pick<SocialEntry, 'meeting' | 'suspectId' | 'accepted'>) {
  switch (entry.meeting?.agenda) {
    case 'warn':
      return entry.suspectId
        ? '{person} hears your warning and will think about how to respond in public.'
        : '{person} asks you to bring them a specific conversation or vote if their name comes up.'
    case 'night':
      return entry.suspectId
        ? '{person} would bring up {subject} at the Conclave.'
        : '{person} will wait until the Conclave before floating a name.'
    case 'cover':
      return entry.accepted
        ? '{person} will look for a natural moment to speak up for you.'
        : '{person} thinks stepping in would make both of you look worse.'
    case 'banish':
      return entry.accepted
        ? '{person} will look for a reason to vote for {subject} that stands on its own.'
        : '{person} thinks targeting {subject} together would draw too much attention.'
    case 'cut-loose':
      return entry.accepted
        ? '{person} is open to making a public case against {subject} if the discussion turns.'
        : '{person} is unwilling to turn on {subject} right now.'
    default:
      return '{person} spoke with you in private.'
  }
}
