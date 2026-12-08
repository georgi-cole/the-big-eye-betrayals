import { getCastlePersonality } from './characterPersonality.ts'
import { createCastleJudgment } from './castleJudgment.ts'
import { CASTLE_ROLE_CATALOG, castleRoleFor, extrasenseReadingsFor } from './castleRoles.ts'
import { mediumReturnOpinion } from './mediumReturnOpinion.ts'
import { getSocialView, hasAlliance, relationship } from './perception.ts'
import { roleConversationOpen } from './roleDisclosure.ts'
import { roleConversationAdvice } from './roleJudgment.ts'
import { roleStrategyIdeas, roleStrategyRequest } from './roleStrategyRules.ts'
import type { RoleStrategyId, RoleStrategyRequest } from './roleStrategyRules.ts'
import { isCurrentCommand } from './run.ts'
import type { CommandToken, Run, SocialEntry } from './run.ts'

export type RoleCoordinationMove =
  | { kind: 'share-reading'; night: number }
  | { kind: 'answer-reading'; answer: 'share' | 'unchecked' | 'pass' | 'consider' }
  | { kind: 'request-ward'; targetId: string }
  | { kind: 'role-strategy'; id: RoleStrategyId; targetId?: string }

type StrategyReply = NonNullable<SocialEntry['roleStrategyReply']>

export function recordedRoleStrategy(run: Run, guestId: string, id: RoleStrategyId) {
  return run.social.some(
    (entry) =>
      entry.kind === 'castle-role-strategy' &&
      entry.day === run.day &&
      entry.actorId === run.humanId &&
      entry.recipientId === guestId &&
      entry.roleStrategyId === id
  )
}

function informedAboutExtrasense(run: Run, guestId: string) {
  return run.social.some(
    ({ kind, actorId, recipientId, disclosedRole }) =>
      kind === 'reveal-castle-role' &&
      actorId === run.humanId &&
      recipientId === guestId &&
      disclosedRole === 'extrasense'
  )
}

function doctorClaim(run: Run, guestId: string) {
  return (
    run.social.find(
      ({ kind, actorId, recipientId }) =>
        kind === 'ask-special-role' && actorId === run.humanId && recipientId === guestId
    )?.roleClaim === 'doctor'
  )
}

function extrasenseQuestion(
  run: Run,
  guestId: string,
  readings: ReturnType<typeof extrasenseReadingsFor>
) {
  const activeRole = castleRoleFor(run, run.humanId)
  if (
    activeRole?.status === 'retired' ||
    run.phase === 'night-resolved' ||
    run.social.some(
      ({ kind, day, actorId, recipientId }) =>
        kind === 'answer-extrasense-question' &&
        day === run.day &&
        actorId === run.humanId &&
        recipientId === guestId
    )
  )
    return

  const judgment = createCastleJudgment(run, guestId)
  const ids = run.seats.flatMap(({ id, exit }) =>
    id === run.humanId || id === guestId || exit ? [] : [id]
  )
  const target = judgment.rank('extrasense', ids).find(({ evidence }) => evidence !== 'verified')
  if (!target) return

  // The guest picks a question from what they know. The human's undisclosed readings
  // only change which replies the human can choose.
  const latest = readings.find((reading) => reading.targetId === target.id)
  return {
    targetId: target.id,
    latest,
    suggestsCheck:
      !latest && (target.evidence !== 'thin' || judgment.roll('extrasense:ask') < 0.53),
  }
}

export function roleFollowUpFor(run: Run, guestId: string, dramaMode: boolean) {
  if (
    !dramaMode ||
    !roleConversationOpen(run) ||
    guestId === run.humanId ||
    !run.seats.some(({ id, exit }) => id === guestId && !exit)
  )
    return

  const knowsExtrasense = informedAboutExtrasense(run, guestId)
  const claimsDoctor = doctorClaim(run, guestId)
  const strategies = roleStrategyIdeas(run, guestId).filter(
    ({ id }) => !recordedRoleStrategy(run, guestId, id)
  )
  if (!knowsExtrasense && !claimsDoctor && !strategies.length) return

  const readings = knowsExtrasense ? extrasenseReadingsFor(castleRoleFor(run, run.humanId)) : []
  const shareableReadings = readings.filter(
    ({ day: night, targetId }) =>
      !run.social.some(
        ({ kind, day, actorId, recipientId, suspectId, roleReadingNight }) =>
          (kind === 'share-extrasense-reading' || kind === 'answer-extrasense-question') &&
          day === run.day &&
          actorId === run.humanId &&
          recipientId === guestId &&
          suspectId === targetId &&
          roleReadingNight === night
      )
  )
  const question = knowsExtrasense ? extrasenseQuestion(run, guestId, readings) : undefined
  const request = run.social.find(
    ({ kind, actorId, recipientId, day }) =>
      kind === 'request-doctor-ward' &&
      actorId === run.humanId &&
      recipientId === guestId &&
      day === run.day
  )
  const wardTargets =
    claimsDoctor &&
    run.phase !== 'night-resolved' &&
    !run.phase.startsWith('final-') &&
    run.phase !== 'end-vote' &&
    !request
      ? run.seats.filter(({ exit }) => !exit)
      : []
  return {
    readings: shareableReadings,
    question,
    wardTargets,
    requestedWardFor: request?.suspectId,
    strategies,
  }
}

export function applyRoleCoordinationMove(
  run: Run,
  token: CommandToken,
  guestId: string,
  move: RoleCoordinationMove,
  dramaMode: boolean
): Run {
  if (!isCurrentCommand(run, token)) return run
  const options = roleFollowUpFor(run, guestId, dramaMode)
  if (!options) return run
  const participants = { day: run.day, actorId: run.humanId, recipientId: guestId }
  let entry: SocialEntry
  if (move.kind === 'role-strategy') {
    const idea = options.strategies.find(({ id }) => id === move.id)
    if (
      !idea ||
      (idea.targetIds ? !move.targetId || !idea.targetIds.includes(move.targetId) : move.targetId)
    )
      return run
    const opinion = idea.id === 'medium-consult' ? mediumReturnOpinion(run, guestId) : undefined
    const suspectId = opinion?.targetId ?? move.targetId ?? idea.suggestedId
    const advice = opinion
      ? undefined
      : roleConversationAdvice(run, guestId, idea.id, suspectId, idea.surveyBetrayer)
    entry = {
      ...participants,
      kind: 'castle-role-strategy',
      roleStrategyId: idea.id,
      ...(opinion ? { roleStrategyReturnReason: opinion.reason } : {}),
      ...(advice && { roleStrategyJudgment: advice }),
      ...(suspectId !== undefined ? { suspectId } : {}),
      ...(idea.surveyBetrayer !== undefined
        ? { roleStrategySurveyBetrayer: idea.surveyBetrayer }
        : {
            roleStrategyReply: idea.promise
              ? 'promise'
              : idea.id === 'introvert-arrange' && advice?.reaction === 'hold'
                ? 'decline'
                : 'consider',
          }),
    }
  } else if (move.kind === 'share-reading') {
    const reading = options.readings.find(({ day }) => day === move.night)
    if (!reading) return run
    entry = {
      ...participants,
      kind: 'share-extrasense-reading',
      suspectId: reading.targetId,
      roleReadingNight: reading.day,
      roleReadingHasRole: reading.hasRole,
    }
  } else if (move.kind === 'answer-reading') {
    const question = options.question
    if (
      !question ||
      (move.answer === 'share' && !question.latest) ||
      (move.answer === 'unchecked' && (question.latest || question.suggestsCheck)) ||
      (move.answer === 'consider' && !question.suggestsCheck)
    )
      return run
    entry = {
      ...participants,
      kind: 'answer-extrasense-question',
      suspectId: question.targetId,
      ...(move.answer === 'share'
        ? { roleReadingNight: question.latest?.day, roleReadingHasRole: question.latest?.hasRole }
        : { roleQuestionReply: move.answer }),
    }
  } else {
    if (!options.wardTargets.some(({ id }) => id === move.targetId)) return run
    entry = {
      ...participants,
      kind: 'request-doctor-ward',
      suspectId: move.targetId,
      roleStrategyJudgment: roleConversationAdvice(run, guestId, 'doctor-ward', move.targetId),
    }
  }
  return { ...run, revision: run.revision + 1, social: [...run.social, entry] }
}

export function applyRoleStrategyReply(
  run: Run,
  token: CommandToken,
  guestId: string,
  request: RoleStrategyRequest,
  reply: StrategyReply
): Run {
  if (!isCurrentCommand(run, token) || recordedRoleStrategy(run, guestId, request.id)) return run
  const live = roleStrategyRequest(run, guestId)
  if (
    !live ||
    live.id !== request.id ||
    live.suggestedId !== request.suggestedId ||
    live.surveyBetrayer !== undefined ||
    (reply === 'promise' && !live.promise)
  )
    return run
  const entry: SocialEntry = {
    day: run.day,
    actorId: run.humanId,
    recipientId: guestId,
    kind: 'castle-role-strategy',
    roleStrategyId: live.id,
    roleStrategyReply: reply,
    ...(live.returnReason ? { roleStrategyReturnReason: live.returnReason } : {}),
    ...(live.advice && { roleStrategyJudgment: live.advice }),
    ...(live.suggestedId !== undefined ? { suspectId: live.suggestedId } : {}),
  }
  return { ...run, revision: run.revision + 1, social: [...run.social, entry] }
}

export function doctorRequestPriority(run: Run, doctorId: string, targetId: string) {
  const requested = run.social.some(
    ({ kind, day, recipientId, suspectId, actorId }) =>
      kind === 'request-doctor-ward' &&
      day === run.day &&
      actorId === run.humanId &&
      recipientId === doctorId &&
      suspectId === targetId
  )
  if (!requested) return 0
  const known = getSocialView(run, doctorId)
  const { bond, reliability } = relationship(known, doctorId, run.humanId)
  const { loyalty, warmth } = getCastlePersonality(doctorId)
  const allied = hasAlliance(known, doctorId, run.humanId)
  const trust = bond + reliability + (allied ? 0.12 : 0)
  return Math.min(0.65, Math.max(0, trust + loyalty * 0.2 + warmth * 0.1 - 0.23))
}

export function privateRoleIntel(run: Run) {
  const claims = run.social
    .flatMap(({ kind, actorId, day, recipientId, roleClaim }) =>
      kind === 'ask-special-role' &&
      actorId === run.humanId &&
      roleClaim &&
      roleClaim !== 'withheld' &&
      (roleClaim === 'loyal' || CASTLE_ROLE_CATALOG[roleClaim]?.faction === 'loyal')
        ? [{ day, guestId: recipientId, claim: roleClaim }]
        : []
    )
    .reverse()
  return {
    claims,
    readings: extrasenseReadingsFor(castleRoleFor(run, run.humanId)),
  }
}
