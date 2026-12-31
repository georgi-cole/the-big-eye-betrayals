import { getById } from '../data/houseguests'
import { buildLiveBallotMemory } from './betrayalsLiveBallots'
import {
  currentSharedVotePact,
  publicCastleChatFacts,
  sharedShieldFact,
  sharedVotePactFacts,
  shieldFactContext,
} from './betrayalsLiveFacts'
import { introvertDay } from './castleRoles'
import { describeCastleRoleIntel } from './roleAi'
import { getCastleCharacter, getCastlePersonality } from './characterPersonality'
import { castleLiveVoice } from './castleLiveCharacter'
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
import { recordSocialWallet } from './socialResources'
import { isKnownConclaveTeammate, socialMoveKinds } from './social'
import type { BetrayalsLiveRoom } from './betrayalsLiveClient'

export function describeBetrayalsLiveSpeaker(
  guestId: string,
  locale: BetrayalsLiveRoom['locale'] = 'en'
): string {
  const character = getCastleCharacter(guestId)
  const profile = getById(guestId)
  const personality = getCastlePersonality(guestId)

  return [
    profile?.sex && `Gender for grammar: ${profile.sex}.`,
    castleLiveVoice(guestId, locale),
    character && `Voice: ${character.voice}. Values: ${character.values.join(' and ')}.`,
    character?.bio[locale === 'bg' ? 'bg' : 'en'],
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
  outcome: unknown,
  energyCost?: 1
): Run {
  if (
    !isCurrentCommand(run, token) ||
    !isLiveConnectionRequestId(requestId) ||
    !buildBetrayalsLivePrivateRoom(run, guestId, 'en')
  )
    return run

  const today = run.social.filter(
    (entry) =>
      entry.kind === 'live-conversation' && entry.day === run.day && entry.recipientId === guestId
  )
  const charged = energyCost === 1 ? chargeBetrayalsLiveReply(run, requestId) : run
  const affectsConnection =
    isLiveConnectionOutcome(outcome) &&
    today.length < liveConnectionDailyLimit &&
    !run.social.some((entry) => entry.liveConnection?.requestId === requestId)
  if (!affectsConnection) return charged

  return {
    ...charged,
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

export function chargeBetrayalsLiveReply(run: Run, requestId: string): Run {
  if (!isLiveConnectionRequestId(requestId)) return run
  const receipts = run.liveEnergyReceipts?.day === run.day ? run.liveEnergyReceipts.ids : []
  if (receipts.includes(requestId)) return run
  return {
    ...run,
    revision: run.revision + 1,
    socialWallets: recordSocialWallet(run, run.humanId, { energy: -1 }, 1),
    liveEnergyReceipts: { day: run.day, ids: [...receipts, requestId] },
  }
}

export function buildBetrayalsLivePrivateRoom(
  run: Run,
  guestId: string,
  locale: BetrayalsLiveRoom['locale']
): BetrayalsLiveRoom | null {
  const moves = socialMoveKinds(run)
  if (
    guestId === run.humanId ||
    !moves.length ||
    introvertDay(run, run.humanId) ||
    run.pendingChallengePrize ||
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
  const { bond, reliability } = relationship(notes, guest.id, human.id)
  const name = (id: string) => names.get(id)
  const ballotMemory = buildLiveBallotMemory(run, (id, original) => name(id) ?? original)
  const publicFacts = publicCastleChatFacts(run, view, name)
  const votingOpen =
    moves.includes('vote-plan') && !ballotMemory.tables.some(({ day }) => day === run.day)
  const pact = votingOpen ? currentSharedVotePact(run, notes, guest.id, name) : undefined
  const privateShield = sharedShieldFact(notes, human.id, guest.id, run.day)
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

  const roleNotes = notes
    .filter(
      ({ kind, day, roleIntel }) => kind === 'castle-role-intel' && day >= run.day - 2 && roleIntel
    )
    .slice(-3)
    .map(({ actorId, roleIntel }) =>
      describeCastleRoleIntel(
        roleIntel!,
        name(actorId) ?? actorId,
        (id) => name(id) ?? id,
        (source, params) =>
          source.replace(/\{(\w+)\}/g, (token, key: string) => String(params?.[key] ?? token))
      )
    )

  return {
    seasonId: run.id,
    day: run.day,
    activeGuests: active.length,
    room: 'private',
    scope: `private:${guest.id}`,
    ...((run.phase === 'cocktail' || run.phase === 'night') && { afterVote: true as const }),
    locale,
    speakers: [
      { id: guest.id, name: guestName, context: describeBetrayalsLiveSpeaker(guest.id, locale) },
    ],
    ballotMemory,
    castleFacts: {
      ...publicFacts.facts,
      privateShield,
      privateVote: { open: votingOpen, pact },
    },
    context: [
      `The player is ${human.name}. The current phase is ${run.phase}.`,
      publicFacts.context,
      sharedVotePactFacts(notes, ballotMemory, human.id, guest.id, name, pact),
      privateShield && shieldFactContext[privateShield],
      `Your connection with the player is ${bond >= 0.24 ? 'established' : bond > 0 ? 'warming up' : bond < 0 ? 'strained' : 'unproven'}.`,
      reliability < 0 && 'The player has broken commitments to you before.',
      reliability > 0 &&
        'The player has shown they can follow through on commitments. You remember that.',
      hasPersonalAlliance(notes, human.id, guest.id) && 'You share an active personal pact.',
      isKnownConclaveTeammate(run, guest.id) &&
        'You and the player know each other from the Conclave.',
      ...recentTopics,
      ...roleNotes,
      roleNotes.length > 0 &&
        'These are private claims shared between you and the player. Treat them as claims, not public evidence and do not invent further role knowledge.',
      `Guests still in the castle: ${active.map(({ id }) => names.get(id)).join(', ')}.`,
      'Opinions and allegations are uncertain. A conversation does not apply pacts, cast votes, transfer shields, or change game state.',
    ]
      .filter(Boolean)
      .join(' '),
  }
}
