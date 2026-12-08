import {
  CASTLE_ROLE_CATALOG,
  COLUMBUS_GROUP_SIZE,
  castleRoleFor,
  doctorSelfWardUsed,
  eligibleCastleRole,
  introvertDay,
} from './castleRoles.ts'
import type { CastleRoleCard, CastleRoleId } from './castleRoles.ts'
import { hasPaidNightShield } from './economy.ts'
import {
  mediumReturnOpinion,
  mediumRevivalTargets,
  type MediumReturnReason,
} from './mediumReturnOpinion.ts'
import { hasAlliance, rapport } from './perception.ts'
import { roleConversationOpen } from './roleDisclosure.ts'
import {
  roleConversationAdvice,
  roleConversationSuggestion,
  type RoleAdvice,
} from './roleJudgment.ts'
import { eligibleBanishmentTargets, knownTeammateIds } from './run.ts'
import type { Phase, Run } from './run.ts'
import { isKnownConclaveTeammate } from './social.ts'

export const ROLE_STRATEGY_IDS = [
  'doctor-ward',
  'medium-consult',
  'medium-promise',
  'extrasense-check',
  'mayor-ballot',
  'will-reveal',
  'alpha-nomination',
  'bad-witch-delay',
  'good-witch-protect',
  'illusionist-redirect',
  'kamikaze-pick',
  'columbus-survey',
  'columbus-share',
  'introvert-arrange',
  'fatigued-trial',
  'politician-direct',
  'dark-angel-ward',
] as const

export type RoleStrategyId = (typeof ROLE_STRATEGY_IDS)[number]

export type RoleStrategyIdea = {
  id: RoleStrategyId
  title: string
  description: string
  targetPrompt?: string
  targetIds?: readonly string[]
  suggestedId?: string
  promise?: true
  surveyBetrayer?: boolean
}

export type RoleStrategyRequest = RoleStrategyIdea & {
  message: string
  priority?: true
  returnReason?: MediumReturnReason
  advice?: RoleAdvice
}

type StrategyContext = {
  run: Run
  card: CastleRoleCard
  guestId: string
  livingIds: string[]
}

type StrategyOptions = Pick<RoleStrategyIdea, 'targetIds' | 'suggestedId' | 'surveyBetrayer'>
type RequestSpec = {
  message: string
  promise?: true
  when?: (context: StrategyContext) => boolean
  target?: (context: StrategyContext, idea: RoleStrategyIdea) => string | undefined
}
type StrategySpec = Pick<RoleStrategyIdea, 'title' | 'description' | 'targetPrompt' | 'promise'> & {
  role: CastleRoleId
  options: (context: StrategyContext) => StrategyOptions | undefined
  request?: RequestSpec
}

const beforeTable: readonly Phase[] = [
  'dawn',
  'social',
  'immunity',
  'after-immunity',
  'safety',
  'shield-deals',
]
const beforeNight: readonly Phase[] = [...beforeTable, 'table-reveal', 'cocktail', 'night']

function available({ run, card }: StrategyContext, phases: readonly Phase[] = beforeNight) {
  return (
    phases.includes(run.phase) &&
    card.passedDay !== run.day &&
    eligibleCastleRole(run, run.humanId, card.roleId)
  )
}

function nightAvailable(context: StrategyContext) {
  return (
    available(context) &&
    !context.run.private.humanRecruitmentOffered &&
    !context.run.private.recruitment?.pending &&
    !context.run.private.conclaveVote
  )
}

function targetOptions(
  context: StrategyContext,
  targetIds: readonly string[]
): StrategyOptions | undefined {
  if (!targetIds.length) return
  const { run, card, guestId } = context
  return {
    targetIds,
    suggestedId: roleConversationSuggestion(run, guestId, card.roleId, targetIds),
  }
}

function exposed({ run, guestId }: StrategyContext) {
  const voteCount = run.lastTable?.blind === false ? (run.lastTable.tally[guestId] ?? 0) : 0
  const drewAttention = run.lastTable?.campaigns?.some(
    ({ speakerId, targetId }) => speakerId === guestId || targetId === guestId
  )
  return (
    run.phase !== 'night' &&
    guestId !== run.immunityId &&
    !run.private.nightShieldIds.includes(guestId) &&
    !hasPaidNightShield(run, guestId) &&
    (Boolean(drewAttention) || voteCount >= 2)
  )
}

const contactTarget = ({ guestId }: StrategyContext) => guestId

const strategies: Record<RoleStrategyId, StrategySpec> = {
  'doctor-ward': {
    role: 'doctor',
    title: 'Discuss tonight’s ward',
    description: 'Ask who needs protection most. You still place the ward yourself at night.',
    targetPrompt: 'Who needs a ward?',
    options: (context) =>
      nightAvailable(context)
        ? targetOptions(
            context,
            context.livingIds.filter(
              (id) => id !== context.run.humanId || !doctorSelfWardUsed(context.card)
            )
          )
        : undefined,
    request: {
      promise: true,
      message:
        'I drew attention at the table and I’m without a shield. Would you consider warding me tonight?',
      when: exposed,
      target: contactTarget,
    },
  },
  'medium-consult': {
    role: 'medium',
    title: 'Discuss who should return',
    description: 'Ask this guest who they would bring back.',
    options: (context) =>
      available(context) && mediumRevivalTargets(context.run).length ? {} : undefined,
    request: {
      promise: true,
      message:
        'Getting one voice back could change the next vote. Can we talk about who would help the Loyal most?',
    },
  },
  'medium-promise': {
    role: 'medium',
    title: 'Promise to bring them back',
    description: 'Pledge your one dawn revival if this guest is murdered.',
    promise: true,
    options: (context) => (nightAvailable(context) ? { suggestedId: context.guestId } : undefined),
  },
  'extrasense-check': {
    role: 'extrasense',
    title: 'Discuss the next check',
    description:
      'Consider who to check for a Castle Role tonight. A reading gives no verdict on allegiance.',
    targetPrompt: 'Who should be checked?',
    options: (context) =>
      nightAvailable(context)
        ? targetOptions(
            context,
            context.livingIds.filter((id) => id !== context.run.humanId)
          )
        : undefined,
    request: {
      message:
        'We have questions about a few people. Could you check this guest for a Castle Role tonight?',
      promise: true,
      target: ({ guestId }, idea) =>
        idea.suggestedId !== guestId
          ? idea.suggestedId
          : idea.targetIds?.find((id) => id !== guestId),
    },
  },
  'mayor-ballot': {
    role: 'mayor',
    title: 'Plan the double ballot',
    description: 'Discuss whether today’s first ballot is close enough to spend a Mayor use.',
    targetPrompt: 'Whose case should we weigh?',
    options: (context) =>
      available(context, beforeTable)
        ? targetOptions(context, eligibleBanishmentTargets(context.run, context.run.humanId))
        : undefined,
    request: {
      promise: true,
      message:
        'An extra vote could matter this time. Can we compare cases before you decide whether to double yours?',
    },
  },
  'will-reveal': {
    role: 'last-will',
    title: 'Plan the Last Will reveal',
    description:
      'Consider whose allegiance and role would be most useful to reveal if you leave the castle.',
    targetPrompt: 'Whose role would settle a doubt?',
    options: (context) =>
      available(context)
        ? targetOptions(
            context,
            context.livingIds.filter((id) => id !== context.run.humanId)
          )
        : undefined,
    request: {
      message: 'If you’re sent away, one revelation might settle a case. Can we talk about whose?',
    },
  },
  'alpha-nomination': {
    role: 'alpha-betrayer',
    title: 'Plan the opening nomination',
    description: 'Talk through whether a double nomination would break a split in the Conclave.',
    targetPrompt: 'Who should the Conclave nominate?',
    options: (context) => {
      if (!nightAvailable(context)) return
      const { run } = context
      const knownTeammates = knownTeammateIds(run, run.humanId)
      return targetOptions(
        context,
        context.livingIds.filter(
          (id) => id !== run.humanId && id !== run.immunityId && !knownTeammates.includes(id)
        )
      )
    },
  },
  'bad-witch-delay': {
    role: 'bad-witch',
    title: 'Discuss cancelling the vote',
    description:
      'Decide with a Conclave teammate whether a night without a banishment is worth spending the power.',
    options: (context) => (available(context, beforeTable) ? {} : undefined),
  },
  'good-witch-protect': {
    role: 'good-witch',
    title: 'Discuss preventing a murder',
    description: 'Consider spending your single use to stop tonight’s murder before the Conclave.',
    options: (context) => (nightAvailable(context) ? {} : undefined),
    request: {
      promise: true,
      message:
        'I feel exposed without a shield. If we think the castle will lose someone important, would you stop the murder tonight?',
      when: exposed,
      target: contactTarget,
    },
  },
  'illusionist-redirect': {
    role: 'illusionist',
    title: 'Discuss redirecting the letter',
    description:
      'Consider your one redirect. The castle chooses a different recipient, so it only helps the original target.',
    options: (context) => (nightAvailable(context) ? {} : undefined),
    request: {
      promise: true,
      message:
        'I drew attention at the table and I have no shield. Would you consider using your redirect tonight?',
      when: exposed,
      target: contactTarget,
    },
  },
  'kamikaze-pick': {
    role: 'kamikaze',
    title: 'Discuss a last target',
    description:
      'Compare cases before deciding who to take down if you leave. Protections may stop it.',
    targetPrompt: 'Who would be worth the risk?',
    options: (context) =>
      available(context)
        ? targetOptions(
            context,
            context.livingIds.filter(
              (id) => id !== context.run.humanId && id !== context.run.immunityId
            )
          )
        : undefined,
    request: {
      message:
        'We have more than one suspect. Can we talk about whose case is strong enough for your last move?',
    },
  },
  'columbus-survey': {
    role: 'columbus',
    title: 'Discuss who belongs in the survey',
    description:
      'Talk over one guest to include in tonight’s five-person survey. The reading only says if the group contains a Betrayer.',
    targetPrompt: 'Who should be in the group?',
    options: (context) =>
      nightAvailable(context) && context.livingIds.length > COLUMBUS_GROUP_SIZE
        ? targetOptions(
            context,
            context.livingIds.filter((id) => id !== context.run.humanId)
          )
        : undefined,
    request: {
      message:
        'A mix of suspects and people we trust could make the survey more useful. Can we compare one candidate?',
    },
  },
  'columbus-share': {
    role: 'columbus',
    title: 'Share the survey result',
    description:
      'Share whether the surveyed group contained a Betrayer. Keep the guest list and any individual suspicions private.',
    options: ({ card }) =>
      card.used?.roleId === 'columbus' ? { surveyBetrayer: card.used.hasBetrayer } : undefined,
  },
  'introvert-arrange': {
    role: 'introvert',
    title: 'Arrange an Inbox check-in',
    description:
      'Ask this guest to bring urgent news to your Inbox on the next day you sit Social out.',
    options: (context) => (available(context) && context.run.day % 2 === 1 ? {} : undefined),
    request: {
      message:
        'You’re sitting out Social today. If anything changes before the vote, let’s use the Inbox to keep each other informed.',
    },
  },
  'fatigued-trial': {
    role: 'fatigued',
    title: 'Discuss which trial to enter',
    description:
      'Decide whether you need immunity from banishment or a chance at a shield for the night. You can play one trial today.',
    options: (context) =>
      available(context, ['dawn', 'social', 'immunity']) && !context.run.immunityId
        ? {}
        : undefined,
    request: {
      message:
        'You can only play one trial. Want to compare the danger at the table with the danger after dark?',
    },
  },
  'politician-direct': {
    role: 'politician',
    title: 'Discuss whose ballot to direct',
    description:
      'Identify a swing voter. You choose where to direct their first ballot at the Round Table.',
    targetPrompt: 'Whose ballot should we discuss?',
    options: (context) =>
      available(context, beforeTable)
        ? targetOptions(
            context,
            context.livingIds.filter(
              (id) =>
                id !== context.run.humanId && eligibleBanishmentTargets(context.run, id).length > 0
            )
          )
        : undefined,
    request: {
      promise: true,
      message:
        'One swing ballot could settle this. Can we compare whose vote would be worth directing?',
    },
  },
  'dark-angel-ward': {
    role: 'dark-angel',
    title: 'Discuss backup protection',
    description:
      'Talk through other ways to stay safe tonight. Your private ward only covers one Betrayer and cannot be reassigned.',
    options: (context) => (nightAvailable(context) ? {} : undefined),
  },
}

export function isRoleStrategyId(value: unknown): value is RoleStrategyId {
  return typeof value === 'string' && Object.hasOwn(strategies, value)
}

export function roleStrategyRole(id: RoleStrategyId): CastleRoleId {
  return strategies[id].role
}

export function roleStrategyTitle(id: RoleStrategyId): string {
  return strategies[id].title
}

export function roleStrategyRequestMessage(id: RoleStrategyId): string | undefined {
  return strategies[id].request?.message
}

function strategyContext(run: Run, guestId: string): StrategyContext | undefined {
  if (!run.options.castleRoles || guestId === run.humanId) return
  const livingIds = run.seats.filter(({ exit }) => !exit).map(({ id }) => id)
  const card = castleRoleFor(run, run.humanId)
  if (
    !card ||
    card.status === 'retired' ||
    !livingIds.includes(guestId) ||
    !livingIds.includes(run.humanId) ||
    run.private.betrayers.includes(run.humanId) !==
      (CASTLE_ROLE_CATALOG[card.roleId].faction === 'betrayer')
  )
    return
  return { run, card, guestId, livingIds }
}

function personallyInformed({ run, card, guestId }: StrategyContext) {
  return run.social.some(
    ({ kind, actorId, recipientId, disclosedRole }) =>
      kind === 'reveal-castle-role' &&
      actorId === run.humanId &&
      recipientId === guestId &&
      disclosedRole === card.roleId
  )
}

function trustedContact({ run, guestId }: StrategyContext) {
  return (
    hasAlliance(run.social, guestId, run.humanId) ||
    rapport(run.social, guestId, run.humanId) >= 0.3
  )
}

function buildIdea(id: RoleStrategyId, options: StrategyOptions): RoleStrategyIdea {
  const { title, description, targetPrompt, promise } = strategies[id]
  return { id, title, description, targetPrompt, promise, ...options }
}

export function roleStrategyIdeas(run: Run, contactId: string): RoleStrategyIdea[] {
  if (!roleConversationOpen(run)) return []
  const context = strategyContext(run, contactId)
  if (!context) return []
  const { roleId } = context.card
  const isConclaveRole = CASTLE_ROLE_CATALOG[roleId].faction === 'betrayer'
  if (
    isConclaveRole
      ? !isKnownConclaveTeammate(run, contactId) || !trustedContact(context)
      : !personallyInformed(context)
  )
    return []
  return ROLE_STRATEGY_IDS.flatMap((id) => {
    const spec = strategies[id]
    if (spec.role !== roleId) return []
    const options = spec.options(context)
    return options ? [buildIdea(id, options)] : []
  })
}

export function roleStrategyRequest(run: Run, contactId: string): RoleStrategyRequest | undefined {
  const context = strategyContext(run, contactId)
  if (!context || !personallyInformed(context)) return
  // An agreed check-in carries the previous day's arrangement into the Introvert's Inbox.
  if (
    introvertDay(run, run.humanId) &&
    !run.result &&
    !run.presentation?.length &&
    !run.tableCount &&
    !run.runoffIds &&
    beforeTable.includes(run.phase) &&
    run.social.some(
      ({ kind, day, actorId, recipientId, roleStrategyId, roleStrategyReply }) =>
        kind === 'castle-role-strategy' &&
        day === run.day - 1 &&
        actorId === run.humanId &&
        recipientId === contactId &&
        roleStrategyId === 'introvert-arrange' &&
        roleStrategyReply === 'consider'
    )
  ) {
    const id = 'introvert-arrange'
    const message = roleStrategyRequestMessage(id)
    if (!message) return
    const publicVotes = run.lastTable?.blind === false ? run.lastTable.tally : undefined
    const cases = eligibleBanishmentTargets(run, run.humanId).filter(
      (targetId) =>
        targetId !== contactId &&
        ((publicVotes?.[targetId] ?? 0) > 0 ||
          run.social.some(
            ({ kind, day, actorId, recipientId, suspectId }) =>
              day === run.day - 1 &&
              actorId === contactId &&
              recipientId === run.humanId &&
              suspectId === targetId &&
              (kind === 'vote-plan' || kind === 'share-suspicion')
          ))
    )
    const suggestedId = roleConversationSuggestion(run, contactId, 'mayor', cases)
    return {
      ...buildIdea(id, {}),
      message,
      priority: true,
      suggestedId,
      advice: suggestedId ? roleConversationAdvice(run, contactId, id, suggestedId) : undefined,
    }
  }
  if (!trustedContact(context)) return
  for (const idea of roleStrategyIdeas(run, contactId)) {
    const spec = strategies[idea.id].request
    if (!spec || idea.id === 'introvert-arrange' || (spec.when && !spec.when(context))) continue
    if (idea.id === 'medium-consult') {
      const { targetId, reason } = mediumReturnOpinion(run, contactId)
      if (!targetId) continue
      return {
        ...idea,
        message: spec.message,
        promise: true,
        suggestedId: targetId,
        returnReason: reason,
      }
    }
    const suggestedId = spec.target?.(context, idea) ?? idea.suggestedId
    const advice = roleConversationAdvice(run, contactId, idea.id, suggestedId)
    return {
      ...idea,
      message: spec.message,
      promise: spec.promise,
      suggestedId,
      advice,
    }
  }
}
