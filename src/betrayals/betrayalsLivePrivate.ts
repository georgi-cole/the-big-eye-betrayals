import { getById } from '../data/houseguests'
import { buildLiveBallotMemory } from './betrayalsLiveBallots'
import { introvertDay } from './castleRoles'
import { getCastleCharacter, getCastlePersonality } from './characterPersonality'
import { betrayalsCastNames } from './localization/castNamesBg'
import { between, getSocialView, hasPersonalAlliance, relationship } from './perception'
import {
  isCurrentCommand,
  isLiveConnectionOutcome,
  isLiveConnectionRequestId,
  liveConnectionDailyLimit,
  viewFor,
  type CommandToken,
  type Run,
} from './run'
import { isKnownConclaveTeammate, latestPact, socialMoveKinds } from './social'
import type { BetrayalsLiveRoom } from './betrayalsLiveClient'

export function describeBetrayalsLiveSpeaker(guestId: string): string {
  const character = getCastleCharacter(guestId)
  const profile = getById(guestId)
  const personality = getCastlePersonality(guestId)

  return [
    profile?.sex && `Gender for grammar: ${profile.sex}.`,
    character?.bio.en,
    character && `Voice: ${character.voice}. Values: ${character.values.join(' and ')}.`,
    `Speech is ${personality.warmth >= 0.6 ? 'warm' : 'reserved'} and ${
      personality.assertiveness >= 0.6 ? 'direct' : 'measured'
    }.`,
  ]
    .filter(Boolean)
    .join(' ')
}

export function recordBetrayalsLiveConnection(
  run: Run,
  token: CommandToken,
  guestId: string,
  requestId: string,
  outcome: unknown
): Run {
  if (
    !isCurrentCommand(run, token) ||
    !isLiveConnectionRequestId(requestId) ||
    !isLiveConnectionOutcome(outcome) ||
    !buildBetrayalsLivePrivateRoom(run, guestId, 'en') ||
    run.social.some((entry) => entry.liveConnection?.requestId === requestId)
  )
    return run

  const today = run.social.filter(
    (entry) =>
      entry.kind === 'live-conversation' && entry.day === run.day && entry.recipientId === guestId
  )
  if (today.length >= liveConnectionDailyLimit) return run

  return {
    ...run,
    revision: run.revision + 1,
    social: [
      ...run.social,
      {
        day: run.day,
        actorId: run.humanId,
        recipientId: guestId,
        kind: 'live-conversation',
        liveConnection: { requestId, outcome },
      },
    ],
  }
}

export function buildBetrayalsLivePrivateRoom(
  run: Run,
  guestId: string,
  locale: BetrayalsLiveRoom['locale']
): BetrayalsLiveRoom | null {
  if (
    guestId === run.humanId ||
    !socialMoveKinds(run).length ||
    introvertDay(run, run.humanId) ||
    run.presentation?.length ||
    run.pendingAdBreak
  )
    return null

  const view = viewFor(run, run.humanId)
  const active = view.seats.filter(({ exit }) => !exit)
  const human = active.find(({ id }) => id === run.humanId)
  const guest = active.find(({ id }) => id === guestId)
  if (!human || !guest) return null

  const localizedNames = locale === 'bg' && betrayalsCastNames(view.seats, human.id).byId
  const names = new Map(
    view.seats.map(({ id, name }) => [id, (localizedNames && localizedNames.get(id)) || name])
  )
  const guestName = names.get(guest.id) ?? guest.name
  const notes = getSocialView(run, human.id).filter((entry) => between(entry, human.id, guest.id))
  const pact = latestPact(notes, human.id, guest.id, run.day)
  const pledge = pact?.suspectId && names.get(pact.suspectId)
  const { bond, reliability } = relationship(notes, guest.id, human.id)
  const immunity = active.find(({ fullImmunity }) => fullImmunity)
  const previousBanishment =
    run.lastTable && view.seats.find(({ id }) => id === run.lastTable?.banishedId)
  const recentTopics = notes
    .filter(
      ({ day, kind }) =>
        day >= run.day - 1 &&
        (kind === 'ask-about' || kind === 'share-suspicion' || kind === 'defend-guest')
    )
    .slice(-3)
    .flatMap(({ actorId, kind, suspectId }) => {
      const subject = suspectId && names.get(suspectId)
      if (!subject) return []
      const speaker = names.get(actorId)
      if (kind === 'share-suspicion') return [`${speaker} voiced suspicions about ${subject}.`]
      if (kind === 'defend-guest') return [`${speaker} defended ${subject}.`]
      return [`${speaker} asked for an opinion on ${subject}.`]
    })

  return {
    seasonId: run.id,
    day: run.day,
    room: 'private',
    scope: `private:${guest.id}`,
    ...((run.phase === 'cocktail' || run.phase === 'night') && { afterVote: true as const }),
    locale,
    speakers: [{ id: guest.id, name: guestName, context: describeBetrayalsLiveSpeaker(guest.id) }],
    ballotMemory: buildLiveBallotMemory(run, (id, name) => names.get(id) ?? name),
    context: [
      `The player is ${human.name}. The current phase is ${run.phase}.`,
      `Guests still in the castle: ${active.map(({ id }) => names.get(id)).join(', ')}.`,
      immunity && `${names.get(immunity.id)} has Full Immunity.`,
      previousBanishment?.exit &&
        `${names.get(previousBanishment.id)} was banished${
          previousBanishment.exit.revealedRole
            ? ` and publicly revealed as ${previousBanishment.exit.revealedRole}`
            : ''
        }.`,
      `Your connection with the player is ${bond >= 0.24 ? 'established' : bond > 0 ? 'warming up' : bond < 0 ? 'strained' : 'unproven'}.`,
      reliability < 0 && 'The player has broken commitments to you before.',
      hasPersonalAlliance(notes, human.id, guest.id) && 'You share an active personal pact.',
      isKnownConclaveTeammate(run, guest.id) &&
        'You and the player know each other from the Conclave.',
      pledge &&
        `You share a formal vote pact concerning ${pledge}${pact?.witnessReportId ? ' if the witness speaks' : ''}.`,
      ...recentTopics,
      'Opinions and allegations are uncertain. A conversation does not apply pacts, cast votes, transfer shields, or change game state.',
    ]
      .filter(Boolean)
      .join(' '),
  }
}
