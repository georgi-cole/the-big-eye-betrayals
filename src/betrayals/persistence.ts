import { openingReceipt, validFirstSeasonOpening } from './firstSeasonOpening.ts'
import { validVoteOpinion } from './banishmentOpinion.ts'
import {
  CAST_SIZE,
  INCOMING_ANSWERS,
  MAX_TABLE_INTERACTIONS,
  MAX_TABLE_ROUNDS,
  NIGHT_SHIELD_MOVES,
  PHASES,
  PRESENTATION_CUES,
  RULES_VERSION,
} from './run.ts'
import type { Run, Seat } from './run.ts'
import {
  BETRAYER_CONFRONTATION_CHOICES,
  BETRAYER_CONFRONTATION_OUTCOMES,
} from './betrayerConfrontation.ts'
import { TABLE_PRESSURE } from './tableConsequences.ts'
import { CASTLE_ALLIANCE_CHANGES } from './allianceRecords.ts'
import { isAllianceConsultationTopic } from './allianceConsultation.ts'
import { isSecretMeetingAgenda } from './dayMeetings.ts'
import {
  CASTLE_ROLE_CATALOG,
  COLUMBUS_GROUP_SIZE,
  BALANCED_COLUMBUS_GROUP_SIZE,
  compatibleBalancedCastleRoles,
  ILLUSIONIST_GROUP_SIZE,
  INFLUENCE_ROLE_MAX_USES,
  MAYOR_LAST_DAY,
  MAYOR_MAX_USES,
  castleRoleFor,
  compatibleCastleRoleLineup,
  isCastleRoleId,
  isConcealedSecretBetrayer,
  eligibleCastleRole,
} from './castleRoles.ts'
import type { CastleRoleId } from './castleRoles.ts'
import { isRoleStrategyId, roleStrategyRole } from './roleStrategyRules.ts'
import { validRoleAdvice } from './roleJudgment.ts'
import { initializeSocialWallets } from './socialResources.ts'
import { validSeasonCheckpoint, type SeasonRewards } from './seasonRewards.ts'
import { CASTLE_PERIODS, CASTLE_SCENES } from './castleLifeBank.ts'
import type { CastleSceneId } from './castleLifeBank.ts'
import { MORNING_MOVES, SAFETY_MOVES, SHIELD_MOVES, VOTE_MOVES } from './dayFlowState.ts'
import { challengePrizeId } from './challenges.ts'
import { getChallengePrizeRule } from './challengePrizes.ts'
import { validBetrayalsEconomy } from './economy.ts'
import {
  LEGACY_RECRUITMENT_END_DAY,
  ULTIMATUM_MIN_CAST,
  recruitmentAnswerFor,
  recruitmentFor,
} from './recruitment.ts'
import {
  activeBetrayerIds,
  isLiveConnectionOutcome,
  isLiveConnectionRequestId,
  isLiveTableReaction,
  liveConnectionDailyLimit,
} from './run.ts'
import { fireRulesFor, validFinaleHistory } from './fireRules.ts'
import { prepareVotePlans } from './votePlans.ts'
import {
  FINALE_CAST_SIZE,
  FINAL_SURVIVOR_COUNT,
  MAX_BETRAYERS,
  MIN_BETRAYERS,
} from './seasonPhases.ts'
import {
  CASTLE_ROOMS,
  DEMEANORS,
  GUEST_READS,
  IMPRESSIONS,
  PERSONAL_NOTE_LIMIT,
  PROFILE_TRAITS,
  REPORT_ACCESSES,
  REPORT_METHODS,
  SHARING_MODES,
  SOCIAL_BEHAVIORS,
  TRAIT_READS,
  WATCH_STATUSES,
} from './investigationRecords.ts'

const SAVE_PREFIX = 'big-eye:betrayals:season:'

export const runStorageKey = (profileId: string) => SAVE_PREFIX + profileId

type StorageAdapter = Pick<Storage, 'getItem' | 'setItem'>
type Restore =
  | { status: 'ready'; run: Run }
  | { status: 'empty'; lastSeasonNumber?: number }
  | { status: 'incompatible' | 'unavailable' }

function validSeasonNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function asObject(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function validSeat(seat: unknown): seat is Seat {
  const item = asObject(seat)
  if (!item || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string') {
    return false
  }
  if (item.portrait !== undefined && typeof item.portrait !== 'string') return false
  if (item.exit === undefined) return true
  const exit = asObject(item.exit)
  return Boolean(
    exit &&
    (exit.cause === 'banished' ||
      exit.cause === 'night' ||
      exit.cause === 'plain-sight' ||
      exit.cause === 'ultimatum') &&
    typeof exit.day === 'number' &&
    Number.isSafeInteger(exit.day) &&
    exit.day > 0 &&
    (exit.revealedRole === undefined ||
      exit.revealedRole === 'loyal' ||
      exit.revealedRole === 'betrayer') &&
    (exit.cause === 'banished' || exit.revealedRole === undefined)
  )
}

function validIds(
  value: unknown,
  seats: Set<string>,
  min: number,
  max: number,
  distinct = true
): boolean {
  return (
    Array.isArray(value) &&
    value.length >= min &&
    value.length <= max &&
    (!distinct || new Set(value).size === value.length) &&
    value.every((id) => typeof id === 'string' && seats.has(id))
  )
}

function validTableRound(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_TABLE_ROUNDS
  )
}

function validTableCount(value: unknown, ids: Set<string>): boolean {
  if (value === undefined) return true
  const count = asObject(value)
  if (
    !count ||
    !validTableRound(count.round) ||
    !validIds(count.tiedIds, ids, 0, CAST_SIZE) ||
    !Array.isArray(count.ballots) ||
    count.ballots.length === 0
  ) {
    return false
  }
  const voters = new Set<string>()
  let weighted = false
  for (const value of count.ballots) {
    const ballot = asObject(value)
    if (
      !ballot ||
      typeof ballot.voterId !== 'string' ||
      typeof ballot.targetId !== 'string' ||
      !ids.has(ballot.voterId) ||
      !ids.has(ballot.targetId) ||
      voters.has(ballot.voterId) ||
      ballot.voterId === ballot.targetId
    ) {
      return false
    }
    if (ballot.weight !== undefined) {
      if (ballot.weight !== 2 || count.round !== 1 || weighted) return false
      weighted = true
    }
    voters.add(ballot.voterId)
  }
  return true
}

function validConclaveVotes(
  value: unknown,
  ids: Set<string>,
  betrayers: ReadonlySet<string>,
  alpha?: string
) {
  if (!Array.isArray(value) || value.length > betrayers.size) return false
  const voters = new Set<string>()
  for (const ballot of value) {
    const row = asObject(ballot)
    if (
      !row ||
      typeof row.voterId !== 'string' ||
      !betrayers.has(row.voterId) ||
      voters.has(row.voterId) ||
      typeof row.targetId !== 'string' ||
      !ids.has(row.targetId) ||
      betrayers.has(row.targetId) ||
      (row.weight !== undefined && (row.weight !== 2 || row.voterId !== alpha))
    )
      return false
    voters.add(row.voterId)
  }
  return true
}

function validConclaveVote(
  value: unknown,
  phase: unknown,
  ids: Set<string>,
  betrayerIds: string[],
  alpha?: string
) {
  if (value === undefined) return true
  if (phase !== 'night' && phase !== 'night-resolved') return false
  const vote = asObject(value)
  const betrayers = new Set(betrayerIds)
  return Boolean(
    vote &&
    validConclaveVotes(vote.nominations, ids, betrayers, alpha) &&
    (phase === 'night'
      ? vote.runoff === undefined && (vote.nominations as unknown[]).length >= 2
      : vote.runoff === undefined || validConclaveVotes(vote.runoff, ids, betrayers))
  )
}

function validSafetyStandings(value: unknown, ids: Set<string>, day: number): boolean {
  if (value === undefined) return true
  const standings = asObject(value)
  if (
    !standings ||
    typeof standings.day !== 'number' ||
    !Number.isSafeInteger(standings.day) ||
    standings.day < 1 ||
    standings.day > day ||
    (standings.publicResults !== undefined && typeof standings.publicResults !== 'boolean') ||
    (standings.rewardedReveal !== undefined &&
      (standings.rewardedReveal !== true || standings.publicResults === true)) ||
    (standings.dealsClosed !== undefined && standings.dealsClosed !== true) ||
    (standings.requestId !== undefined && !validIds([standings.requestId], ids, 1, 1)) ||
    (standings.requestSawAward !== undefined &&
      (standings.requestSawAward !== true || !standings.requestId || standings.publicResults)) ||
    !Array.isArray(standings.rows)
  ) {
    return false
  }
  const rowIds = []
  for (const value of standings.rows) {
    const row = asObject(value)
    if (
      !row ||
      typeof row.score !== 'number' ||
      !Number.isFinite(row.score) ||
      (row.forfeited !== undefined && typeof row.forfeited !== 'boolean')
    ) {
      return false
    }
    rowIds.push(row.contestantId)
  }
  return validIds(rowIds, ids, 1, CAST_SIZE)
}

function validVotePlans(value: unknown, ids: Set<string>, day: number, humanId: string): boolean {
  if (value === undefined) return true
  const plans = asObject(value)
  if (!plans || plans.day !== day || !Array.isArray(plans.contacts)) return false
  if (plans.kind !== 'check-in' && plans.kind !== 'offers' && plans.kind !== 'change') return false
  const length = plans.kind === 'offers' ? 2 : 1
  const contacts = plans.contacts.map(asObject)
  if (!contacts.every((contact) => validVoteOpinion(contact?.voteOpinion, ids))) return false
  const speakers = contacts.map((contact) => contact?.speakerId)
  if (!validIds(speakers, ids, length, length) || speakers.includes(humanId)) return false
  const targets = contacts.map((contact) => contact?.targetId)
  if (plans.kind === 'change') {
    if (!validIds([plans.previousTargetId], ids, 1, 1) || targets.includes(plans.previousTargetId))
      return false
  } else if (plans.previousTargetId !== undefined) return false
  if (plans.kind === 'check-in' && targets[0] === undefined) return true
  return (
    validIds(targets, ids, length, length) &&
    targets.every((target, index) => target !== humanId && target !== speakers[index])
  )
}

function validLiveConnections(entries: unknown[], ids: Set<string>, day: number, humanId: string) {
  const requests = new Set<string>()
  const dailyCounts = new Map<string, number>()
  for (const record of entries) {
    const entry = asObject(record)
    const table = entry?.kind === 'live-table'
    if (!table && entry?.kind !== 'live-conversation') {
      if (entry?.liveConnection !== undefined || entry?.liveTable !== undefined) return false
      continue
    }
    const connection = asObject(table ? entry.liveTable : entry.liveConnection)
    if (
      !onOrBefore(entry.day, day) ||
      entry.actorId !== humanId ||
      typeof entry.recipientId !== 'string' ||
      entry.recipientId === humanId ||
      !ids.has(entry.recipientId) ||
      !isLiveConnectionRequestId(connection?.requestId) ||
      requests.has(connection.requestId)
    )
      return false

    requests.add(connection.requestId)
    if (table) {
      if (
        entry.liveConnection !== undefined ||
        !isLiveTableReaction(connection.reaction) ||
        (connection.directed !== undefined && connection.directed !== true) ||
        (connection.reaction === 'challenging' && !connection.directed)
      )
        return false
      continue
    }
    if (entry.liveTable !== undefined || !isLiveConnectionOutcome(connection.outcome)) return false
    const key = JSON.stringify([entry.day, entry.recipientId])
    const count = (dailyCounts.get(key) ?? 0) + 1
    if (count > liveConnectionDailyLimit) return false
    dailyCounts.set(key, count)
  }
  return true
}

function validTablePressure(entries: unknown[], ids: Set<string>, day: number) {
  const recorded = new Set<string>()
  for (const record of entries) {
    const entry = asObject(record)
    if (entry?.kind !== 'table-pressure') continue
    if (
      !onOrBefore(entry.day, day) ||
      typeof entry.actorId !== 'string' ||
      !ids.has(entry.actorId) ||
      typeof entry.recipientId !== 'string' ||
      entry.recipientId === entry.actorId ||
      !ids.has(entry.recipientId) ||
      typeof entry.tablePressure !== 'string' ||
      !Object.hasOwn(TABLE_PRESSURE, entry.tablePressure)
    )
      return false
    const key = JSON.stringify([entry.day, entry.actorId, entry.recipientId, entry.tablePressure])
    if (recorded.has(key)) return false
    recorded.add(key)
  }
  return true
}

function validIncomingResponses(
  value: unknown,
  day: number,
  ids: Set<string>,
  welcomeId?: string
): boolean {
  if (value === undefined) return true
  const responses = asObject(value)
  return Boolean(
    responses &&
    Object.entries(responses).every(([id, answer]) => {
      if (id === welcomeId) return INCOMING_ANSWERS.some((valid) => answer === valid)
      const roleRequest = /^([1-9]\d*):castle-role-request:([^:]+):([a-z0-9-]+)$/.exec(id)
      if (roleRequest)
        return (
          Number(roleRequest[1]) <= day &&
          ids.has(roleRequest[2]) &&
          isRoleStrategyId(roleRequest[3]) &&
          (answer === 'discussed-live' || INCOMING_ANSWERS.some((valid) => answer === valid))
        )
      const match =
        /^([1-9]\d*):(social:[12]|after-immunity:[12]|round-table:1|shield-(?:question|request)|shield-note:[1-9]\d*|(?:table-aftermath|quiet-castle):[1-9]\d*)$/.exec(
          id
        )
      return (
        match &&
        Number(match[1]) <= day &&
        (answer === 'discussed-live' ||
          INCOMING_ANSWERS.some((valid) => answer === valid) ||
          (answer === 'countered' &&
            (match[2].startsWith('social:') || match[2].startsWith('after-immunity:'))))
      )
    })
  )
}

function validBetrayerConfrontations(value: unknown, known: unknown, humanId: string, day: number) {
  if (value === undefined) return true
  if (!Array.isArray(value) || !Array.isArray(known)) return false
  const recordedDays = new Set<number>()
  return value.every((raw) => {
    const record = asObject(raw)
    if (
      !record ||
      !onOrBefore(record.day, day) ||
      record.day < 2 ||
      recordedDays.has(record.day) ||
      record.guestId === humanId ||
      !known.includes(record.guestId) ||
      !BETRAYER_CONFRONTATION_CHOICES.some((choice) => choice === record.choice) ||
      !BETRAYER_CONFRONTATION_OUTCOMES.some((outcome) => outcome === record.outcome)
    )
      return false
    recordedDays.add(record.day)
    return true
  })
}

function validMediumReturnAdvice(entry: Record<string, unknown>, ids: Set<string>) {
  if (entry.roleStrategyReturnReason === undefined) return true
  const reason = asObject(entry.roleStrategyReturnReason)
  if (entry.roleStrategyId !== 'medium-consult' || !reason) return false
  if (reason.kind === 'wait')
    return entry.suspectId === undefined && entry.roleStrategyReply === 'consider'
  if (typeof entry.suspectId !== 'string' || entry.suspectId === entry.recipientId) return false
  if (reason.kind === 'record') return typeof reason.caseId === 'string' && ids.has(reason.caseId)
  return reason.kind === 'ally' || reason.kind === 'trust' || reason.kind === 'only'
}

function validRoleDisclosures(
  entries: unknown[],
  ids: Set<string>,
  day: number,
  humanId: string,
  roles: unknown
): boolean {
  const card = Array.isArray(roles)
    ? roles.map(asObject).find((role) => role?.guestId === humanId)
    : undefined
  const direct = new Map<string, number>()
  const informed = new Set<string>()
  const relayed = new Set<string>()
  const doctorClaims = new Map<string, number>()
  const strategies = new Set<string>()
  for (const value of entries) {
    const entry = asObject(value)
    if (
      entry?.kind === 'ask-special-role' &&
      entry.actorId === humanId &&
      entry.roleClaim === 'doctor' &&
      typeof entry.recipientId === 'string' &&
      onOrBefore(entry.day, day)
    ) {
      doctorClaims.set(entry.recipientId, entry.day)
    }
    if (
      entry?.kind === 'request-doctor-ward' ||
      entry?.kind === 'share-extrasense-reading' ||
      entry?.kind === 'answer-extrasense-question'
    ) {
      const { actorId, recipientId, suspectId, roleReadingNight, roleReadingHasRole } = entry
      if (
        !onOrBefore(entry.day, day) ||
        actorId !== humanId ||
        typeof recipientId !== 'string' ||
        recipientId === humanId ||
        typeof suspectId !== 'string' ||
        !ids.has(recipientId) ||
        !ids.has(suspectId) ||
        entry.alliance !== undefined ||
        entry.meeting !== undefined
      )
        return false
      if (entry.kind === 'request-doctor-ward') {
        const claimed = doctorClaims.get(recipientId)
        if (
          claimed === undefined ||
          claimed > entry.day ||
          (entry.roleStrategyJudgment !== undefined &&
            !validRoleAdvice(entry.roleStrategyJudgment, ids))
        )
          return false
        continue
      }
      const revealed = direct.get(recipientId)
      if (card?.roleId !== 'extrasense' || revealed === undefined || revealed > entry.day)
        return false
      if (
        entry.kind === 'answer-extrasense-question' &&
        roleReadingNight === undefined &&
        roleReadingHasRole === undefined &&
        (entry.roleQuestionReply === 'unchecked' ||
          entry.roleQuestionReply === 'pass' ||
          entry.roleQuestionReply === 'consider')
      )
        continue
      const readings = Array.isArray(card.extrasenseReadings)
        ? card.extrasenseReadings
        : [card.used]
      if (
        !onOrBefore(roleReadingNight, entry.day) ||
        typeof roleReadingHasRole !== 'boolean' ||
        !readings.some((raw) => {
          const reading = asObject(raw)
          return (
            reading?.day === roleReadingNight &&
            reading.targetId === suspectId &&
            reading.hasRole === roleReadingHasRole
          )
        })
      )
        return false
      continue
    }
    if (entry?.kind === 'castle-role-strategy') {
      const {
        actorId,
        recipientId,
        suspectId,
        roleStrategyId,
        roleStrategyReply,
        roleStrategyFulfilledDay,
        roleStrategySurveyBetrayer,
      } = entry
      if (
        !onOrBefore(entry.day, day) ||
        actorId !== humanId ||
        typeof recipientId !== 'string' ||
        recipientId === humanId ||
        !ids.has(recipientId) ||
        (suspectId !== undefined && (typeof suspectId !== 'string' || !ids.has(suspectId))) ||
        !isRoleStrategyId(roleStrategyId) ||
        card?.roleId !== roleStrategyRole(roleStrategyId) ||
        !validMediumReturnAdvice(entry, ids) ||
        (entry.roleStrategyJudgment !== undefined &&
          (roleStrategyId === 'medium-consult' ||
            !validRoleAdvice(entry.roleStrategyJudgment, ids))) ||
        entry.alliance !== undefined ||
        entry.meeting !== undefined ||
        (roleStrategyFulfilledDay !== undefined &&
          (roleStrategyReply !== 'promise' ||
            !onOrBefore(roleStrategyFulfilledDay, day) ||
            roleStrategyFulfilledDay < entry.day))
      )
        return false
      if (roleStrategyId === 'columbus-share') {
        const surveys = Array.isArray(card.columbusReadings) ? card.columbusReadings : [card.used]
        if (
          roleStrategyReply !== undefined ||
          typeof roleStrategySurveyBetrayer !== 'boolean' ||
          !surveys.some((value: unknown) => {
            const survey = asObject(value)
            return (
              survey?.roleId === 'columbus' &&
              typeof entry.day === 'number' &&
              onOrBefore(survey.day, entry.day) &&
              survey.hasBetrayer === roleStrategySurveyBetrayer
            )
          })
        )
          return false
      } else if (
        roleStrategySurveyBetrayer !== undefined ||
        (roleStrategyReply !== 'consider' &&
          roleStrategyReply !== 'promise' &&
          roleStrategyReply !== 'decline')
      ) {
        return false
      }
      const key = JSON.stringify([entry.day, recipientId, roleStrategyId])
      if (strategies.has(key)) return false
      strategies.add(key)
      continue
    }
    if (entry?.kind === 'castle-role-intel') {
      const note = asObject(entry.roleIntel)
      const owner = Array.isArray(roles)
        ? roles.map(asObject).find((role) => role?.guestId === entry.actorId)
        : undefined
      if (
        !note ||
        !owner ||
        owner.balanced !== true ||
        owner.roleId !== note.role ||
        entry.actorId === humanId ||
        !onOrBefore(entry.day, day) ||
        !onOrBefore(note.night, entry.day) ||
        !validIds([entry.actorId, entry.recipientId], ids, 2, 2)
      )
        return false
      if (note.kind === 'survey') {
        if (
          note.role !== 'columbus' ||
          !validIds(
            note.guestIds,
            ids,
            BALANCED_COLUMBUS_GROUP_SIZE,
            BALANCED_COLUMBUS_GROUP_SIZE
          ) ||
          (note.guestIds as string[]).includes(entry.actorId as string) ||
          typeof note.hasBetrayer !== 'boolean'
        )
          return false
      } else {
        if (typeof note.targetId !== 'string' || !ids.has(note.targetId)) return false
        if (note.kind === 'ward-plan' || note.kind === 'ward-saved') {
          if (note.role !== 'doctor' && note.role !== 'dark-angel') return false
        } else if (note.kind === 'reading') {
          if (
            note.role !== 'extrasense' ||
            typeof note.hasRole !== 'boolean' ||
            (note.recentActivity !== undefined && typeof note.recentActivity !== 'boolean')
          )
            return false
        } else if (note.kind === 'diva') {
          if (
            note.role !== 'diva' ||
            typeof note.shield !== 'boolean' ||
            (note.voteId !== undefined &&
              (typeof note.voteId !== 'string' || !ids.has(note.voteId)))
          )
            return false
        } else return false
      }
      continue
    }
    if (entry?.kind !== 'reveal-castle-role' && entry?.kind !== 'castle-role-rumor') continue
    const { actorId, recipientId, disclosedRole } = entry
    if (
      !onOrBefore(entry.day, day) ||
      typeof actorId !== 'string' ||
      typeof recipientId !== 'string' ||
      !validIds([actorId, recipientId], ids, 2, 2) ||
      recipientId === humanId ||
      !isCastleRoleId(disclosedRole) ||
      card?.roleId !== disclosedRole ||
      CASTLE_ROLE_CATALOG[disclosedRole].faction !== 'loyal' ||
      entry.alliance !== undefined
    )
      return false
    if (entry.kind === 'reveal-castle-role') {
      if (actorId !== humanId || entry.suspectId !== undefined || direct.has(recipientId))
        return false
      direct.set(recipientId, entry.day)
    } else {
      if (
        entry.suspectId !== humanId ||
        direct.get(actorId) !== entry.day ||
        relayed.has(actorId) ||
        informed.has(recipientId)
      )
        return false
      relayed.add(actorId)
    }
    informed.add(recipientId)
  }
  return true
}

function validDayMeeting(entry: Record<string, unknown>, ids: Set<string>): boolean {
  const { kind } = entry
  if (entry.meeting === undefined) return kind !== 'sway-alliance' && kind !== 'secret-meeting'
  const meeting = asObject(entry.meeting)
  if (
    !meeting ||
    (kind !== 'consult-alliance' && kind !== 'sway-alliance' && kind !== 'secret-meeting')
  )
    return false
  const { participantIds, agenda, id, phase } = meeting
  if (
    typeof id !== 'string' ||
    !/^meeting:[0-9]+$/.test(id) ||
    !Array.isArray(participantIds) ||
    participantIds.length < 2 ||
    new Set(participantIds).size !== participantIds.length ||
    !participantIds.every((guest) => typeof guest === 'string' && ids.has(guest)) ||
    !participantIds.includes(entry.actorId) ||
    !participantIds.includes(entry.recipientId)
  )
    return false
  if (
    phase !== undefined &&
    (kind !== 'consult-alliance' || !PHASES.some((value) => value === phase))
  )
    return false
  return kind === 'secret-meeting' ? isSecretMeetingAgenda(agenda) : agenda === undefined
}

function validShieldConversations(entries: unknown[], ids: Set<string>, day: number) {
  return entries.every((value) => {
    const entry = asObject(value)
    if (entry && (!validDayMeeting(entry, ids) || !validVoteOpinion(entry.voteOpinion, ids)))
      return false
    if (entry?.kind === 'consult-alliance' && entry.consultation !== undefined)
      return isAllianceConsultationTopic(entry.consultation)
    if (entry?.kind === 'found-alliance' || entry?.kind === 'alliance-update') {
      const group = asObject(entry.alliance)
      return Boolean(
        group &&
        typeof group.id === 'string' &&
        group.id &&
        typeof group.name === 'string' &&
        group.name &&
        typeof group.leaderId === 'string' &&
        ids.has(group.leaderId) &&
        validIds(group.memberIds, ids, group.closed === true ? 0 : 2, 6) &&
        (group.coLeaderId === undefined ||
          (group.coLeaderId !== group.leaderId &&
            Array.isArray(group.memberIds) &&
            group.memberIds.includes(group.coLeaderId))) &&
        (group.closed === undefined || typeof group.closed === 'boolean') &&
        (group.conclave === undefined || group.conclave === true) &&
        typeof entry.accepted === 'boolean' &&
        (entry.allianceChange === undefined ||
          CASTLE_ALLIANCE_CHANGES.some((change) => change === entry.allianceChange)) &&
        (entry.allianceVotePassed === undefined || typeof entry.allianceVotePassed === 'boolean') &&
        typeof entry.day === 'number' &&
        Number.isSafeInteger(entry.day) &&
        entry.day >= 1 &&
        entry.day <= day &&
        typeof entry.actorId === 'string' &&
        ids.has(entry.actorId) &&
        typeof entry.recipientId === 'string' &&
        ids.has(entry.recipientId) &&
        (entry.declinedIds === undefined || validIds(entry.declinedIds, ids, 0, 5))
      )
    }
    if (!entry) return true
    const isFollowUp = entry.kind === 'shield-request' || entry.kind === 'shield-plans'
    if (!isFollowUp && !NIGHT_SHIELD_MOVES.some((kind) => kind === entry.kind)) return true
    if (
      typeof entry.day !== 'number' ||
      !Number.isSafeInteger(entry.day) ||
      entry.day < 1 ||
      entry.day > day ||
      !validIds([entry.actorId, entry.recipientId], ids, 2, 2)
    )
      return false
    if (isFollowUp) {
      return (
        entry.shieldReply === undefined &&
        entry.suspectId === undefined &&
        (entry.kind === 'shield-request'
          ? typeof entry.accepted === 'boolean' && entry.shieldPlan === undefined
          : entry.accepted === undefined &&
            (entry.shieldPlan === 'keep' ||
              entry.shieldPlan === 'open-to-gift' ||
              entry.shieldPlan === 'private'))
      )
    }
    if (entry.kind === 'shield-tip') {
      return (
        validIds([entry.actorId, entry.recipientId, entry.suspectId], ids, 3, 3) &&
        (entry.shieldReply === 'has' || entry.shieldReply === 'none')
      )
    }
    if (entry.kind === 'ask-shield') {
      return (
        entry.shieldReply === 'has' ||
        entry.shieldReply === 'none' ||
        entry.shieldReply === 'private'
      )
    }
    return entry.shieldReply === undefined && entry.suspectId === undefined
  })
}

function validSocialWallets(value: unknown, ids: Set<string>, day: number): boolean {
  if (value === undefined) return true
  const wallets = asObject(value)
  if (!wallets) return false
  return Object.entries(wallets).every(([id, value]) => {
    const wallet = asObject(value)
    const liveBonus = asObject(wallet?.liveBonus)
    return (
      ids.has(id) &&
      wallet &&
      typeof wallet.day === 'number' &&
      Number.isSafeInteger(wallet.day) &&
      wallet.day >= 1 &&
      wallet.day <= day &&
      (wallet.liveBonus === undefined ||
        (liveBonus &&
          typeof liveBonus.utcDay === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(liveBonus.utcDay) &&
          typeof liveBonus.remaining === 'number' &&
          Number.isSafeInteger(liveBonus.remaining) &&
          liveBonus.remaining > 0 &&
          typeof wallet.energy === 'number' &&
          liveBonus.remaining <= wallet.energy)) &&
      ['energy', 'influence', 'info', 'energySpent'].every((key) => {
        const balance = wallet[key]
        return typeof balance === 'number' && Number.isSafeInteger(balance) && balance >= 0
      })
    )
  })
}

function validLiveEnergyReceipts(value: unknown, day: number): boolean {
  if (value === undefined) return true
  const receipts = asObject(value)
  return Boolean(
    receipts &&
    typeof receipts.day === 'number' &&
    Number.isSafeInteger(receipts.day) &&
    receipts.day >= 1 &&
    receipts.day <= day &&
    Array.isArray(receipts.ids) &&
    receipts.ids.length <= 1500 &&
    receipts.ids.every(isLiveConnectionRequestId) &&
    receipts.ids.length === new Set(receipts.ids).size
  )
}

function validWitnessLead(value: unknown, ids: Set<string>, day: number): boolean {
  if (value === undefined) return true
  const lead = asObject(value)
  return Boolean(
    lead &&
    typeof lead.day === 'number' &&
    Number.isSafeInteger(lead.day) &&
    lead.day >= 1 &&
    lead.day <= day &&
    validIds(
      [lead.suspectId, lead.pitchId, lead.sourceId, lead.witnessId, lead.relayId],
      ids,
      5,
      5
    ) &&
    (lead.promised === undefined || lead.promised === true)
  )
}

function onOrBefore(value: unknown, day: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= day
}

function validInvestigation(value: unknown, ids: Set<string>, humanId: string, day: number) {
  if (value === undefined) return true
  const state = asObject(value)
  if (!state) return false
  const { incidents, reports, watches, witnesses, shares, saved, votes } = state
  const notes = asObject(state.notes)
  if (
    !notes ||
    !Array.isArray(incidents) ||
    !Array.isArray(reports) ||
    !Array.isArray(watches) ||
    !Array.isArray(witnesses) ||
    !Array.isArray(shares) ||
    !Array.isArray(saved) ||
    !Array.isArray(votes)
  )
    return false

  const guest = (id: unknown): id is string =>
    typeof id === 'string' && id !== humanId && ids.has(id)
  const validOptional = (list: readonly string[], value: unknown) =>
    value === undefined || list.includes(value as string)
  function validClaim(claim: Record<string, unknown>, reportedDay: number) {
    return (
      onOrBefore(claim.day, reportedDay) &&
      (claim.period === undefined || claim.period === 'afternoon') &&
      validOptional(SOCIAL_BEHAVIORS, claim.behavior) &&
      validOptional(CASTLE_ROOMS, claim.room) &&
      validOptional(DEMEANORS, claim.mood) &&
      (claim.contactId === undefined || guest(claim.contactId)) &&
      (claim.topicId === undefined || guest(claim.topicId)) &&
      (claim.denies === undefined || claim.denies === true)
    )
  }
  const incidentIds = new Set<string>()
  if (
    !incidents.every((value: unknown) => {
      const incident = asObject(value)
      const fact = asObject(incident?.fact)
      if (
        !incident ||
        typeof incident.id !== 'string' ||
        !guest(incident.guestId) ||
        !fact ||
        !validClaim(fact, day) ||
        incident.id !==
          `${fact.day}:castle${fact.period === 'afternoon' ? '-afternoon' : ''}:${incident.guestId}` ||
        incidentIds.has(incident.id) ||
        !fact.behavior ||
        !fact.room ||
        !fact.mood ||
        fact.denies ||
        (incident.witnessId !== undefined && !guest(incident.witnessId)) ||
        !validIds(incident.relayIds, ids, 0, 2) ||
        (incident.relayIds as string[]).some((id) => !guest(id)) ||
        (fact.behavior === 'alone' ? fact.contactId !== undefined : !guest(fact.contactId)) ||
        (fact.behavior === 'lobbied' || fact.behavior === 'defended') !== Boolean(fact.topicId)
      )
        return false
      const present = [
        incident.guestId,
        fact.contactId,
        incident.witnessId,
        ...(incident.relayIds as string[]),
      ].filter(Boolean)
      if (
        new Set(present).size !== present.length ||
        (fact.topicId && (fact.topicId === incident.guestId || fact.topicId === fact.contactId))
      )
        return false
      incidentIds.add(incident.id)
      return true
    })
  )
    return false

  function validTableImpressions(value: unknown) {
    if (!Array.isArray(value) || value.length > ids.size - 1) return false
    const heard = new Set<string>()
    return value.every((item: unknown) => {
      const remark = asObject(item)
      if (
        !remark ||
        !guest(remark.speakerId) ||
        heard.has(remark.speakerId) ||
        (remark.tone !== 'careful' && remark.tone !== 'forceful') ||
        !validOptional(['question', 'defend'], remark.stance) ||
        !['impression', 'conversation', 'record'].includes(remark.basis as string)
      )
        return false
      heard.add(remark.speakerId)
      return true
    })
  }

  const reportIds = new Set<string>()
  if (
    !reports.every((value: unknown, index) => {
      const report = asObject(value)
      if (
        !report ||
        report.id !== `intel:${index + 1}` ||
        !onOrBefore(report.day, day) ||
        !guest(report.guestId) ||
        !REPORT_METHODS.includes(report.method as (typeof REPORT_METHODS)[number]) ||
        !REPORT_ACCESSES.includes(report.access as (typeof REPORT_ACCESSES)[number]) ||
        !validOptional(IMPRESSIONS, report.impression) ||
        (report.method === 'observe' || report.method === 'eavesdrop'
          ? report.speakerId !== undefined
          : !guest(report.speakerId)) ||
        [report.sourceId, report.nearbyId].some((id) => id !== undefined && !guest(id)) ||
        (report.incidentId !== undefined && !incidentIds.has(report.incidentId as string)) ||
        (report.referenceId !== undefined && !reportIds.has(report.referenceId as string))
      )
        return false
      const claim = asObject(report.claim)
      if (report.claim !== undefined && (!claim || !validClaim(claim, report.day))) return false
      reportIds.add(report.id)
      return true
    })
  )
    return false

  const validReference = (value: unknown) => {
    const record = asObject(value)
    return record &&
      onOrBefore(record.day, day) &&
      typeof record.reportId === 'string' &&
      reportIds.has(record.reportId)
      ? record
      : undefined
  }
  return (
    saved.every((id: unknown) => typeof id === 'string' && reportIds.has(id)) &&
    new Set(saved).size === saved.length &&
    Object.entries(notes).every(([id, value]) => {
      const note = asObject(value)
      const traits = asObject(note?.traits)
      return (
        guest(id) &&
        note &&
        GUEST_READS.includes(note.leaning as (typeof GUEST_READS)[number]) &&
        typeof note.text === 'string' &&
        note.text.length <= PERSONAL_NOTE_LIMIT &&
        (note.traits === undefined ||
          (traits &&
            Object.entries(traits).every(
              ([trait, value]) =>
                Object.hasOwn(PROFILE_TRAITS, trait) &&
                TRAIT_READS.includes(value as (typeof TRAIT_READS)[number])
            )))
      )
    }) &&
    watches.every((value: unknown) => {
      const watch = asObject(value)
      return (
        watch &&
        onOrBefore(watch.day, day) &&
        guest(watch.guestId) &&
        guest(watch.watcherId) &&
        watch.guestId !== watch.watcherId &&
        WATCH_STATUSES.includes(watch.status as (typeof WATCH_STATUSES)[number])
      )
    }) &&
    witnesses.every((value: unknown) => {
      const request = validReference(value)
      return (
        request &&
        typeof request.accepted === 'boolean' &&
        (request.shield === undefined ||
          (request.shield === 'met' && request.accepted) ||
          ((request.shield === 'pending' || request.shield === 'unmet') && !request.accepted))
      )
    }) &&
    shares.every((value: unknown) => {
      const share = validReference(value)
      return (
        share &&
        guest(share.listenerId) &&
        SHARING_MODES.includes(share.mode as (typeof SHARING_MODES)[number])
      )
    }) &&
    votes.every((value: unknown) => {
      const vote = asObject(value)
      return (
        vote &&
        onOrBefore(vote.day, day) &&
        Array.isArray(vote.ballots) &&
        vote.ballots.length > 0 &&
        validTableCount({ round: 1, ballots: vote.ballots, tiedIds: [] }, ids) &&
        (vote.firstBallots === undefined ||
          validTableCount({ round: 1, ballots: vote.firstBallots, tiedIds: [] }, ids)) &&
        (vote.remarks === undefined || validTableImpressions(vote.remarks))
      )
    })
  )
}

function validInvestigationChoice(value: unknown, targetId: string, reports: unknown) {
  if (value === undefined) return true
  const choice = asObject(value)
  return Boolean(
    choice &&
    typeof choice.reportId === 'string' &&
    (choice.witness === undefined || choice.witness === true) &&
    (choice.named === undefined || (choice.named === true && choice.witness === undefined)) &&
    Array.isArray(reports) &&
    reports.some((value: unknown) => {
      const report = asObject(value)
      return (
        report &&
        report.id === choice.reportId &&
        report.guestId === targetId &&
        ((choice.witness === undefined && choice.named === undefined) ||
          report.access === 'firsthand')
      )
    })
  )
}

function validTableArguments(
  value: unknown,
  ids: Set<string>,
  humanId: string,
  reports?: unknown
): boolean {
  if (value === undefined) return true
  if (!Array.isArray(value) || value.length > CAST_SIZE - 1 + MAX_TABLE_INTERACTIONS) return false
  const speakers = new Set<string>()
  let humanTurns = 0
  return value.every((entry: unknown) => {
    const argument = asObject(entry)
    if (
      !argument ||
      typeof argument.speakerId !== 'string' ||
      typeof argument.targetId !== 'string' ||
      (argument.speakerId !== humanId && speakers.has(argument.speakerId)) ||
      (argument.briefing !== undefined &&
        (argument.speakerId === humanId ||
          (argument.briefing !== 'main' && argument.briefing !== 'other'))) ||
      (argument.exchange !== undefined &&
        (argument.exchange !== true || argument.speakerId !== humanId)) ||
      (argument.speakerId === humanId &&
        ++humanTurns > (argument.exchange ? MAX_TABLE_INTERACTIONS : 1)) ||
      !validIds([argument.speakerId, argument.targetId], ids, 2, 2) ||
      (argument.tone !== 'careful' && argument.tone !== 'forceful') ||
      (argument.stance !== undefined &&
        argument.stance !== 'question' &&
        argument.stance !== 'defend') ||
      (argument.basis !== 'impression' &&
        argument.basis !== 'conversation' &&
        argument.basis !== 'record') ||
      (argument.evidence !== undefined &&
        argument.evidence !== 'call-witness' &&
        argument.evidence !== 'name-source') ||
      (argument.investigation !== undefined &&
        (argument.stance !== undefined || argument.evidence !== undefined)) ||
      !validInvestigationChoice(argument.investigation, argument.targetId, reports)
    )
      return false
    speakers.add(argument.speakerId)
    return true
  })
}

function validCaseReviews(value: unknown, ids: Set<string>, day: number): boolean {
  if (value === undefined) return true
  return (
    Array.isArray(value) &&
    value.length <= 25 &&
    value.every((entry: unknown) => {
      const review = asObject(entry)
      return (
        review &&
        typeof review.day === 'number' &&
        Number.isSafeInteger(review.day) &&
        review.day >= 1 &&
        review.day <= day &&
        validIds([review.speakerId, review.targetId], ids, 2, 2) &&
        (review.result === 'caught' || review.result === 'missed')
      )
    })
  )
}

function validDayFlow(value: unknown, ids: Set<string>, day: number, reports: unknown): boolean {
  if (value === undefined) return true
  const flow = asObject(value)
  if (!flow || flow.day !== day || (flow.castleDay !== undefined && flow.castleDay !== true))
    return false
  const guest = (id: unknown) => typeof id === 'string' && ids.has(id)
  const optionalGuest = (id: unknown) => id === undefined || guest(id)
  const report = (id: unknown) =>
    typeof id === 'string' &&
    Array.isArray(reports) &&
    reports.some((value) => asObject(value)?.id === id)
  const optionalReport = (id: unknown) => id === undefined || report(id)
  const optionalBool = (flag: unknown) => flag === undefined || typeof flag === 'boolean'
  const oneOf = (item: unknown, options: readonly string[]) =>
    typeof item === 'string' && options.includes(item)
  const provisional = asObject(flow.provisional)
  if (
    flow.provisional !== undefined &&
    (!provisional ||
      !Object.entries(provisional).every(
        ([id, target]) => guest(id) && guest(target) && id !== target
      ))
  )
    return false

  function valid(key: string, check: (item: Record<string, unknown>) => boolean) {
    if (flow?.[key] === undefined) return true
    const item = asObject(flow[key])
    return !!item && check(item)
  }

  const nightOrder = (item: Record<string, unknown>) =>
    guest(item.guestId) &&
    (item.kind === 'meeting'
      ? item.reportId === undefined
      : item.kind === 'account' && report(item.reportId))
  return (
    valid('breakfast', (item) => guest(item.guestId) && optionalReport(item.reportId)) &&
    valid(
      'morning',
      (item) =>
        oneOf(item.kind, MORNING_MOVES) && guest(item.guestId) && optionalReport(item.reportId)
    ) &&
    valid(
      'witness',
      (item) =>
        guest(item.guestId) &&
        report(item.reportId) &&
        typeof item.needsShield === 'boolean' &&
        optionalBool(item.ready)
    ) &&
    valid(
      'plan',
      (item) =>
        oneOf(item.kind, VOTE_MOVES) &&
        guest(item.partnerId) &&
        optionalGuest(item.targetId) &&
        optionalGuest(item.redirectedTo) &&
        typeof item.accepted === 'boolean'
    ) &&
    valid(
      'safety',
      (item) =>
        oneOf(item.kind, SAFETY_MOVES) &&
        optionalGuest(item.guestId) &&
        optionalBool(item.accepted) &&
        (item.result === undefined || oneOf(item.result, ['kept', 'broken', 'void']))
    ) &&
    valid(
      'shields',
      (item) =>
        oneOf(item.kind, SHIELD_MOVES) &&
        optionalGuest(item.guestId) &&
        optionalGuest(item.donorId) &&
        optionalGuest(item.voteTargetId) &&
        (item.result === undefined ||
          oneOf(item.result, ['gifted', 'declined', 'uncertain', 'has', 'none']))
    ) &&
    valid('night', nightOrder) &&
    valid('delivery', nightOrder) &&
    valid('finale', (item) => guest(item.guestId) && oneOf(item.stance, ['trust', 'doubt']))
  )
}

function validCastleMoments(
  value: unknown,
  ids: Set<string>,
  humanId: string,
  day: number,
  intel: unknown
) {
  if (value === undefined) return true
  if (!Array.isArray(value) || value.length > day * CASTLE_PERIODS.length) return false
  const investigation = asObject(intel)
  const periods = new Set<string>()
  const guest = (id: unknown) => typeof id === 'string' && id !== humanId && ids.has(id)
  return value.every((entry: unknown) => {
    const moment = asObject(entry)
    if (
      !moment ||
      !onOrBefore(moment.day, day) ||
      !guest(moment.contactId) ||
      (moment.subjectId !== undefined &&
        (typeof moment.subjectId !== 'string' ||
          !ids.has(moment.subjectId) ||
          moment.subjectId === moment.contactId)) ||
      typeof moment.scene !== 'string' ||
      !Object.hasOwn(CASTLE_SCENES, moment.scene)
    )
      return false
    const scene = CASTLE_SCENES[moment.scene as CastleSceneId]
    if (moment.subjectId === humanId && scene.context !== 'absence') return false
    const key = `${moment.day}:${scene.period}`
    if (periods.has(key)) return false
    periods.add(key)

    if (scene.context === 'lead') {
      if (
        !Array.isArray(investigation?.incidents) ||
        typeof moment.incidentId !== 'string' ||
        !investigation.incidents.some((value: unknown) => {
          const incident = asObject(value)
          return (
            incident?.id === moment.incidentId &&
            incident?.guestId === moment.subjectId &&
            asObject(incident?.fact)?.day === moment.day
          )
        })
      )
        return false
    } else if (moment.incidentId !== undefined) return false

    if (moment.response === undefined) return true
    const response = asObject(moment.response)
    if (!response) return false
    if (
      response.confidence !== undefined &&
      (response.confidence !== true ||
        response.choice !== 'rapport' ||
        response.result !== 'shared')
    )
      return false
    if (response.result === 'passed' || response.result === 'live')
      return response.choice === undefined && response.reportId === undefined
    if (!scene.choices.some(({ action }) => action === response.choice)) return false
    if (response.choice === 'ask' || response.choice === 'observe') {
      return (
        ['firsthand', 'hearsay', 'observed', 'guarded'].includes(response.result as string) &&
        typeof response.reportId === 'string' &&
        Array.isArray(investigation?.reports) &&
        investigation.reports.some((value: unknown) => {
          const report = asObject(value)
          return (
            report &&
            report.id === response.reportId &&
            report.day === moment.day &&
            report.guestId === moment.subjectId &&
            report.method === response.choice
          )
        })
      )
    }
    if (response.result !== 'shared' && response.result !== 'guarded') return false
    if (response.reportId === undefined) return true
    return (
      response.choice === 'rapport' &&
      scene.context === 'meeting' &&
      typeof response.reportId === 'string' &&
      Array.isArray(investigation?.reports) &&
      investigation.reports.some((value: unknown) => {
        const report = asObject(value)
        return (
          report &&
          report.id === response.reportId &&
          report.day === moment.day &&
          report.speakerId === moment.contactId &&
          report.access === 'firsthand'
        )
      })
    )
  })
}

function validCastleRoleDay(value: unknown, currentDay: number): value is number {
  return (
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= currentDay
  )
}

function validCastleRoleUse(
  use: unknown,
  roleId: CastleRoleId,
  guestId: string,
  seats: Set<string>,
  day: number,
  balanced = false
): boolean {
  const item = asObject(use)
  if (!item || item.roleId !== roleId || !validCastleRoleDay(item.day, day)) return false
  if (roleId === 'columbus')
    return (
      validIds(
        item.guestIds,
        seats,
        balanced ? BALANCED_COLUMBUS_GROUP_SIZE : COLUMBUS_GROUP_SIZE,
        balanced ? BALANCED_COLUMBUS_GROUP_SIZE : COLUMBUS_GROUP_SIZE
      ) &&
      !(item.guestIds as string[]).includes(guestId) &&
      typeof item.hasBetrayer === 'boolean'
    )
  if (roleId === 'illusionist' && item.guestIds !== undefined)
    return (
      balanced &&
      item.targetId === undefined &&
      validIds(item.guestIds, seats, ILLUSIONIST_GROUP_SIZE, ILLUSIONIST_GROUP_SIZE)
    )
  if (roleId === 'fatigued') return item.challenge === 'immunity' || item.challenge === 'safety'
  if (
    roleId === 'mayor' ||
    roleId === 'good-witch' ||
    roleId === 'illusionist' ||
    roleId === 'cursed' ||
    roleId === 'secret-betrayer' ||
    roleId === 'alpha-betrayer' ||
    roleId === 'bad-witch' ||
    roleId === 'change-of-heart'
  )
    return item.targetId === undefined
  if (typeof item.targetId !== 'string' || !seats.has(item.targetId)) return false
  if (roleId === 'medium')
    return (
      item.targetId !== guestId &&
      (item.publicLoyal === undefined || item.publicLoyal === true) &&
      (item.laterBetrayerExit === undefined ||
        (item.publicLoyal === true &&
          (item.laterBetrayerExit === 'hidden' || item.laterBetrayerExit === 'public'))) &&
      (item.rememberedVote === undefined ||
        (typeof item.rememberedVote === 'string' && seats.has(item.rememberedVote)))
    )
  if (roleId === 'dark-angel')
    return balanced
      ? item.ward === true && (item.saved === undefined || item.saved === true)
      : item.targetId !== guestId && item.ward === undefined
  if (roleId === 'politician')
    return (
      typeof item.voterId === 'string' &&
      seats.has(item.voterId) &&
      item.voterId !== guestId &&
      item.voterId !== item.targetId
    )
  if (roleId === 'diva')
    return (
      item.targetId !== guestId &&
      ((item.fact === 'shield' &&
        (item.subjectId === undefined ||
          (balanced && typeof item.subjectId === 'string' && seats.has(item.subjectId)))) ||
        item.fact === 'quiet' ||
        (item.fact === 'no-shield' &&
          balanced &&
          (item.subjectId === undefined ||
            (typeof item.subjectId === 'string' && seats.has(item.subjectId)))) ||
        (item.fact === 'ballot' && typeof item.subjectId === 'string' && seats.has(item.subjectId)))
    )
  if (roleId === 'last-will')
    return (
      item.targetId !== guestId &&
      (item.allegiance === 'loyal' || item.allegiance === 'betrayer') &&
      (item.revealedRole === undefined || isCastleRoleId(item.revealedRole))
    )
  if (roleId === 'kamikaze')
    return (
      item.targetId !== guestId &&
      typeof item.blocked === 'boolean' &&
      (balanced ? item.mark === true && item.blocked === false : item.mark === undefined)
    )
  return (
    (roleId === 'doctor' && (item.saved === undefined || item.saved === true)) ||
    (roleId === 'extrasense' &&
      item.targetId !== guestId &&
      typeof item.hasRole === 'boolean' &&
      (item.recentActivity === undefined || (balanced && typeof item.recentActivity === 'boolean')))
  )
}

function validCastleRoles(
  value: unknown,
  seats: Set<string>,
  betrayers: ReadonlySet<string>,
  day: number,
  humanId: string,
  balanced: boolean
): boolean {
  if (!Array.isArray(value)) return false
  const roles: CastleRoleId[] = []
  const guests = new Set<string>()
  for (const entry of value) {
    const card = asObject(entry)
    if (
      !card ||
      !isCastleRoleId(card.roleId) ||
      typeof card.guestId !== 'string' ||
      !seats.has(card.guestId) ||
      guests.has(card.guestId)
    ) {
      return false
    }
    if (card.balanced !== (balanced ? true : undefined)) return false
    if (card.status !== 'ready' && card.status !== 'used' && card.status !== 'retired') return false

    const startingBetrayer = CASTLE_ROLE_CATALOG[card.roleId].faction === 'betrayer'
    const used = asObject(card.used)
    const usedDay = used?.day
    if (
      (card.status === 'retired' && startingBetrayer) ||
      betrayers.has(card.guestId) !== (startingBetrayer || card.status === 'retired') ||
      (card.passedDay !== undefined && !validCastleRoleDay(card.passedDay, day)) ||
      (card.status === 'ready' && card.used !== undefined) ||
      (card.status === 'used' && card.used === undefined) ||
      (card.roleId === 'cursed' && card.used !== undefined && card.status !== 'retired') ||
      (card.roleId === 'change-of-heart' && card.used !== undefined && card.status !== 'retired') ||
      (balanced && card.boundBetrayerId !== undefined) ||
      (card.boundBetrayerId !== undefined &&
        (card.roleId !== 'dark-angel' ||
          typeof card.boundBetrayerId !== 'string' ||
          !betrayers.has(card.boundBetrayerId))) ||
      (card.selfWardUsed !== undefined &&
        (card.roleId !== 'doctor' || card.selfWardUsed !== true)) ||
      (card.mayorUses !== undefined &&
        (card.roleId !== 'mayor' ||
          typeof card.mayorUses !== 'number' ||
          !Number.isInteger(card.mayorUses) ||
          card.mayorUses < 1 ||
          card.mayorUses > MAYOR_MAX_USES ||
          !validCastleRoleDay(usedDay, Math.min(day, MAYOR_LAST_DAY)) ||
          card.mayorUses > usedDay)) ||
      (card.influenceUses !== undefined &&
        ((card.roleId !== 'alpha-betrayer' && card.roleId !== 'politician') ||
          typeof card.influenceUses !== 'number' ||
          !Number.isInteger(card.influenceUses) ||
          card.influenceUses < 1 ||
          card.influenceUses > INFLUENCE_ROLE_MAX_USES ||
          !validCastleRoleDay(usedDay, day) ||
          card.influenceUses > usedDay)) ||
      (card.used !== undefined &&
        (!validCastleRoleUse(card.used, card.roleId, card.guestId, seats, day, balanced) ||
          card.passedDay === usedDay))
    ) {
      return false
    }
    if (card.extrasenseReadings !== undefined) {
      const { extrasenseReadings } = card
      if (
        card.roleId !== 'extrasense' ||
        !used ||
        !Array.isArray(extrasenseReadings) ||
        !extrasenseReadings.length ||
        extrasenseReadings.length > day
      )
        return false
      let beforeDay = day + 1
      for (const [index, raw] of extrasenseReadings.entries()) {
        const reading = asObject(raw)
        if (
          !reading ||
          !validCastleRoleDay(reading.day, beforeDay - 1) ||
          !validCastleRoleUse(reading, 'extrasense', card.guestId, seats, day, balanced) ||
          (index === 0 &&
            (reading.day !== usedDay ||
              reading.targetId !== used.targetId ||
              reading.hasRole !== used.hasRole ||
              reading.recentActivity !== used.recentActivity))
        )
          return false
        beforeDay = reading.day
      }
    }
    if (card.columbusReadings !== undefined) {
      if (
        !balanced ||
        card.roleId !== 'columbus' ||
        !used ||
        !Array.isArray(card.columbusReadings) ||
        card.columbusReadings.length < 1 ||
        card.columbusReadings.length > 2
      )
        return false
      let beforeDay = day + 1
      for (const [index, raw] of card.columbusReadings.entries()) {
        const reading = asObject(raw)
        if (
          !reading ||
          !validCastleRoleDay(reading.day, beforeDay - 1) ||
          !validCastleRoleUse(reading, 'columbus', card.guestId, seats, day, true) ||
          (index === 0 &&
            (reading.day !== usedDay ||
              JSON.stringify(reading.guestIds) !== JSON.stringify(used.guestIds) ||
              reading.hasBetrayer !== used.hasBetrayer))
        )
          return false
        beforeDay = reading.day
      }
    }
    if (
      card.previousUse !== undefined &&
      ((card.roleId !== 'mayor' && card.roleId !== 'politician') ||
        !used ||
        typeof usedDay !== 'number' ||
        !validCastleRoleUse(
          card.previousUse,
          card.roleId,
          card.guestId,
          seats,
          usedDay - 1,
          balanced
        ))
    )
      return false
    roles.push(card.roleId)
    guests.add(card.guestId)
  }
  const humanRole = value.map(asObject).find((card) => card?.guestId === humanId)?.roleId
  return balanced
    ? compatibleBalancedCastleRoles(roles, isCastleRoleId(humanRole) ? humanRole : undefined)
    : compatibleCastleRoleLineup(roles)
}

function validNightCastleEffect(run: Run): boolean {
  const night = run.private.pendingNight
  if (!night || night.castleEffect === undefined) return true
  const effect = asObject(night.castleEffect)
  if (!effect || !run.options.castleRoles || night.recruitedId !== undefined) return false
  const { targetId } = night
  const living = (id: unknown) => run.seats.some((seat) => seat.id === id && !seat.exit)
  const spent = (roleId: CastleRoleId) =>
    run.private.castleRoles?.some(
      (card) => card.roleId === roleId && card.status === 'used' && card.used?.day === run.day
    )
  if (effect.kind === 'good-witch')
    return Boolean(
      targetId === null && !night.blocked && !run.private.conclaveVote && spent('good-witch')
    )
  if (effect.kind === 'illusionist')
    return Boolean(
      living(targetId) &&
      living(effect.originalTargetId) &&
      effect.originalTargetId !== targetId &&
      effect.originalTargetId !== run.immunityId &&
      spent('illusionist')
    )
  return (
    effect.kind === 'cursed' &&
    night.blocked &&
    typeof targetId === 'string' &&
    Boolean(
      castleRoleFor(run, targetId)?.roleId === 'cursed' &&
      eligibleCastleRole(run, targetId, 'cursed')
    )
  )
}

function validSealedBallot(run: Run, ids: Set<string>) {
  const night = run.private.pendingNight
  if (!night || night.sealedBallot === undefined) return true
  const ballot = asObject(night.sealedBallot)
  if (!ballot || typeof ballot.voterId !== 'string' || typeof ballot.targetId !== 'string')
    return false
  const shortlist = ballot.shortlist
  const original =
    night.castleEffect?.kind === 'illusionist'
      ? night.castleEffect.originalTargetId
      : night.targetId
  return (
    run.phase === 'night-resolved' &&
    !night.recruitedId &&
    !run.private.conclaveVote &&
    run.options.castleRoles === true &&
    run.private.hiddenBetrayerIds?.includes(ballot.voterId) === true &&
    castleRoleFor(run, ballot.voterId)?.roleId === 'secret-betrayer' &&
    run.seats.some(({ id, exit }) => id === ballot.voterId && !exit) &&
    validIds(shortlist, ids, 1, 4) &&
    (shortlist as string[]).includes(ballot.targetId) &&
    (shortlist as string[]).every(
      (id) =>
        id !== run.immunityId &&
        !run.private.betrayers.includes(id) &&
        run.seats.some((seat) => seat.id === id && !seat.exit)
    ) &&
    original === ballot.targetId
  )
}

function validRecruitment(run: Run, raw: unknown, ids: Set<string>) {
  if (raw === undefined) return true
  const state = asObject(raw)
  if (
    !state ||
    (run.ruleset === 'balanced-v2' && state.invitationUsed !== undefined) ||
    (state.invitationUsed !== undefined && state.invitationUsed !== true) ||
    (state.ultimatumUsed !== undefined && state.ultimatumUsed !== true) ||
    !validIds(state.invitedIds, ids, 0, 2) ||
    (state.invitedIds as string[]).length !==
      Number(Boolean(state.invitationUsed)) + Number(Boolean(state.ultimatumUsed))
  )
    return false
  if (
    state.rejectedProposalDay !== undefined &&
    (typeof state.rejectedProposalDay !== 'number' ||
      !Number.isSafeInteger(state.rejectedProposalDay) ||
      state.rejectedProposalDay < 1 ||
      state.rejectedProposalDay > run.day)
  )
    return false
  if (state.anonymousClaim !== undefined) {
    const claim = asObject(state.anonymousClaim)
    if (
      !claim ||
      !state.invitationUsed ||
      !(state.invitedIds as string[]).includes(run.humanId) ||
      typeof claim.day !== 'number' ||
      !Number.isSafeInteger(claim.day) ||
      claim.day < 1 ||
      claim.day > run.day ||
      (claim.sharedWith !== undefined &&
        (typeof claim.sharedWith !== 'string' ||
          claim.sharedWith === run.humanId ||
          !ids.has(claim.sharedWith)))
    )
      return false
  }
  const living = run.seats.filter(({ exit }) => !exit)
  const actors = activeBetrayerIds(run)
  if (state.ultimatumAnswer !== undefined) {
    const answer = asObject(state.ultimatumAnswer)
    if (
      !answer ||
      !state.ultimatumUsed ||
      state.pending !== undefined ||
      run.private.humanRecruitmentOffered ||
      answer.day !== run.day ||
      typeof answer.accepted !== 'boolean' ||
      living.length < ULTIMATUM_MIN_CAST ||
      answer.recruiterId === answer.targetId ||
      !(state.invitedIds as string[]).some((id) => id === answer.targetId) ||
      !living.some(({ id }) => id === answer.targetId) ||
      !actors.some((id) => id === answer.recruiterId) ||
      actors.some((id) => id === answer.targetId) !== answer.accepted ||
      (run.phase !== 'night' && run.phase !== 'night-resolved')
    )
      return false
    if (!answer.accepted) {
      const night = run.private.pendingNight
      return (
        run.phase === 'night-resolved' &&
        night?.ultimatumRefused === true &&
        night.targetId === answer.targetId
      )
    }
    return true
  }
  if (state.pending === undefined) return true
  const offer = asObject(state.pending)
  return Boolean(
    offer &&
    (run.ruleset !== 'balanced-v2' ||
      (offer.kind === 'ultimatum' && living.length >= 10 && run.private.betrayers.length < 4)) &&
    run.phase === 'night' &&
    !run.private.conclaveVote &&
    !run.private.humanRecruitmentOffered &&
    offer.targetId === run.humanId &&
    (state.invitedIds as string[]).includes(run.humanId) &&
    living.some(({ id }) => id === offer.targetId) &&
    run.immunityId !== offer.targetId &&
    !actors.includes(run.humanId) &&
    actors.some((id) => id === offer.recruiterId) &&
    (offer.kind === 'invitation'
      ? state.invitationUsed && actors.length === 2 && living.length > FINALE_CAST_SIZE + 1
      : offer.kind === 'ultimatum' &&
        state.ultimatumUsed &&
        actors.length === 1 &&
        living.length > FINALE_CAST_SIZE)
  )
}

function validHumanRecruitmentAnswer(run: Run) {
  const night = run.private.pendingNight
  const kind = night?.humanRecruitmentKind
  if (kind === undefined) return true
  const recruitment = run.private.recruitment
  if (!night || night.blocked || recruitment?.invitedIds.at(-1) !== run.humanId) return false
  if (
    kind === 'invitation'
      ? !recruitment.invitationUsed
      : kind !== 'ultimatum' || !recruitment.ultimatumUsed
  )
    return false
  if (night.recruitedId === run.humanId) return night.targetId === null && !night.ultimatumRefused
  return (
    night.recruitmentOutcome === 'declined' &&
    (kind === 'invitation'
      ? night.targetId === null && !night.ultimatumRefused
      : night.targetId === run.humanId && night.ultimatumRefused === true)
  )
}

function validLoyalSweep(run: Run, raw: unknown) {
  if (raw === undefined) return true
  const sweep = asObject(raw)
  if (!sweep || activeBetrayerIds(run).length) return false
  if (run.phase === 'final-challenge') return sweep.finalists === undefined
  const active = new Set(run.seats.filter(({ exit }) => !exit).map(({ id }) => id))
  const count = Math.min(FINALE_CAST_SIZE, active.size)
  return (
    (run.phase === 'end-vote' || run.phase === 'settled') &&
    validIds(sweep.finalists, active, count, count)
  )
}

function validEngagement(value: unknown, ids: Set<string>, day: number) {
  if (value === undefined) return true
  if (!Array.isArray(value) || value.length > 24) return false
  const sources = new Set<string>()
  return value.every((note) => {
    if (
      !note ||
      typeof note.source !== 'string' ||
      note.source.length > 100 ||
      sources.has(note.source)
    )
      return false
    sources.add(note.source)
    return (
      Number.isInteger(note.day) &&
      note.day > 0 &&
      note.day <= day &&
      (note.kind === 'forfeited'
        ? note.guestId === undefined
        : (note.kind === 'passed' || note.kind === 'talked') && ids.has(note.guestId))
    )
  })
}

function validSeasonPotPayouts(run: Run): boolean {
  // A new-season Wallet credit must be backed by an actual winner's share of the settled pot.
  if (run.prizeRulesVersion !== 2) return true
  if (run.phase !== 'settled') return run.result === undefined
  const result = run.result
  const payouts = asObject(result?.payouts)
  if (!result || !payouts) return false
  const entries = Object.entries(payouts)
  if (result.winningRole === 'none')
    return entries.length === 0 && result.reason === 'betrayers-only'
  if (!entries.length || (result.winningRole !== 'loyal' && result.winningRole !== 'betrayer'))
    return false
  const base = Math.floor(run.pot / entries.length)
  let extras = 0
  for (const [id, amount] of entries) {
    if (
      !run.seats.some((seat) => seat.id === id && !seat.exit) ||
      run.private.betrayers.includes(id) !== (result.winningRole === 'betrayer') ||
      (amount !== base && amount !== base + 1)
    )
      return false
    if (amount !== base) extras++
  }
  return extras === run.pot % entries.length
}

function validPendingPrize(run: Run): boolean {
  if (run.prizeRulesVersion !== undefined && run.prizeRulesVersion !== 2) return false
  const prize = run.pendingChallengePrize
  if (prize === undefined) return true
  if (
    !prize ||
    run.prizeRulesVersion !== 2 ||
    prize.day !== run.day ||
    prize.id !== challengePrizeId(run.id, run.day, prize.phase) ||
    !(
      (prize.phase === 'immunity' && run.phase === 'after-immunity') ||
      (prize.phase === 'safety' && run.phase === 'shield-deals') ||
      (prize.phase === 'final-challenge' &&
        (run.phase === 'end-vote' ||
          (run.ruleset === 'balanced-v2' && run.phase === 'final-banishment')))
    ) ||
    !Array.isArray(run.challengeHistory) ||
    run.challengeHistory.at(-1) !== prize.gameKey
  )
    return false
  const rule = getChallengePrizeRule(prize.gameKey, prize.phase, Boolean(run.loyalSweep))
  return Boolean(
    rule &&
    prize.cap === rule.cap &&
    Number.isSafeInteger(prize.amount) &&
    prize.amount >= 0 &&
    Number.isSafeInteger(run.pot + prize.amount) &&
    (prize.cap === null || prize.amount <= prize.cap) &&
    Array.isArray(prize.lines) &&
    prize.lines.length > 0 &&
    prize.lines.every(
      (line) =>
        line &&
        typeof line.label === 'string' &&
        line.label.trim() &&
        (line.detail === undefined || typeof line.detail === 'string') &&
        Number.isSafeInteger(line.amount) &&
        line.amount >= 0
    ) &&
    prize.lines.reduce((sum, line) => sum + line.amount, 0) === prize.amount
  )
}

function isRun(value: unknown): value is Run {
  const item = asObject(value)
  if (
    !item ||
    item.edition !== 'betrayals' ||
    item.version !== RULES_VERSION ||
    (item.ruleset !== undefined && item.ruleset !== 'balanced-v2')
  )
    return false
  if (
    typeof item.id !== 'string' ||
    !item.id ||
    (item.seasonNumber !== undefined && !validSeasonNumber(item.seasonNumber)) ||
    typeof item.revision !== 'number' ||
    !Number.isSafeInteger(item.revision) ||
    item.revision < 0 ||
    typeof item.day !== 'number' ||
    !Number.isSafeInteger(item.day) ||
    item.day < 1 ||
    !PHASES.some((phase) => phase === item.phase) ||
    !Number.isSafeInteger(item.publicSeed) ||
    typeof item.pot !== 'number' ||
    !Number.isSafeInteger(item.pot) ||
    item.pot < 0 ||
    !Array.isArray(item.social) ||
    !Array.isArray(item.seats) ||
    item.seats.length !== CAST_SIZE ||
    !item.seats.every(validSeat)
  ) {
    return false
  }

  const ids = new Set(item.seats.map(({ id }) => id))
  const options = asObject(item.options)
  const hidden = asObject(item.private)
  const pendingTable = asObject(hidden?.pendingTable)
  const pendingNight = asObject(hidden?.pendingNight)
  const departurePower = asObject(hidden?.departurePower)
  const lastShieldSave = asObject(hidden?.lastShieldSave)
  const lastTable = asObject(item.lastTable)
  const sway = asObject(item.tableSway)
  const reports = asObject(item.investigation)?.reports
  const adBreak = asObject(item.pendingAdBreak)
  return Boolean(
    ids.size === CAST_SIZE &&
    typeof item.humanId === 'string' &&
    ids.has(item.humanId) &&
    validDayFlow(item.dayFlow, ids, item.day, reports) &&
    validFirstSeasonOpening(item.firstSeasonOpening, value as Run) &&
    validPendingPrize(value as Run) &&
    validSeasonPotPayouts(value as Run) &&
    validBetrayalsEconomy(item.economy, value as Run) &&
    (item.pendingAdBreak === undefined ||
      (adBreak &&
        typeof adBreak.id === 'string' &&
        adBreak.id.length > 0 &&
        adBreak.runId === item.id &&
        typeof adBreak.day === 'number' &&
        Number.isSafeInteger(adBreak.day) &&
        adBreak.day >= 1 &&
        adBreak.day <= item.day &&
        ['banishment', 'murder', 'final-vote'].includes(adBreak.kind as string))) &&
    options &&
    (options.castleRoles === undefined || typeof options.castleRoles === 'boolean') &&
    ['off', 'casual', 'tv', 'adult'].some((preset) => preset === options.realityMode) &&
    hidden &&
    // Include previous-season saves with the old recruitment window and Castle Role conversions.
    validIds(
      hidden.betrayers,
      ids,
      MIN_BETRAYERS,
      item.ruleset === 'balanced-v2' ? 4 : MAX_BETRAYERS + LEGACY_RECRUITMENT_END_DAY + 2
    ) &&
    (hidden.humanConclaveGuestIds === undefined ||
      (validIds(
        hidden.humanConclaveGuestIds,
        new Set(hidden.betrayers as string[]),
        1,
        CAST_SIZE
      ) &&
        (hidden.humanConclaveGuestIds as string[]).includes(item.humanId))) &&
    validBetrayerConfrontations(
      hidden.betrayerConfrontations,
      hidden.humanConclaveGuestIds,
      item.humanId,
      item.day
    ) &&
    validRecruitment(value as Run, hidden.recruitment, ids) &&
    validLoyalSweep(value as Run, item.loyalSweep) &&
    validFinaleHistory(value as Run) &&
    (options.castleRoles === true
      ? validCastleRoles(
          hidden.castleRoles,
          ids,
          new Set(hidden.betrayers as string[]),
          item.day,
          item.humanId,
          item.ruleset === 'balanced-v2'
        )
      : hidden.castleRoles === undefined) &&
    (hidden.departurePower === undefined ||
      (options.castleRoles === true &&
        departurePower &&
        (departurePower.roleId === 'last-will' || departurePower.roleId === 'kamikaze') &&
        departurePower.guestId === item.humanId &&
        item.seats.some(({ id, exit }) => id === departurePower.guestId && !!exit) &&
        validIds(departurePower.protectedIds, ids, 0, CAST_SIZE) &&
        castleRoleFor(value as Run, item.humanId)?.roleId === departurePower.roleId)) &&
    (hidden.recruitmentSeed === undefined || Number.isSafeInteger(hidden.recruitmentSeed)) &&
    (hidden.humanRecruitmentOffered === undefined ||
      (hidden.humanRecruitmentOffered === true &&
        hidden.conclaveVote === undefined &&
        recruitmentFor(value as Run, item.humanId)?.kind === 'offer')) &&
    (hidden.hiddenBetrayerIds === undefined ||
      validIds(hidden.hiddenBetrayerIds, new Set(hidden.betrayers as string[]), 0, 4)) &&
    validConclaveVote(
      hidden.conclaveVote,
      item.phase,
      ids,
      (hidden.betrayers as string[]).filter((id) => !isConcealedSecretBetrayer(value as Run, id)),
      (value as Run).private.castleRoles?.find(
        ({ used }) => used?.roleId === 'alpha-betrayer' && used.day === item.day
      )?.guestId
    ) &&
    validIds(hidden.nightShieldIds, ids, 0, 2, false) &&
    (hidden.nightShieldAwardIds === undefined || validIds(hidden.nightShieldAwardIds, ids, 1, 2)) &&
    (hidden.lastShieldSave === undefined ||
      (lastShieldSave &&
        typeof lastShieldSave.id === 'string' &&
        ids.has(lastShieldSave.id) &&
        typeof lastShieldSave.day === 'number' &&
        Number.isSafeInteger(lastShieldSave.day) &&
        lastShieldSave.day >= 2 &&
        lastShieldSave.day <= item.day)) &&
    validShieldConversations(item.social, ids, item.day) &&
    validTablePressure(item.social, ids, item.day) &&
    validLiveConnections(item.social, ids, item.day, item.humanId) &&
    validRoleDisclosures(item.social, ids, item.day, item.humanId, hidden.castleRoles) &&
    (item.runoffIds === undefined || validIds(item.runoffIds, ids, 2, CAST_SIZE)) &&
    (item.tableRound === undefined || validTableRound(item.tableRound)) &&
    validTableCount(item.tableCount, ids) &&
    (item.tableFirstBallots === undefined ||
      validTableCount({ round: 1, ballots: item.tableFirstBallots, tiedIds: [] }, ids)) &&
    (lastTable?.firstBallots === undefined ||
      validTableCount({ round: 1, ballots: lastTable.firstBallots, tiedIds: [] }, ids)) &&
    (item.tableDeadline === undefined ||
      (typeof item.tableDeadline === 'number' &&
        Number.isSafeInteger(item.tableDeadline) &&
        item.tableDeadline > 0 &&
        item.phase === 'round-table' &&
        item.tableSway === undefined &&
        item.tableCount === undefined &&
        item.runoffIds === undefined)) &&
    (lastTable?.revealedBallots === undefined ||
      (Array.isArray(lastTable.revealedBallots) &&
        validTableCount({ round: 1, ballots: lastTable.revealedBallots, tiedIds: [] }, ids))) &&
    validInvestigation(item.investigation, ids, item.humanId, item.day) &&
    validCastleMoments(item.castleMoments, ids, item.humanId, item.day, item.investigation) &&
    validTableArguments(item.tableArguments, ids, item.humanId, reports) &&
    validTableArguments(lastTable?.campaigns, ids, item.humanId, reports) &&
    validCaseReviews(item.caseReviews, ids, item.day) &&
    validWitnessLead(item.witnessLead, ids, item.day) &&
    (item.tableSway == null ||
      (sway &&
        typeof sway.targetId === 'string' &&
        ids.has(sway.targetId) &&
        (sway.tone === 'careful' || sway.tone === 'forceful') &&
        (sway.investigation === undefined ||
          (sway.stance === undefined && sway.evidence === undefined)) &&
        validInvestigationChoice(sway.investigation, sway.targetId, reports) &&
        (sway.stance === undefined || sway.stance === 'question' || sway.stance === 'defend') &&
        (sway.evidence === undefined ||
          ((sway.evidence === 'call-witness' || sway.evidence === 'name-source') &&
            asObject(item.witnessLead)?.day === item.day &&
            asObject(item.witnessLead)?.suspectId === sway.targetId &&
            (sway.evidence !== 'call-witness' ||
              asObject(item.witnessLead)?.promised === true))))) &&
    validSafetyStandings(hidden.safetyStandings, ids, item.day) &&
    validVotePlans(item.votePlans, ids, item.day, item.humanId) &&
    (item.challengeHistory === undefined ||
      (Array.isArray(item.challengeHistory) &&
        item.challengeHistory.every((key) => typeof key === 'string'))) &&
    validEngagement(item.engagement, ids, item.day) &&
    validIncomingResponses(
      item.incomingResponses,
      item.day,
      ids,
      item.firstSeasonOpening ? openingReceipt({ id: item.id }, 'breakfast') : undefined
    ) &&
    (item.activity === undefined ||
      (Array.isArray(item.activity) &&
        item.activity.every((value) => {
          const entry = asObject(value)
          return (
            entry &&
            typeof entry.day === 'number' &&
            Number.isSafeInteger(entry.day) &&
            entry.day >= 1 &&
            entry.day <= Number(item.day) &&
            typeof entry.text === 'string' &&
            ['season', 'vote', 'departure', 'conversation'].some((kind) => kind === entry.kind)
          )
        }))) &&
    validSocialWallets(item.socialWallets, ids, item.day) &&
    validLiveEnergyReceipts(item.liveEnergyReceipts, item.day) &&
    (item.fireVotes === undefined ||
      (Array.isArray(item.fireVotes) &&
        (item.fireVotes.length > FINAL_SURVIVOR_COUNT ||
          (item.fireVotes.length === FINAL_SURVIVOR_COUNT &&
            fireRulesFor(value as Run) === 'betrayers-only')) &&
        item.fireVotes.length <= FINALE_CAST_SIZE &&
        new Set(item.fireVotes.map((value) => asObject(value)?.voterId)).size ===
          item.fireVotes.length &&
        item.fireVotes.every((value) => {
          const vote = asObject(value)
          return (
            typeof vote?.voterId === 'string' &&
            ids.has(vote.voterId) &&
            (vote.choice === 'end' || vote.choice === 'banish')
          )
        }))) &&
    (item.presentation === undefined ||
      (Array.isArray(item.presentation) &&
        item.presentation.length > 0 &&
        item.presentation.length <= 4 &&
        item.presentation.every((cue) => PRESENTATION_CUES.some((valid) => valid === cue)) &&
        (!item.presentation.includes('fire-verdict') || Array.isArray(item.fireVotes)) &&
        (!item.presentation.includes('recruitment-offer') ||
          (item.presentation.length === 1 &&
            hidden.recruitment !== undefined &&
            Boolean((value as Run).private.recruitment?.pending))) &&
        (!item.presentation.includes('recruitment-answer') ||
          (item.presentation.length === 1 &&
            Boolean(recruitmentAnswerFor(value as Run, item.humanId)))))) &&
    (item.phase === 'table-reveal'
      ? pendingTable &&
        typeof pendingTable.banishedId === 'string' &&
        ids.has(pendingTable.banishedId) &&
        typeof pendingTable.blind === 'boolean' &&
        typeof pendingTable.tiedByDraw === 'boolean' &&
        asObject(pendingTable.tally)
      : hidden.pendingTable === undefined) &&
    (item.phase === 'night-resolved'
      ? pendingNight &&
        typeof pendingNight.blocked === 'boolean' &&
        (pendingNight.byDraw === undefined || typeof pendingNight.byDraw === 'boolean') &&
        (pendingNight.filmPlayed === undefined || typeof pendingNight.filmPlayed === 'boolean') &&
        (pendingNight.recruitedId === undefined ||
          ((item.day < LEGACY_RECRUITMENT_END_DAY ||
            (value as Run).private.recruitment?.invitedIds.includes(
              pendingNight.recruitedId as string
            )) &&
            pendingNight.recruitedId === (hidden.betrayers as string[]).at(-1) &&
            pendingNight.recruitedId !== pendingNight.targetId &&
            item.seats.some(({ id, exit }) => id === pendingNight.recruitedId && !exit))) &&
        (pendingNight.targetId === null ||
          (typeof pendingNight.targetId === 'string' && ids.has(pendingNight.targetId))) &&
        (pendingNight.recruitmentOutcome === undefined ||
          ((pendingNight.recruitmentOutcome === 'declined' ||
            pendingNight.recruitmentOutcome === 'blocked') &&
            pendingNight.recruitedId === undefined &&
            pendingNight.castleEffect === undefined)) &&
        (pendingNight.ultimatumRefused === undefined ||
          (pendingNight.ultimatumRefused === true &&
            !pendingNight.blocked &&
            typeof pendingNight.targetId === 'string' &&
            pendingNight.recruitmentOutcome === 'declined')) &&
        validHumanRecruitmentAnswer(value as Run) &&
        validNightCastleEffect(value as Run) &&
        validSealedBallot(value as Run, ids)
      : hidden.pendingNight === undefined) &&
    (item.immunityId === undefined ||
      (typeof item.immunityId === 'string' && ids.has(item.immunityId)))
  )
}

export function saveRun(storage: StorageAdapter, profileId: string, run: Run): void {
  storage.setItem(runStorageKey(profileId), JSON.stringify(run))
}

export function abandonRun(storage: StorageAdapter, profileId: string, run: Run): void {
  storage.setItem(
    runStorageKey(profileId),
    JSON.stringify({ edition: 'betrayals', abandonedSeasonNumber: run.seasonNumber ?? 1 })
  )
}

function removeLegacyAudienceState(savedRun: Run): Run {
  const legacy = savedRun as Run & {
    options: Run['options'] & { publicMode?: boolean }
    publicShield?: unknown
    publicShieldDecisionDay?: unknown
    audienceApproval?: unknown
  }
  if (
    !('publicMode' in legacy.options) &&
    !('publicShield' in legacy) &&
    !('publicShieldDecisionDay' in legacy) &&
    !('audienceApproval' in legacy)
  ) {
    return savedRun
  }
  const run = { ...legacy, options: { ...legacy.options } }
  const needsVotePlans = run.phase === 'after-immunity' && run.options.publicMode === true
  delete run.options.publicMode
  delete run.publicShield
  delete run.publicShieldDecisionDay
  delete run.audienceApproval
  const plans = run.votePlans
  if (plans?.kind === 'change' && plans.previousTargetId !== run.immunityId) {
    run.votePlans = { day: plans.day, kind: 'check-in', contacts: plans.contacts }
  }
  if (run.activity) {
    run.activity = run.activity.filter(
      ({ kind, text }) => kind !== 'season' || !text.endsWith(' received the Public Shield.')
    )
  }
  return needsVotePlans ? prepareVotePlans(run) : run
}

function removeLegacyClairvoyant(value: unknown): unknown {
  const saved = asObject(value)
  const hidden = asObject(saved?.private)
  if (!saved || !hidden || !Array.isArray(hidden.castleRoles)) return value

  const activeRoles = hidden.castleRoles.filter(
    (entry: unknown) => asObject(entry)?.roleId !== 'clairvoyant'
  )
  // Only one Clairvoyant could be dealt in a valid older season.
  if (hidden.castleRoles.length - activeRoles.length > 1) return value
  hidden.castleRoles = activeRoles
  for (const entry of activeRoles) {
    const card = asObject(entry)
    const used = asObject(card?.used)
    if (card?.roleId === 'last-will' && used?.revealedRole === 'clairvoyant') {
      delete used.revealedRole
    }
  }

  if (Array.isArray(saved.activity)) {
    for (const entry of saved.activity) {
      const row = asObject(entry)
      if (
        row?.kind === 'season' &&
        typeof row.text === 'string' &&
        row.text.startsWith('Last Will revealed ') &&
        row.text.endsWith(' with the Clairvoyant role.')
      ) {
        row.text = row.text.replace(/ with the Clairvoyant role\.$/, '.')
      }
    }
  }
  return value
}

function normalizeLegacyRun(value: unknown): unknown {
  const saved = asObject(value)
  if (Array.isArray(saved?.social)) {
    for (const note of saved.social) {
      const entry = asObject(note)
      if (
        entry?.kind === 'consult-alliance' &&
        (entry.consultation === 'public-shield' || entry.consultation === 'waiting-for-shield')
      ) {
        entry.consultation = 'banishment'
      }
    }
  }
  return removeLegacyClairvoyant(value)
}

function restoreSeasonRewards(run: Run): SeasonRewards | undefined {
  const saved = asObject(run.seasonRewards)
  if (!saved) return
  function restoreCheckpoint(type: 'day' | 'table') {
    const candidate = normalizeLegacyRun(saved?.[type])
    if (
      isRun(candidate) &&
      candidate.seasonRewards === undefined &&
      candidate.presentation === undefined &&
      candidate.pendingAdBreak === undefined &&
      validSeasonCheckpoint(candidate, run, type)
    ) {
      return removeLegacyAudienceState(candidate)
    }
  }
  return {
    day: restoreCheckpoint('day'),
    table: restoreCheckpoint('table'),
    finaleRevealed: run.phase === 'settled' && saved.finaleRevealed === true,
    ...(run.phase === 'settled' && saved.rewindDeclined === true ? { rewindDeclined: true } : {}),
  }
}

export function restoreRun(storage: StorageAdapter, profileId: string): Restore {
  let value: string | null
  try {
    value = storage.getItem(runStorageKey(profileId))
  } catch {
    return { status: 'unavailable' }
  }
  if (value === null) return { status: 'empty' }
  try {
    const candidate = normalizeLegacyRun(JSON.parse(value))
    const record = asObject(candidate)
    if (record?.edition === 'betrayals' && validSeasonNumber(record.abandonedSeasonNumber)) {
      return { status: 'empty', lastSeasonNumber: record.abandonedSeasonNumber }
    }
    if (!isRun(candidate)) return { status: 'incompatible' }
    const run = removeLegacyAudienceState(candidate)
    const seasonRewards = restoreSeasonRewards(run)
    return {
      status: 'ready',
      run: {
        ...run,
        ...(run.seasonRewards !== undefined ? { seasonRewards } : {}),
        socialWallets:
          run.socialWallets ?? initializeSocialWallets(run.seats, run.day, run.options.realityMode),
      },
    }
  } catch {
    return { status: 'incompatible' }
  }
}
