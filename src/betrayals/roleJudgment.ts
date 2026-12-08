import { createCastleJudgment } from './castleJudgment.ts'
import type { CastleJudgment } from './castleJudgment.ts'
import type { CastleRoleId } from './castleRoles.ts'
import type { RoleStrategyId } from './roleStrategyRules.ts'
import type { Run } from './run.ts'

const reasons = [
  'ally',
  'broken',
  'guarded',
  'protected',
  'exposed',
  'witness',
  'case',
  'record',
  'grudge',
  'split',
  'swing',
  'thin',
  'calm',
  'crowd',
  'promise',
  'backed',
  'survey-positive',
  'survey-negative',
] as const

type Reason = (typeof reasons)[number]
type Reaction = 'urge' | 'hold' | 'question'
type Guest = ReturnType<CastleJudgment['read']>
export type RoleAdvice = {
  reason: Reason
  reaction: Reaction
  subjectId?: string
  previousId?: string
  alternativeId?: string
  voice?: 'direct' | 'warm' | 'careful'
}

export function validRoleAdvice(value: unknown, ids: ReadonlySet<string>) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const { reason, reaction, subjectId, previousId, alternativeId, voice } =
    value as Partial<RoleAdvice>
  return (
    reasons.some((known) => known === reason) &&
    (reaction === 'urge' || reaction === 'hold' || reaction === 'question') &&
    (subjectId === undefined
      ? reason === 'broken' ||
        reason === 'guarded' ||
        reason === 'promise' ||
        reason === 'survey-positive' ||
        reason === 'survey-negative' ||
        reason === 'thin' ||
        reason === 'calm' ||
        reason === 'split'
      : typeof subjectId === 'string' && ids.has(subjectId)) &&
    (previousId === undefined ||
      (typeof previousId === 'string' &&
        ids.has(previousId) &&
        subjectId !== undefined &&
        previousId !== subjectId)) &&
    (alternativeId === undefined ||
      (typeof alternativeId === 'string' &&
        ids.has(alternativeId) &&
        alternativeId !== subjectId)) &&
    (voice === undefined || voice === 'direct' || voice === 'warm' || voice === 'careful')
  )
}

export function roleConversationSuggestion(
  run: Run,
  advisorId: string,
  role: CastleRoleId,
  ids: readonly string[]
) {
  return createCastleJudgment(run, advisorId).rank(role, ids)[0]?.id
}

function caseReason(guest: Guest): Reason {
  if (guest.evidence === 'witness') return 'witness'
  if (guest.evidence === 'verified') return 'record'
  if (guest.evidence === 'lead') return 'case'
  return 'thin'
}

function protectionAdvice(guest: Guest, judgment: CastleJudgment): RoleAdvice {
  if (guest.risk === 'protected')
    return { reaction: 'hold', reason: 'protected', subjectId: guest.id }
  if (guest.risk === 'exposed')
    return {
      reaction:
        guest.bond === 'self' || judgment.standBy(guest.id) || guest.provedCase
          ? 'urge'
          : 'question',
      reason: 'exposed',
      subjectId: guest.id,
    }
  if (judgment.standBy(guest.id) || guest.bond === 'self')
    return { reaction: 'question', reason: 'ally', subjectId: guest.id }
  if (guest.backedAlly) return { reaction: 'question', reason: 'backed', subjectId: guest.id }
  return { reaction: 'hold', reason: 'calm' }
}

function electionAdvice(run: Run, judgment: CastleJudgment, target: Guest | undefined): RoleAdvice {
  const cases = run.seats.filter(({ exit }) => !exit).map(({ id }) => judgment.read(id))
  const contested = cases.filter(({ underScrutiny }) => underScrutiny).length >= 2
  if (judgment.pressure && judgment.mood === 'afraid')
    return { reaction: 'urge', reason: 'crowd', subjectId: judgment.observerId }
  if (target?.close && target.evidence !== 'verified')
    return { reaction: 'hold', reason: 'ally', subjectId: target.id }
  if (contested) return { reaction: 'urge', reason: 'split', subjectId: target?.id }
  return { reaction: 'hold', reason: 'thin', subjectId: target?.id }
}

export function roleConversationAdvice(
  run: Run,
  advisorId: string,
  id: RoleStrategyId,
  proposedId?: string,
  surveyBetrayer?: boolean
): RoleAdvice {
  const judgment = createCastleJudgment(run, advisorId)
  const { traits, read, rank, standBy } = judgment
  const human = read(run.humanId)
  const target = proposedId ? read(proposedId) : undefined
  const living = run.seats.flatMap(({ id, exit }) => (exit ? [] : [id]))
  const candid = traits.assertiveness >= 0.66 || judgment.mood === 'wounded'
  const voice = candid ? 'direct' : traits.warmth >= 0.69 ? 'warm' : 'careful'
  function betterCase(role: 'last-will' | 'kamikaze') {
    const alternatives = living.filter(
      (id) =>
        id !== run.humanId && id !== proposedId && (role === 'last-will' || id !== run.immunityId)
    )
    return rank(role, alternatives).find(
      (guest) => guest.evidence === 'witness' && !guest.close && !guest.teammate
    )?.id
  }

  function respond(): RoleAdvice {
    // A Betrayer steering a Loyal away from a teammate can hide behind a reasonable objection.
    const discreetCover =
      judgment.side === 'betrayer' &&
      target?.teammate &&
      (id === 'will-reveal' ||
        id === 'kamikaze-pick' ||
        id === 'extrasense-check' ||
        id === 'columbus-survey') &&
      judgment.roll('cover:' + id) < Math.min(0.9, traits.deceptionComfort + 0.23)
    if (discreetCover) return { reaction: 'hold', reason: 'thin', subjectId: target.id }
    switch (id) {
      case 'doctor-ward':
        return protectionAdvice(target ?? read(advisorId), judgment)
      case 'medium-consult':
        return { reaction: 'hold', reason: 'thin' }
      case 'medium-promise':
        return human.unreliable
          ? { reaction: 'hold', reason: 'broken' }
          : { reaction: 'urge', reason: standBy(run.humanId) ? 'promise' : 'guarded' }
      case 'extrasense-check': {
        if (!target) return { reaction: 'hold', reason: 'thin' }
        if (target.evidence === 'verified')
          return { reaction: 'hold', reason: 'record', subjectId: target.id }
        return {
          reaction: target.evidence === 'witness' ? 'urge' : 'question',
          reason: target.close && target.evidence === 'thin' ? 'ally' : caseReason(target),
          subjectId: target.id,
        }
      }
      case 'mayor-ballot':
        return electionAdvice(run, judgment, target)
      case 'will-reveal': {
        if (!target) return { reaction: 'hold', reason: 'thin' }
        if (target.evidence === 'verified' || target.verifiedLoyal)
          return {
            reaction: 'hold',
            reason: 'record',
            subjectId: target.id,
            alternativeId: betterCase('last-will'),
          }
        const reason = caseReason(target)
        return { reaction: reason === 'thin' ? 'question' : 'urge', reason, subjectId: target.id }
      }
      case 'alpha-nomination': {
        if (!target) return { reaction: 'hold', reason: 'thin' }
        if (target.risk === 'protected')
          return { reaction: 'hold', reason: 'protected', subjectId: target.id }
        if (target.close || target.backedAlly)
          return {
            reaction: 'hold',
            reason: target.close ? 'ally' : 'backed',
            subjectId: target.id,
          }
        return {
          reaction: target.confronted || target.provedCase ? 'urge' : 'question',
          reason: target.provedCase ? 'record' : target.confronted ? 'exposed' : 'thin',
          subjectId: target.id,
        }
      }
      case 'bad-witch-delay': {
        const teammate = living.map(read).find((guest) => guest.teammate && guest.underScrutiny)
        if (teammate) return { reaction: 'urge', reason: 'crowd', subjectId: teammate.id }
        return electionAdvice(run, judgment, undefined)
      }
      case 'good-witch-protect':
      case 'illusionist-redirect':
      case 'dark-angel-ward': {
        const role =
          id === 'good-witch-protect'
            ? 'good-witch'
            : id === 'illusionist-redirect'
              ? 'illusionist'
              : 'dark-angel'
        const options = rank(role, living)
        const isVulnerable = (guest: Guest) =>
          guest.risk === 'exposed' &&
          (guest.bond === 'self' ||
            standBy(guest.id) ||
            (guest.provedCase && traits.strategicCalculation >= 0.68))
        const candidate =
          (target && isVulnerable(target) ? target : undefined) ?? options.find(isVulnerable)
        if (
          id === 'illusionist-redirect' &&
          candidate &&
          judgment.mood !== 'afraid' &&
          options.some(
            (guest) => guest.id !== candidate.id && guest.risk === 'exposed' && guest.close
          )
        )
          return { reaction: 'hold', reason: 'ally', subjectId: candidate.id }
        if (candidate)
          return {
            reaction:
              id === 'illusionist-redirect' && traits.riskTolerance < 0.55 ? 'question' : 'urge',
            reason: 'exposed',
            subjectId: candidate.id,
          }
        if (id === 'dark-angel-ward' && human.risk !== 'protected' && standBy(run.humanId))
          return { reaction: 'urge', reason: 'ally', subjectId: run.humanId }
        return { reaction: 'hold', reason: 'calm' }
      }
      case 'kamikaze-pick': {
        if (!target) return { reaction: 'hold', reason: 'thin' }
        if ((target.close || target.backedAlly) && target.evidence !== 'verified')
          return {
            reaction: 'hold',
            reason: target.close ? 'ally' : 'backed',
            subjectId: target.id,
            alternativeId: betterCase('kamikaze'),
          }
        if (
          target.attackedMe &&
          candid &&
          traits.emotionalReactivity >= 0.52 &&
          target.evidence === 'thin' &&
          judgment.roll('kamikaze-grudge') < 0.65
        )
          return { reaction: 'urge', reason: 'grudge', subjectId: target.id }
        const reason = caseReason(target)
        return {
          reaction: reason === 'witness' || reason === 'record' ? 'urge' : 'hold',
          reason,
          subjectId: target.id,
        }
      }
      case 'columbus-survey': {
        if (!target) return { reaction: 'hold', reason: 'thin' }
        if (target.evidence === 'verified')
          return { reaction: 'hold', reason: 'record', subjectId: target.id }
        return {
          reaction: 'urge',
          reason: target.close ? 'ally' : caseReason(target),
          subjectId: target.id,
        }
      }
      case 'columbus-share':
        return {
          reaction: human.unreliable ? 'question' : 'urge',
          reason: surveyBetrayer ? 'survey-positive' : 'survey-negative',
        }
      case 'introvert-arrange':
        if (target) return { reaction: 'urge', reason: caseReason(target), subjectId: target.id }
        return human.unreliable
          ? { reaction: 'hold', reason: 'broken' }
          : { reaction: 'urge', reason: standBy(run.humanId) ? 'promise' : 'guarded' }
      case 'fatigued-trial':
        return {
          reaction: human.underScrutiny ? 'urge' : human.risk === 'exposed' ? 'question' : 'hold',
          reason: human.underScrutiny ? 'crowd' : human.risk === 'exposed' ? 'exposed' : 'calm',
          subjectId: run.humanId,
        }
      case 'politician-direct':
        if (target?.close) return { reaction: 'hold', reason: 'ally', subjectId: target.id }
        return {
          reaction: target && !target.credibleLead && target.underScrutiny ? 'urge' : 'question',
          reason: target && !target.credibleLead ? 'swing' : 'thin',
          subjectId: target?.id,
        }
    }
  }

  const answer = respond()
  const previous = judgment.entries
    .filter(
      (entry) =>
        entry.kind === 'castle-role-strategy' &&
        entry.actorId === run.humanId &&
        entry.recipientId === advisorId &&
        entry.day < run.day &&
        entry.roleStrategyId === id &&
        entry.roleStrategyJudgment
    )
    .at(-1)?.roleStrategyJudgment
  return {
    ...answer,
    voice,
    ...(previous?.reaction !== 'hold' &&
      previous?.subjectId &&
      answer.subjectId &&
      previous.subjectId !== answer.subjectId &&
      living.includes(previous.subjectId) &&
      answer.reaction === 'urge' &&
      answer.reason !== 'guarded' && { previousId: previous.subjectId }),
  }
}
