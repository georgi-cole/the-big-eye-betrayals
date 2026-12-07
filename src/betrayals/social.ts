import { banishmentOpinion } from './banishmentOpinion.ts'
import {
  BETRAYER_SOCIAL_MOVES,
  eligibleBanishmentTargets,
  isCurrentCommand,
  knownTeammateIds,
  NIGHT_SHIELD_MOVES,
  nightShieldWinners,
} from './run.ts'
import type { Ballot, CommandToken, Phase, Run, SocialEntry, SocialReaction } from './run.ts'
import { activeConfrontation } from './betrayerConfrontation.ts'
import { applyDaySocialMove, DAY_SOCIAL_MOVES, recordBreakfast } from './dayFlow.ts'
import { caseReports } from './investigationEvidence.ts'
import { intendsToEnd } from './settlement.ts'
import { getSocialPersonality } from '../social/socialPersonalityBank.ts'
import { publicTableMemory } from './tableConsequences.ts'
import {
  firsthandShieldReports,
  isNightShieldMove,
  nightShieldWindowOpen,
  reactionToShieldClaim,
  reactionToShieldGift,
  shieldReplyFor,
  shieldTalkBlockedAfterGift,
} from './nightShields.ts'
import {
  argumentBasis,
  between,
  getSocialView,
  hasPersonalAlliance,
  hearArgument,
  rapport,
  relationship,
} from './perception.ts'

import {
  missingSocialResource,
  socialMoveCost,
  socialWalletFor,
  walletAfterSocialMove,
} from './socialResources.ts'

export { getSocialView, hasAlliance, rapport } from './perception.ts'

export function isKnownConclaveTeammate(run: Run, guestId: string): boolean {
  return (
    run.private.humanConclaveGuestIds?.includes(guestId) === true &&
    knownTeammateIds(run, run.humanId).includes(guestId) &&
    knownTeammateIds(run, guestId).includes(run.humanId)
  )
}

function isBetrayerSocialMove(kind: SocialEntry['kind']) {
  return BETRAYER_SOCIAL_MOVES.some((move) => move === kind)
}

export function betrayerSocialContacts(run: Run): string[] {
  return (run.private.humanConclaveGuestIds ?? []).filter((id) => isKnownConclaveTeammate(run, id))
}

export function isSpeculativeSocialMove(kind: SocialEntry['kind']): boolean {
  return (
    kind === 'question' ||
    kind === 'ask-about' ||
    kind === 'share-suspicion' ||
    kind === 'defend-guest'
  )
}

export function teammateSocialMoves(moves: readonly SocialEntry['kind'][]) {
  const practical = moves.filter((kind) => !isSpeculativeSocialMove(kind))
  return moves.includes('vote-plan') ? [...practical, ...BETRAYER_SOCIAL_MOVES] : practical
}

export function latestPublicCover(
  entries: readonly SocialEntry[],
  actorId: string,
  recipientId: string,
  day: number
) {
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index]
    if (
      entry.day === day &&
      entry.actorId === actorId &&
      entry.recipientId === recipientId &&
      entry.accepted &&
      (entry.kind === 'arrange-cover' ||
        entry.kind === 'keep-distance' ||
        (entry.kind === 'secret-meeting' && entry.meeting?.agenda === 'cover'))
    )
      return entry.kind === 'secret-meeting' ? 'arrange-cover' : entry.kind
  }
}

export type SocialMove = Omit<
  SocialEntry,
  'day' | 'accepted' | 'reaction' | 'pledgeResult' | 'shieldReply' | 'shieldPlan'
> & { offerVoteFor?: string }

const checkIn = ['rapport'] as const
const makePeace = ['rapport', 'mend-fences'] as const
const compareNotes = [...makePeace, 'question', 'ask-about'] as const
const discussSuspicions = [...compareNotes, 'share-suspicion', 'defend-guest'] as const
const prepareForTable = [...discussSuspicions, 'vote-plan'] as const
const personalPacts = ['alliance', 'end-pact'] as const
const talkBeforeVote = [...prepareForTable, ...personalPacts] as const
const phaseMoves: Record<Phase, readonly SocialEntry['kind'][]> = {
  'role-reveal': checkIn,
  dawn: [...discussSuspicions, ...personalPacts, 'debrief'],
  social: talkBeforeVote,
  immunity: talkBeforeVote,
  'after-immunity': talkBeforeVote,
  safety: talkBeforeVote,
  'shield-deals': talkBeforeVote,
  'round-table': [],
  'table-reveal': makePeace,
  cocktail: [...discussSuspicions, ...personalPacts, 'debrief'],
  night: [...makePeace, 'debrief'],
  'night-resolved': checkIn,
  'final-challenge': compareNotes,
  'final-banishment': compareNotes,
  'end-vote': [...compareNotes, 'ask-end'],
  settled: [],
}

export function socialMoveKinds(
  run: Pick<Run, 'phase' | 'result' | 'tableCount' | 'runoffIds' | 'lastTable'> &
    Partial<Pick<Run, 'private' | 'dayFlow' | 'immunityId' | 'humanId'>>
): readonly SocialEntry['kind'][] {
  if (run.result || run.phase === 'settled' || run.phase === 'round-table') return []
  if (run.tableCount || run.runoffIds) return makePeace
  const ordinary =
    run.phase === 'dawn' && run.dayFlow?.castleDay
      ? [...talkBeforeVote, 'debrief' as const]
      : phaseMoves[run.phase]
  const moves = nightShieldWindowOpen(run) ? [...ordinary, ...NIGHT_SHIELD_MOVES] : ordinary
  const available =
    run.lastTable?.blind === false ? moves : moves.filter((kind) => kind !== 'debrief')
  const flow = run.dayFlow
  if (!flow) return available
  if (
    (run.phase === 'safety' || (run.phase === 'social' && flow.castleDay)) &&
    !flow.safety &&
    run.humanId !== run.immunityId
  )
    return [...available, 'promise-shield', 'ask-to-cover']
  if (run.phase === 'shield-deals' && !flow.shields && nightShieldWindowOpen(run))
    return [...available, 'broker-shield']
  if (
    (run.phase === 'night' || run.phase === 'cocktail') &&
    !flow.night &&
    run.humanId &&
    !run.private?.betrayers.includes(run.humanId)
  )
    return [...available, 'arrange-breakfast', 'leave-account']
  return available
}

export function choosesSocialSubject(kind: SocialEntry['kind']): boolean {
  return (
    kind === 'vote-plan' ||
    kind === 'ask-about' ||
    kind === 'share-suspicion' ||
    kind === 'defend-guest' ||
    kind === 'plan-diversion' ||
    kind === 'shield-tip' ||
    kind === 'broker-shield'
  )
}

export function revisableSocialTopic(kind: SocialEntry['kind']): boolean {
  return kind === 'vote-plan' || kind === 'share-suspicion'
}

function topicAttempts(entries: readonly SocialEntry[], move: SocialMove, day: number) {
  return entries.filter(
    (entry) =>
      entry.day === day &&
      entry.kind === move.kind &&
      ((entry.actorId === move.actorId && entry.recipientId === move.recipientId) ||
        (move.kind === 'vote-plan' &&
          entry.accepted &&
          between(entry, move.actorId, move.recipientId)))
  )
}

export function discussedToday(
  entries: readonly SocialEntry[],
  move: SocialMove,
  day: number,
  limitRevisions = false
): boolean {
  if (limitRevisions && revisableSocialTopic(move.kind)) {
    const attempts = topicAttempts(entries, move, day)
    if (attempts.length >= 2) return true
    const [prior] = attempts
    if (!prior || move.suspectId === undefined || move.suspectId !== prior.suspectId) return false
    if (move.kind !== 'vote-plan' || prior.accepted !== false) return true
    // A guest can reconsider a refusal if the relationship is stronger now.
    const earlierTrust = rapport(
      entries.slice(0, entries.indexOf(prior)),
      move.recipientId,
      move.actorId
    )
    return rapport(entries, move.recipientId, move.actorId) < earlierTrust + 0.1
  }
  if (
    move.kind === 'rapport' ||
    move.kind === 'alliance' ||
    move.kind === 'vote-plan' ||
    move.kind === 'shield-gift'
  )
    return false
  return entries.some(
    (entry) =>
      entry.kind === move.kind &&
      entry.day === day &&
      entry.actorId === move.actorId &&
      entry.recipientId === move.recipientId &&
      (move.kind === 'plan-diversion' ||
        !choosesSocialSubject(move.kind) ||
        entry.suspectId === move.suspectId)
  )
}

export function latestPact(
  entries: readonly SocialEntry[],
  actorId: string,
  peerId: string,
  day: number
) {
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index]
    if (
      entry.kind === 'vote-plan' &&
      entry.accepted &&
      entry.day === day &&
      between(entry, actorId, peerId)
    )
      return entry
  }
}

export function settleVotePacts(run: Run, ballots: readonly Ballot[]): SocialEntry[] {
  const received = new Map(ballots.map(({ voterId, targetId }) => [voterId, targetId]))
  const openTable: Run = { ...run, phase: 'round-table', runoffIds: undefined }
  return run.social.map((entry) => {
    const { actorId, recipientId, suspectId } = entry
    if (
      entry.kind !== 'vote-plan' ||
      !entry.accepted ||
      entry.day !== run.day ||
      entry.pledgeResult ||
      entry !== latestPact(run.social, actorId, recipientId, run.day)
    )
      return entry
    const valid = (id: string) =>
      received.has(id) && eligibleBanishmentTargets(openTable, id).includes(suspectId ?? '')
    return {
      ...entry,
      pledgeResult:
        valid(actorId) &&
        valid(recipientId) &&
        (!entry.witnessReportId ||
          run.tableArguments?.some(
            ({ investigation }) =>
              investigation?.witness && investigation.reportId === entry.witnessReportId
          ))
          ? {
              actor: received.get(actorId) === suspectId,
              recipient: received.get(recipientId) === suspectId,
            }
          : 'void',
    }
  })
}

export function hasSocialStrain(entries: readonly SocialEntry[], actorId: string, peerId: string) {
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index]
    if (!between(entry, actorId, peerId)) continue
    const result = entry.pledgeResult
    if (
      result &&
      result !== 'void' &&
      !(entry.actorId === peerId ? result.actor : result.recipient)
    )
      return true
    if (
      entry.kind === 'table-pressure' &&
      entry.tablePressure !== 'question' &&
      entry.tablePressure !== 'defense'
    )
      return true
    if (entry.reaction === 'backfired' || entry.reaction === 'repaired') {
      return entry.reaction === 'backfired'
    }
  }
  return false
}

function responseToMove(
  run: Run,
  move: SocialMove,
  revising: boolean,
  offeredTopic: boolean
): SocialReaction | undefined {
  const { actorId, kind, recipientId, suspectId } = move
  if (
    !['ask-about', 'share-suspicion', 'defend-guest', 'mend-fences', 'debrief', 'ask-end'].includes(
      kind
    )
  )
    return
  const trust = rapport(run.social, recipientId, actorId)
  const subjectTrust = suspectId ? rapport(run.social, recipientId, suspectId) : 0
  const previousVote = run.lastTable?.blind === false ? run.lastTable : undefined
  const votes = suspectId ? (previousVote?.tally[suspectId] ?? 0) : 0
  switch (kind) {
    case 'ask-about':
      if (!offeredTopic && trust < 0.12) return 'held-back'
      if (subjectTrust >= 0.24) return 'trusts'
      return votes >= 2 ? 'wary' : 'uncertain'
    case 'share-suspicion':
    case 'defend-guest': {
      if (!suspectId) return 'unmoved'
      const defending = kind === 'defend-guest'
      const basis = argumentBasis(run, getSocialView(run, actorId), actorId, suspectId)
      const effect = hearArgument(run, recipientId, {
        speakerId: actorId,
        targetId: suspectId,
        tone: 'careful',
        stance: defending ? 'defend' : undefined,
        basis,
      })
      const doubt = revising ? (basis === 'impression' ? 0.08 : 0.03) : 0
      if (!defending && subjectTrust - trust >= 0.23 && effect - doubt < 0.07) return 'backfired'
      return Math.abs(effect) - doubt >= 0.11 ? 'landed' : 'unmoved'
    }
    case 'mend-fences': {
      const history = run.social.some(
        (entry) => entry.kind === 'rapport' && between(entry, actorId, recipientId)
      )
      const tableStrain =
        publicTableMemory(run.social, actorId, recipientId).strain +
        publicTableMemory(run.social, recipientId, actorId).strain
      const openToRepair =
        tableStrain >= 0.13 && getSocialPersonality(recipientId).forgiveness >= 0.45
      return history || trust > 0 || openToRepair ? 'repaired' : 'held-back'
    }
    case 'debrief':
      if (!offeredTopic && trust < 0.12) return 'held-back'
      return previousVote?.tiedByDraw ? 'wary' : 'landed'
    case 'ask-end':
      if (trust < 0.24) return 'held-back'
      return intendsToEnd(run, recipientId) ? 'end' : 'banish'
  }
}

export function applySocialMove(
  run: Run,
  token: CommandToken,
  move: SocialMove,
  replying: boolean | 'offered-topic' = false
): Run {
  if (
    (!replying && introvertDay(run, move.actorId)) ||
    (!isBetrayerSocialMove(move.kind) && !socialMoveKinds(run).includes(move.kind)) ||
    !isCurrentCommand(run, token) ||
    run.presentation?.length
  )
    return run

  const active = new Set(run.seats.filter(({ exit }) => !exit).map(({ id }) => id))
  if (
    move.actorId === move.recipientId ||
    !active.has(move.actorId) ||
    !active.has(move.recipientId)
  )
    return run
  if (
    (choosesSocialSubject(move.kind) || move.kind === 'question') &&
    (!move.suspectId ||
      !active.has(move.suspectId) ||
      (move.suspectId === move.actorId && move.kind !== 'broker-shield') ||
      move.suspectId === move.recipientId)
  )
    return run
  if (
    move.kind === 'vote-plan' &&
    !eligibleBanishmentTargets(run, move.recipientId).includes(move.suspectId ?? '')
  )
    return run

  const { actorId, recipientId, kind, suspectId } = move
  const teammate =
    actorId === run.humanId ? recipientId : recipientId === run.humanId ? actorId : undefined
  const knownTeammate = teammate !== undefined && isKnownConclaveTeammate(run, teammate)
  if (knownTeammate && isSpeculativeSocialMove(kind)) return run
  if (isBetrayerSocialMove(kind)) {
    if (actorId !== run.humanId || !knownTeammate || !socialMoveKinds(run).includes('vote-plan'))
      return run
    if (
      kind === 'plan-diversion' &&
      (!suspectId ||
        isKnownConclaveTeammate(run, suspectId) ||
        !eligibleBanishmentTargets(run, actorId).includes(suspectId))
    )
      return run
  }
  const { social, day } = run
  if (kind === 'mend-fences' && !hasSocialStrain(social, actorId, recipientId)) return run
  const cost = socialMoveCost(kind, run.options.realityMode)
  if (missingSocialResource(socialWalletFor(run, actorId), cost)) return run
  if (DAY_SOCIAL_MOVES.some((dayMove) => dayMove === kind)) return applyDaySocialMove(run, move)
  if (
    move.witnessReportId &&
    (kind !== 'vote-plan' ||
      actorId !== run.humanId ||
      !caseReports(run, suspectId).some(
        ({ report, witnessAsked, witness }) =>
          report.id === move.witnessReportId &&
          witness &&
          (witnessAsked?.accepted || witnessAsked?.shield === 'pending')
      ))
  )
    return run
  if (
    discussedToday(social, move, day, actorId === run.humanId) ||
    shieldTalkBlockedAfterGift(social, move, day) ||
    (kind === 'mend-fences' && !hasSocialStrain(social, actorId, recipientId)) ||
    (kind === 'alliance' && hasPersonalAlliance(social, actorId, recipientId)) ||
    (kind === 'end-pact' && !hasPersonalAlliance(social, actorId, recipientId)) ||
    (kind === 'vote-plan' && latestPact(social, actorId, recipientId, day)?.suspectId === suspectId)
  )
    return run

  const revising =
    actorId === run.humanId &&
    revisableSocialTopic(kind) &&
    topicAttempts(social, move, day).length > 0
  const entry: SocialEntry = {
    actorId,
    recipientId,
    kind,
    day,
  }
  if (choosesSocialSubject(kind) || kind === 'question') {
    entry.suspectId = suspectId
  }
  if (kind === 'question' && actorId === run.humanId) {
    const opinion = banishmentOpinion(run, recipientId, eligibleBanishmentTargets(run, actorId))
    if (opinion?.suspectId === suspectId) entry.voteOpinion = opinion?.voteOpinion
  }
  if (kind === 'debrief' && run.lastTable?.blind === false) {
    entry.suspectId = run.lastTable.revealedBallots?.find(
      ({ voterId }) => voterId === recipientId
    )?.targetId
  }
  if (kind === 'shield-gift') {
    const owners = run.private.nightShieldIds
    const slot = owners.indexOf(actorId)
    if (slot === -1) return run
    const reaction = reactionToShieldGift(run, entry)
    if (reaction) entry.reaction = reaction
    return {
      ...run,
      revision: run.revision + 1,
      private: {
        ...run.private,
        nightShieldAwardIds: nightShieldWinners(run).slice(),
        nightShieldIds: owners.map((id, index) => (index === slot ? recipientId : id)),
      },
      social: [...social, entry],
    }
  }
  if (kind === 'ask-shield') {
    if (recipientId === run.humanId) return run
    entry.shieldReply = shieldReplyFor(run, recipientId, actorId)
  }
  if (kind === 'shield-tip') {
    const report = firsthandShieldReports(social, actorId, day).get(suspectId ?? '')
    if (!report) return run
    entry.shieldReply = report.claim
    if (
      report.changedStory ||
      (!report.witnessedGift && rapport(social, actorId, suspectId ?? '') < 0.16)
    ) {
      entry.reaction = 'uncertain'
    }
  }
  if (kind === 'vote-plan' || kind === 'alliance') {
    const trust = rapport(social, recipientId, actorId)
    const protectingAlly = Boolean(
      kind === 'vote-plan' && suspectId && rapport(social, recipientId, suspectId) > trust + 0.22
    )
    const changingPact = revising && latestPact(social, actorId, recipientId, day) !== undefined
    entry.accepted = trust >= (changingPact ? 0.22 : 0.12) && !protectingAlly
    if (kind === 'vote-plan') {
      entry.witnessReportId = move.witnessReportId
      if (revising && !entry.accepted) entry.reaction = protectingAlly ? 'backfired' : 'held-back'
    }
  }
  if (isBetrayerSocialMove(kind)) {
    const { bond, reliability } = relationship(social, recipientId, actorId)
    const protectingAlly = Boolean(
      suspectId &&
      rapport(social, recipientId, suspectId) > 0.3 + rapport(social, recipientId, actorId)
    )
    const brokenDeal =
      kind !== 'keep-distance' && activeConfrontation(run, recipientId)?.outcome === 'retaliates'
    entry.accepted =
      !brokenDeal &&
      bond + reliability >= (kind === 'arrange-cover' ? -0.08 : -0.3) &&
      !protectingAlly
  }
  const reaction = isNightShieldMove(kind)
    ? reactionToShieldClaim(run, entry)
    : responseToMove(run, move, revising, replying === 'offered-topic')
  if (reaction) entry.reaction = reaction

  const next = {
    ...run,
    revision: run.revision + 1,
    social: [...social, entry],
    socialWallets: walletAfterSocialMove(run, entry, cost),
  }
  return run.phase === 'dawn' && kind === 'rapport' && actorId === run.humanId
    ? recordBreakfast(next, recipientId)
    : next
}
import { introvertDay } from './castleRoles.ts'
