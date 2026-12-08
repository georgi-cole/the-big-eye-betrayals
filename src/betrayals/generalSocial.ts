import { eligibleBanishmentTargets, hashId, isCurrentCommand } from './run.ts'
import {
  conclaveMeetingHistory,
  conclaveVotePlanOpen,
  isConclaveVoteAgenda,
  isSecretMeetingAgenda,
  secretMeetingEntries,
  type DayMeeting,
  type SecretMeetingAgenda,
} from './dayMeetings.ts'
import type { CastleAlliance, CommandToken, Phase, Run, SocialEntry } from './run.ts'
import { mulberry32, seededPick } from '../store/rng.ts'
import { ALLIANCE_LIMITS } from '../social/reality/allianceIdentity.ts'
import {
  activeCastleAlliances,
  canManageCastleAlliance,
  type CastleAllianceChange,
} from './allianceRecords.ts'
import {
  allianceConsultationRead,
  alliancePitchReply,
  allianceTalkingPoint,
  allianceVoteWindow,
  findAllianceCompromise,
} from './allianceConsultation.ts'
import { addIntelReport, isVoteClaim } from './investigationRecords.ts'
import { isKnownConclaveTeammate } from './social.ts'
import { hasPersonalAlliance, rapport } from './perception.ts'
import {
  missingSocialResource,
  socialMoveCost,
  socialWalletFor,
  walletAfterSocialMove,
} from './socialResources.ts'

export const GENERAL_SOCIAL_MOVES = [
  'group-chat',
  'lay-low',
  'explore-castle',
  'eavesdrop',
  'found-alliance',
  'consult-alliance',
  'sway-alliance',
  'secret-meeting',
] as const
export type GeneralSocialMove = (typeof GENERAL_SOCIAL_MOVES)[number]
export type AllianceMoveDetails = {
  allianceId?: string
  subjectId?: string
  agenda?: SecretMeetingAgenda
}
export const MIN_CHAT_GUESTS = 2
export const MAX_CHAT_GUESTS = 4

export function isGeneralSocialMove(kind: string): kind is GeneralSocialMove {
  return GENERAL_SOCIAL_MOVES.some((move) => move === kind)
}

export function generalSocialOpen(
  run: Pick<Run, 'phase' | 'result' | 'tableCount' | 'runoffIds'>
): boolean {
  return (
    !run.result &&
    !run.tableCount &&
    !run.runoffIds &&
    ['dawn', 'social', 'immunity', 'after-immunity', 'safety', 'shield-deals', 'cocktail'].includes(
      run.phase
    )
  )
}

export function generalSocialMoveLimit(
  entries: readonly SocialEntry[],
  actorId: string,
  day: number,
  phase: Phase,
  kind: GeneralSocialMove
): 'Already used today.' | 'Already used this phase.' | undefined {
  if (kind === 'secret-meeting' || kind === 'found-alliance') return
  const used = entries.some(
    (entry) =>
      entry.day === day &&
      entry.actorId === actorId &&
      entry.kind === kind &&
      (kind !== 'consult-alliance' || entry.meeting?.phase === phase)
  )
  if (used) return kind === 'consult-alliance' ? 'Already used this phase.' : 'Already used today.'
}

export function consultableAlliances(
  entries: readonly SocialEntry[],
  actorId: string,
  activeIds: readonly string[]
): CastleAlliance[] {
  const groups = activeCastleAlliances(entries, new Set(activeIds)).filter(
    ({ memberIds, conclave }) => !conclave && memberIds.includes(actorId)
  )
  return [
    ...groups,
    ...activeIds
      .filter((id) => hasPersonalAlliance(entries, actorId, id))
      .map((id) => ({ id: `pact:${id}`, name: '', memberIds: [actorId, id], leaderId: actorId })),
  ]
}

function inviteDeclined(run: Run, memberIds: string[], guest: string, host: string) {
  const trustHost = rapport(run.social, guest, host)
  const peers = memberIds.filter((member) => member !== host && member !== guest)
  const likesGroup = peers.length
    ? peers.reduce((sum, peer) => sum + rapport(run.social, guest, peer), 0) / peers.length
    : 0
  const votedAgainstGroup =
    run.lastTable?.blind === false &&
    run.lastTable.revealedBallots?.some(
      ({ voterId, targetId }) => voterId === guest && memberIds.includes(targetId)
    )
  return trustHost < 0.12 || (votedAgainstGroup && trustHost + likesGroup * 0.25 < 0.24)
}

function overAllianceLimit(groups: readonly CastleAlliance[], id: string) {
  return (
    groups.filter(({ memberIds }) => memberIds.includes(id)).length >=
    ALLIANCE_LIMITS.groupsPerMember
  )
}

function inviteAccepted(
  run: Run,
  groups: readonly CastleAlliance[],
  memberIds: string[],
  guestId: string
) {
  return (
    isKnownConclaveTeammate(run, guestId) ||
    (!overAllianceLimit(groups, guestId) && !inviteDeclined(run, memberIds, guestId, run.humanId))
  )
}

function foundAlliance(run: Run, guestIds: readonly string[]): SocialEntry | undefined {
  const actorId = run.humanId
  const memberIds = [actorId, ...guestIds]
  const groups = activeCastleAlliances(
    run.social,
    new Set(run.seats.filter(({ exit }) => !exit).map(({ id }) => id))
  )
  if (overAllianceLimit(groups, actorId)) return
  const declinedIds = guestIds.filter((id) => !inviteAccepted(run, groups, memberIds, id))
  const acceptedGuests = guestIds.filter((id) => !declinedIds.includes(id))
  const accepted = acceptedGuests.length > 0
  const joined = accepted ? [actorId, ...acceptedGuests] : memberIds
  if (
    accepted &&
    groups.some(
      (group) =>
        group.memberIds.length === joined.length &&
        joined.every((id) => group.memberIds.includes(id))
    )
  )
    return
  const name = run.seats.find(({ id }) => id === actorId)?.name ?? 'Castle'
  const conclave = accepted && acceptedGuests.every((id) => isKnownConclaveTeammate(run, id))
  return {
    day: run.day,
    actorId,
    recipientId: actorId,
    kind: 'found-alliance',
    alliance: {
      id: `castle-alliance:${run.revision}`,
      name: `${name}'s alliance`,
      leaderId: actorId,
      memberIds: joined,
      ...(conclave ? { conclave: true } : {}),
    },
    accepted,
    declinedIds,
  }
}

export function applyCastleAllianceChange(
  run: Run,
  token: CommandToken,
  allianceId: string,
  change: CastleAllianceChange,
  value?: string
): Run {
  if (!isCurrentCommand(run, token) || !generalSocialOpen(run) || introvertDay(run, run.humanId))
    return run
  const actorId = run.humanId
  const active = new Set(run.seats.filter(({ exit }) => !exit).map(({ id }) => id))
  const groups = activeCastleAlliances(run.social, active)
  const group = groups.find(({ id, memberIds }) => id === allianceId && memberIds.includes(actorId))
  if (!group || !canManageCastleAlliance(group, actorId, change, value)) return run
  const alliance = { ...group, memberIds: [...group.memberIds] }
  const entry: SocialEntry = {
    day: run.day,
    actorId,
    recipientId: actorId,
    kind: 'alliance-update',
    alliance,
    allianceChange: change,
    accepted: true,
  }
  switch (change) {
    case 'invite': {
      if (
        !value ||
        !active.has(value) ||
        (alliance.conclave && !isKnownConclaveTeammate(run, value)) ||
        alliance.memberIds.includes(value) ||
        alliance.memberIds.length >= ALLIANCE_LIMITS.groupMembers ||
        run.social.some(
          (note) =>
            note.day === run.day &&
            note.alliance?.id === allianceId &&
            note.allianceChange === 'invite' &&
            note.suspectId === value
        )
      )
        return run
      const supporters = alliance.memberIds.filter(
        (id) => id === actorId || rapport(run.social, id, value) >= 0.12
      )
      entry.suspectId = value
      entry.allianceVotePassed =
        alliance.conclave ||
        supporters.length * 2 > alliance.memberIds.length ||
        (supporters.length * 2 === alliance.memberIds.length &&
          supporters.includes(alliance.leaderId))
      entry.accepted =
        entry.allianceVotePassed && inviteAccepted(run, groups, alliance.memberIds, value)
      if (entry.accepted) alliance.memberIds.push(value)
      break
    }
    case 'leave':
    case 'remove':
    case 'suggest-remove': {
      const departed = change === 'leave' ? actorId : value
      if (!departed) return run
      entry.suspectId = departed
      if (change === 'suggest-remove') {
        const officers = [group.leaderId, group.coLeaderId]
        entry.accepted = officers.some(
          (id) => id && rapport(run.social, id, actorId) >= rapport(run.social, id, departed) + 0.12
        )
        if (!entry.accepted) break
      }
      entry.recipientId = departed
      alliance.memberIds = alliance.memberIds.filter((id) => id !== departed)
      if (alliance.leaderId === departed)
        alliance.leaderId = alliance.coLeaderId ?? alliance.memberIds[0] ?? actorId
      if (alliance.coLeaderId === departed || alliance.coLeaderId === alliance.leaderId)
        alliance.coLeaderId = undefined
      alliance.closed = alliance.memberIds.length < 2
      break
    }
    case 'rename':
    case 'suggest-rename': {
      const name = value?.trim()
      if (!name || name.length < 2 || name.length > 32 || name === alliance.name) return run
      if (change === 'suggest-rename')
        entry.accepted = rapport(run.social, alliance.leaderId, actorId) >= 0.32
      if (entry.accepted) alliance.name = name
      break
    }
    case 'appoint':
    case 'transfer': {
      if (!value) return run
      entry.suspectId = value
      entry.recipientId = value
      entry.accepted = rapport(run.social, value, actorId) >= 0.3
      if (!entry.accepted) break
      if (change === 'appoint') alliance.coLeaderId = value
      else {
        alliance.leaderId = value
        alliance.coLeaderId = undefined
      }
      break
    }
    case 'clear-coleader':
      entry.suspectId = alliance.coLeaderId
      alliance.coLeaderId = undefined
      break
    case 'dissolve':
      alliance.closed = true
      break
    default:
      return run
  }
  return { ...run, revision: run.revision + 1, social: [...run.social, entry] }
}

export function applyGeneralSocialMove(
  run: Run,
  token: CommandToken,
  kind: GeneralSocialMove,
  guestIds: readonly string[] = [],
  details: AllianceMoveDetails = {}
): Run {
  if (
    !isGeneralSocialMove(kind) ||
    !isCurrentCommand(run, token) ||
    !generalSocialOpen(run) ||
    introvertDay(run, run.humanId)
  )
    return run
  const actorId = run.humanId
  const active = new Set(run.seats.filter(({ exit }) => !exit).map(({ id }) => id))
  if (!active.has(actorId) || generalSocialMoveLimit(run.social, actorId, run.day, run.phase, kind))
    return run
  if (kind === 'group-chat' || kind === 'found-alliance') {
    const minimum =
      kind === 'found-alliance' && guestIds.every((id) => isKnownConclaveTeammate(run, id))
        ? 1
        : MIN_CHAT_GUESTS
    if (
      guestIds.length < minimum ||
      guestIds.length >
        (kind === 'group-chat' ? MAX_CHAT_GUESTS : ALLIANCE_LIMITS.groupMembers - 1) ||
      new Set(guestIds).size !== guestIds.length ||
      guestIds.some((id) => id === actorId || !active.has(id))
    )
      return run
  } else if (guestIds.length) return run

  const cost = socialMoveCost(kind, run.options.realityMode, guestIds.length)
  if (missingSocialResource(socialWalletFor(run, actorId), cost)) return run
  let investigation = run.investigation
  let entries: SocialEntry[] = (kind === 'group-chat' ? guestIds : [actorId]).map(
    (recipientId) => ({
      day: run.day,
      actorId,
      recipientId,
      kind,
    })
  )
  if (kind === 'found-alliance') {
    const invitation = foundAlliance(run, guestIds)
    if (!invitation) return run
    entries = [invitation]
  }
  if (kind === 'consult-alliance' || kind === 'sway-alliance') {
    const group = consultableAlliances(run.social, actorId, [...active]).find(
      (candidate) => candidate.id === details.allianceId
    )
    const subjectId = details.subjectId
    if (!group) return run
    const candidates = eligibleBanishmentTargets(run, actorId).filter(
      (id) => !group.memberIds.includes(id)
    )
    const askingAboutImmunity =
      kind === 'consult-alliance' &&
      subjectId !== undefined &&
      subjectId === run.immunityId &&
      active.has(subjectId) &&
      !group.memberIds.includes(subjectId)
    if (
      (subjectId && !candidates.includes(subjectId) && !askingAboutImmunity) ||
      (kind === 'sway-alliance' && (!allianceVoteWindow(run.phase) || !subjectId))
    )
      return run
    const meeting: DayMeeting = {
      id: `meeting:${run.revision}`,
      participantIds: group.memberIds.slice(),
      ...(kind === 'consult-alliance' ? { phase: run.phase } : {}),
    }
    const leadership = group.leaderId === actorId ? 0.08 : group.coLeaderId === actorId ? 0.04 : 0
    entries = group.memberIds
      .filter((id) => id !== actorId)
      .map((recipientId) => ({
        day: run.day,
        actorId,
        recipientId,
        kind,
        meeting,
        ...(kind === 'sway-alliance' && subjectId
          ? {
              suspectId: subjectId,
              reaction: alliancePitchReply(run, recipientId, subjectId, leadership),
            }
          : subjectId
            ? { suspectId: subjectId, ...allianceConsultationRead(run, recipientId, subjectId) }
            : allianceTalkingPoint(run, recipientId, candidates)),
      }))
    if (!entries.length) return run
    if (kind === 'consult-alliance' && !subjectId) findAllianceCompromise(run, entries)
  }
  if (kind === 'secret-meeting') {
    const { agenda, allianceId, subjectId } = details
    if (!isSecretMeetingAgenda(agenda) || (agenda === 'banish' && !allianceId)) return run
    const history = conclaveMeetingHistory(run.social, actorId, run.day)
    if (isConclaveVoteAgenda(agenda)) {
      const eligibleIds = eligibleBanishmentTargets(run, actorId)
      if (
        !subjectId ||
        !allianceVoteWindow(run.phase) ||
        !eligibleIds.includes(subjectId) ||
        !conclaveVotePlanOpen(history, eligibleIds) ||
        [...history.votePlans.values()].includes(subjectId)
      )
        return run
    } else if (history.usedAgendas.has(agenda)) return run
    const group = allianceId
      ? activeCastleAlliances(run.social, active).find(
          ({ id, conclave, memberIds }) =>
            id === allianceId &&
            conclave &&
            memberIds.includes(actorId) &&
            memberIds.every((id) => id === actorId || isKnownConclaveTeammate(run, id))
        )
      : undefined
    if (allianceId && !group) return run
    entries = secretMeetingEntries(run, agenda, subjectId, group?.memberIds)
    if (!entries.length) return run
  }
  if (kind === 'explore-castle' && run.lastTable?.blind === false) {
    entries[0].suspectId = Object.entries(run.lastTable.tally)
      .filter(([id, votes]) => id !== actorId && active.has(id) && votes > 0)
      .sort(([a, first], [b, second]) => second - first || a.localeCompare(b))[0]?.[0]
  }
  if (kind === 'eavesdrop') {
    const conversations =
      investigation?.incidents.filter(({ fact }) => fact.day === run.day && isVoteClaim(fact)) ?? []
    const candidates = run.social.filter(
      ({ kind, day, actorId: speaker, recipientId, suspectId, accepted }) =>
        day === run.day &&
        speaker !== actorId &&
        recipientId !== actorId &&
        active.has(speaker) &&
        active.has(recipientId) &&
        suspectId &&
        active.has(suspectId) &&
        (kind === 'question' || (kind === 'vote-plan' && accepted) || kind === 'share-suspicion')
    )
    const random = mulberry32(run.publicSeed ^ Math.imul(run.day, 829) ^ hashId(actorId))
    if (random() < 0.8) {
      const overheard = conversations.length ? seededPick(random, conversations) : undefined
      if (overheard && investigation) {
        const {
          guestId,
          id,
          fact: { day, behavior, room, topicId },
        } = overheard
        investigation = addIntelReport(investigation, {
          day,
          guestId,
          method: 'eavesdrop',
          access: 'observed',
          incidentId: id,
          claim: { day, behavior, room, topicId },
        })
        entries[0].suspectId = topicId
      } else if (candidates.length) entries[0].suspectId = seededPick(random, candidates).suspectId
    }
    entries[0].reaction = entries[0].suspectId ? 'landed' : 'held-back'
  }
  return {
    ...run,
    investigation,
    revision: run.revision + 1,
    social: [...run.social, ...entries],
    socialWallets: walletAfterSocialMove(run, entries[0], cost, guestIds.length),
  }
}
import { introvertDay } from './castleRoles.ts'
