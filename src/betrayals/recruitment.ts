import { openingNightProtected } from './firstSeasonOpening.ts'
import { publicLoyalReturn } from './castleRoles.ts'
import { getSocialPersonality } from '../social/socialPersonalityBank.ts'
import { mulberry32 } from '../store/rng.ts'
import { hasPaidNightShield, pendingPaidNightShieldPurchase } from './economy.ts'
import { getSocialView, hasAlliance, relationship } from './perception.ts'
import { activeBetrayerIds, hashId, isCurrentCommand } from './run.ts'
import type { CommandToken, Run } from './run.ts'
import { FINALE_CAST_SIZE } from './seasonPhases.ts'
import { canConvertCastleGuest, BALANCED_CONVERSION_MIN_CAST } from './conversionRules.ts'
import {
  activeDoctorWard,
  castleRoleFor,
  eligibleCastleRole,
  recordCastleRoleUse,
  retireCastleRole,
} from './castleRoles.ts'

export const LEGACY_RECRUITMENT_END_DAY = 5
export const ULTIMATUM_MIN_CAST = FINALE_CAST_SIZE + 3
export type RecruitmentKind = 'invitation' | 'ultimatum'

export function recruitmentDeclineLabel(kind: RecruitmentKind | 'legacy', shielded: boolean) {
  return kind === 'invitation' || shielded ? 'Decline and stay Loyal' : 'Decline and leave'
}
export type RecruitmentOffer = { kind: RecruitmentKind; recruiterId: string; targetId: string }
type UltimatumAnswer = Omit<RecruitmentOffer, 'kind'> & { day: number; accepted: boolean }
export type RecruitmentState = {
  invitationUsed?: true
  ultimatumUsed?: true
  invitedIds: string[]
  rejectedProposalDay?: number
  anonymousClaim?: { day: number; sharedWith?: string }
  pending?: RecruitmentOffer
  ultimatumAnswer?: UltimatumAnswer
}

type RecruitmentView =
  | { kind: 'choose'; offerKind: RecruitmentKind; targetIds: string[] }
  | {
      kind: 'offer'
      offerKind: RecruitmentKind | 'legacy'
      recruiterId?: string
      shielded: boolean
    }

function livingLoyals(run: Run) {
  return run.seats
    .filter(({ id, exit }) => !exit && id !== run.immunityId && !run.private.betrayers.includes(id))
    .map(({ id }) => id)
}

function eligibleLoyals(run: Run) {
  const tried = run.private.recruitment?.invitedIds ?? []
  return livingLoyals(run).filter((id) => {
    const returned = publicLoyalReturn(run, id)
    return !tried.includes(id) && (!returned || Boolean(returned.laterBetrayerExit))
  })
}

export function recruitmentPending(run: Run) {
  return Boolean(run.private.recruitment?.pending || run.private.humanRecruitmentOffered)
}

function availableRecruitment(run: Run) {
  if (
    run.phase !== 'night' ||
    run.loyalSweep ||
    run.private.conclaveVote ||
    recruitmentPending(run)
  )
    return
  const living = run.seats.filter(({ exit }) => !exit).length
  if (living <= FINALE_CAST_SIZE) return
  const actors = activeBetrayerIds(run)
  const state = run.private.recruitment
  if (state?.ultimatumAnswer?.day === run.day) return
  const balanced = run.ruleset === 'balanced-v2'
  if (balanced && !canConvertCastleGuest(run)) return
  const kind =
    actors.length === 1 &&
    living >= (balanced ? BALANCED_CONVERSION_MIN_CAST : ULTIMATUM_MIN_CAST) &&
    !state?.ultimatumUsed
      ? 'ultimatum'
      : !balanced &&
          actors.length === 2 &&
          living > FINALE_CAST_SIZE + 1 &&
          !state?.invitationUsed &&
          state?.rejectedProposalDay !== run.day
        ? 'invitation'
        : undefined
  if (!kind) return
  const targets = eligibleLoyals(run).filter(
    (id) => kind !== 'ultimatum' || !openingNightProtected(run, id)
  )
  if (targets.length) return { kind, actors, targets } as const
}

export function requiredRecruiterId(run: Run) {
  const available = availableRecruitment(run)
  return available?.kind === 'ultimatum' ? available.actors[0] : undefined
}

function legacyRecruiterId(run: Run) {
  if (
    run.phase !== 'night' ||
    run.day >= LEGACY_RECRUITMENT_END_DAY ||
    run.seats.filter(({ exit }) => !exit).length <= FINALE_CAST_SIZE
  )
    return
  const actors = activeBetrayerIds(run)
  return actors.length === 1 ? actors[0] : undefined
}

export function recruitmentFor(run: Run, actorId: string | null): RecruitmentView | undefined {
  if (!actorId || actorId !== run.humanId) return
  const offer = run.private.recruitment?.pending
  if (offer?.targetId === actorId) {
    return {
      kind: 'offer',
      offerKind: offer.kind,
      recruiterId: offer.kind === 'ultimatum' ? offer.recruiterId : undefined,
      shielded: false,
    }
  }
  if (
    run.ruleset !== 'balanced-v2' &&
    run.private.humanRecruitmentOffered &&
    legacyRecruiterId(run) &&
    livingLoyals(run).includes(actorId)
  ) {
    return {
      kind: 'offer',
      offerKind: 'legacy',
      shielded: run.private.nightShieldIds.includes(actorId),
    }
  }
  const available = availableRecruitment(run)
  if (available?.actors.includes(actorId)) {
    return { kind: 'choose', offerKind: available.kind, targetIds: available.targets }
  }
}

export function recruitmentClaimFor(run: Run) {
  const claim = run.private.recruitment?.anonymousClaim
  if (
    !claim ||
    !['social', 'after-immunity', 'cocktail'].includes(run.phase) ||
    run.private.betrayers.includes(run.humanId) ||
    !run.seats.some(({ id, exit }) => id === run.humanId && !exit)
  )
    return
  const social = getSocialView(run, run.humanId)
  const allies = run.seats
    .filter(
      ({ id, exit }) =>
        !exit &&
        id !== run.humanId &&
        (hasAlliance(social, run.humanId, id) || relationship(social, run.humanId, id).bond >= 0.15)
    )
    .map(({ id }) => id)
  return { ...claim, allies }
}

export function shareRecruitmentClaim(run: Run, token: CommandToken, guestId: string): Run {
  if (!isCurrentCommand(run, token) || run.presentation?.length) return run
  const claim = recruitmentClaimFor(run)
  const recruitment = run.private.recruitment
  if (!claim || !recruitment || claim.sharedWith || !claim.allies.includes(guestId)) return run
  return {
    ...run,
    revision: run.revision + 1,
    private: {
      ...run.private,
      recruitment: { ...recruitment, anonymousClaim: { day: claim.day, sharedWith: guestId } },
    },
  }
}

function roll(run: Run, actorId: string, targetId: string, salt: number) {
  return mulberry32(
    (run.private.recruitmentSeed ?? hashId(run.id)) ^
      hashId(actorId) ^
      Math.imul(hashId(targetId), 31) ^
      Math.imul(run.day, 3943) ^
      salt
  )()
}

function chooseRecruit(run: Run, recruiterId: string, targets: readonly string[], salt = 0) {
  const conversations = getSocialView(run, recruiterId)
  const publicTable = run.lastTable?.blind === false ? run.lastTable : undefined
  const ballots = new Map(
    publicTable?.revealedBallots?.map(({ voterId, targetId }) => [voterId, targetId])
  )
  const recruiterVote = ballots.get(recruiterId)
  const weighted = targets.map((id) => {
    const { bond, reliability } = relationship(conversations, recruiterId, id)
    const vote = ballots.get(id)
    const alignment =
      vote === recruiterId ? -0.15 : recruiterVote && vote === recruiterVote ? 0.2 : 0
    const suspicion = Math.min(0.06, (publicTable?.tally[id] ?? 0) * 0.012)
    return { id, weight: 1 + bond * 0.9 + reliability * 0.6 + alignment - suspicion }
  })
  let draw =
    roll(run, recruiterId, '', salt) * weighted.reduce((sum, { weight }) => sum + weight, 0)
  for (const { id, weight } of weighted) {
    draw -= weight
    if (draw < 0) return id
  }
  return weighted.at(-1)?.id
}

function supportsInvitation(run: Run, actorId: string, targetId: string) {
  const { bond, reliability } = relationship(getSocialView(run, actorId), actorId, targetId)
  const { strategicCalculation, riskTolerance } = getSocialPersonality(actorId)
  const votes = run.lastTable?.blind === false ? run.lastTable.tally[actorId] : undefined
  const pressure = Math.min(0.2, (votes ?? 0) * 0.045)
  const likelihood =
    0.41 +
    bond * 0.3 +
    reliability * 0.16 +
    pressure +
    (strategicCalculation - 0.5) * 0.12 +
    (riskTolerance - 0.5) * 0.16
  return roll(run, actorId, targetId, 12049) < likelihood
}

function acceptsOffer(run: Run, offer: RecruitmentOffer) {
  const { recruiterId, targetId, kind } = offer
  const { loyalty, deceptionComfort, riskTolerance } = getSocialPersonality(targetId)
  const social = getSocialView(run, targetId)
  const openPacts = social.filter(
    ({ kind, actorId, recipientId, day, accepted }) =>
      (kind === 'alliance' || kind === 'vote-plan' || kind === 'end-pact') &&
      (actorId === targetId || recipientId === targetId) &&
      day >= run.day - 3 &&
      accepted
  )
  const votes = run.lastTable?.blind === false ? run.lastTable.tally[targetId] : undefined
  const pressure = Math.min(0.16, (votes ?? 0) * 0.04)
  let chance =
    0.5 +
    (0.5 - loyalty) * 0.65 +
    (deceptionComfort - 0.5) * 0.4 -
    Math.min(0.24, openPacts.length * 0.08) +
    pressure
  if (kind === 'ultimatum') {
    const { bond, reliability } = relationship(social, targetId, recruiterId)
    const opposed = run.lastTable?.revealedBallots?.some(
      ({ voterId, targetId: vote }) => voterId === targetId && vote === recruiterId
    )
    chance +=
      0.26 + bond * 0.25 + reliability * 0.16 - (riskTolerance - 0.5) * 0.14 - (opposed ? 0.27 : 0)
  }
  return (
    roll(run, targetId, kind === 'ultimatum' ? recruiterId : '', 25789) <
    Math.max(0.06, Math.min(0.97, chance))
  )
}

export function recruitmentAnswerFor(run: Run, actorId: string | null) {
  if (actorId !== run.humanId) return
  const ultimatum = run.private.recruitment?.ultimatumAnswer
  if (
    ultimatum?.day === run.day &&
    (run.phase === 'night' || run.phase === 'night-resolved') &&
    (actorId === ultimatum.targetId || actorId === ultimatum.recruiterId)
  ) {
    return {
      kind: 'ultimatum' as const,
      accepted: ultimatum.accepted,
      recruiterId: ultimatum.recruiterId,
      recipientId: ultimatum.targetId,
      showDelivery: actorId === ultimatum.recruiterId,
      continueTonight: ultimatum.accepted,
    }
  }
  const night = run.private.pendingNight
  if (run.phase !== 'night-resolved' || !night?.humanRecruitmentKind) return
  return {
    kind: night.humanRecruitmentKind,
    accepted: night.recruitedId === actorId,
    recruiterId: undefined,
    recipientId: actorId,
    showDelivery: false,
    continueTonight: false,
  }
}

function completeRecruitment(run: Run, offer: RecruitmentOffer, accept: boolean): Run {
  if (accept && !canConvertCastleGuest(run)) return run
  const recruited = accept ? retireCastleRole(run, offer.targetId) : run
  const refused = !accept && offer.kind === 'ultimatum'
  // Ultimatums already saved at a smaller cast retain their original terms.
  const ultimatumAnswer =
    offer.kind === 'ultimatum' && run.seats.filter(({ exit }) => !exit).length >= ULTIMATUM_MIN_CAST
      ? {
          day: run.day,
          recruiterId: offer.recruiterId,
          targetId: offer.targetId,
          accepted: accept,
        }
      : undefined
  const continueTonight = ultimatumAnswer?.accepted
  const state = recruited.private.recruitment
  return {
    ...recruited,
    phase: continueTonight ? 'night' : 'night-resolved',
    presentation: undefined,
    revision: run.revision + 1,
    private: {
      ...recruited.private,
      betrayers: accept ? [...run.private.betrayers, offer.targetId] : run.private.betrayers,
      humanRecruitmentOffered: undefined,
      recruitment: state && {
        ...state,
        pending: undefined,
        ...(ultimatumAnswer && { ultimatumAnswer }),
        ...(!accept &&
          offer.kind === 'invitation' &&
          offer.targetId === run.humanId && { anonymousClaim: { day: run.day } }),
      },
      pendingNight: continueTonight
        ? undefined
        : {
            targetId: refused ? offer.targetId : null,
            blocked: false,
            ...(accept ? { recruitedId: offer.targetId } : { recruitmentOutcome: 'declined' }),
            ...(refused && { ultimatumRefused: true }),
            ...(offer.targetId === run.humanId &&
              state?.pending && { humanRecruitmentKind: offer.kind }),
          },
    },
  }
}

function darkAngelBlocks(run: Run, recruiterId: string, targetId: string) {
  const card = castleRoleFor(run, targetId)
  return card?.boundBetrayerId === recruiterId && eligibleCastleRole(run, targetId, 'dark-angel')
    ? card
    : undefined
}

export function resolveRecruitment(
  run: Run,
  token: CommandToken,
  humanTargetId?: string,
  invite = false
): Run {
  if (
    !isCurrentCommand(run, token) ||
    run.presentation?.length ||
    run.private.departurePower ||
    pendingPaidNightShieldPurchase(run)
  )
    return run
  const available = availableRecruitment(run)
  if (!available) return run
  const { kind, actors, targets } = available
  const human = actors.includes(run.humanId)
  if (kind === 'invitation' && human !== invite) return run
  const recruiterId = human ? run.humanId : actors[0]
  const targetId = human ? humanTargetId : chooseRecruit(run, recruiterId, targets)
  if (!targetId || !targets.includes(targetId)) return run
  const state = run.private.recruitment ?? { invitedIds: [] }
  if (
    kind === 'invitation' &&
    actors.some((id) => id !== run.humanId && !supportsInvitation(run, id, targetId))
  ) {
    return human
      ? {
          ...run,
          revision: run.revision + 1,
          private: { ...run.private, recruitment: { ...state, rejectedProposalDay: run.day } },
        }
      : run
  }

  const offer: RecruitmentOffer = { kind, recruiterId, targetId }
  const committed = {
    ...state,
    ...(kind === 'invitation'
      ? { invitationUsed: true as const }
      : { ultimatumUsed: true as const }),
    invitedIds: [...state.invitedIds, targetId],
  }
  if (kind === 'ultimatum') {
    const angel = darkAngelBlocks(run, recruiterId, targetId)
    if (
      angel ||
      run.private.nightShieldIds.includes(targetId) ||
      hasPaidNightShield(run, targetId) ||
      activeDoctorWard(run, targetId)
    ) {
      const warded = angel
        ? recordCastleRoleUse(run, angel, {
            roleId: 'dark-angel',
            day: run.day,
            targetId: recruiterId,
          })
        : run
      return {
        ...warded,
        phase: 'night-resolved',
        revision: run.revision + 1,
        private: {
          ...warded.private,
          recruitment: committed,
          pendingNight: { targetId: null, blocked: true, recruitmentOutcome: 'blocked' },
        },
      }
    }
  }
  const prepared = { ...run, private: { ...run.private, recruitment: committed } }
  if (targetId !== run.humanId)
    return completeRecruitment(prepared, offer, acceptsOffer(run, offer))
  return {
    ...prepared,
    revision: run.revision + 1,
    private: { ...prepared.private, recruitment: { ...committed, pending: offer } },
  }
}

export function answerRecruitment(run: Run, token: CommandToken, accept: boolean): Run {
  if (
    !isCurrentCommand(run, token) ||
    run.phase !== 'night' ||
    (run.presentation &&
      !(run.presentation.length === 1 && run.presentation[0] === 'recruitment-offer')) ||
    pendingPaidNightShieldPurchase(run)
  )
    return run
  const view = recruitmentFor(run, run.humanId)
  if (view?.kind !== 'offer') return run
  const offer = run.private.recruitment?.pending
  if (offer) return completeRecruitment(run, offer, accept)

  // A saved human offer from the previous rules retains its original terms.
  const recruiterId = legacyRecruiterId(run)
  if (!recruiterId) return run
  const targetId = accept
    ? run.humanId
    : chooseRecruit(
        run,
        recruiterId,
        livingLoyals(run).filter((id) => id !== run.humanId),
        15331
      )
  if (!targetId) return run
  const completed = completeRecruitment(run, { kind: 'invitation', recruiterId, targetId }, true)
  if (accept) return completed
  return {
    ...completed,
    private: {
      ...completed.private,
      pendingNight: {
        targetId: run.humanId,
        blocked: view.shielded,
        recruitedId: targetId,
      },
    },
  }
}
