import { finishOpeningBoundary, openingNightProtected } from './firstSeasonOpening.ts'
import { mulberry32, seededPick } from '../store/rng.ts'
import { hashId, isCurrentCommand, knownTeammateIds } from './run.ts'
import type { CommandToken, Run } from './run.ts'
import { nightShieldReads, shieldRoll } from './nightShields.ts'
import type { ShieldRead } from './nightShields.ts'
import { getSocialPersonality } from '../social/socialPersonalityBank.ts'
import { getSocialView, rapport } from './social.ts'
import { chooseTarget, resolutionPerspective } from './strategy.ts'
import type { Ballot } from './table.ts'
import { deliverNightDecision } from './dayFlow.ts'
import { hasPaidNightShield, pendingPaidNightShieldPurchase } from './economy.ts'
import { createCastleJudgment } from './castleJudgment.ts'
import { canConvertCastleGuest } from './conversionRules.ts'
import {
  aiAlphaDouble,
  aiDoctorTarget,
  aiExtrasenseTarget,
  aiSurveyGroup,
  aiWitchOrRedirect,
} from './castleRoleDecisions.ts'
import { fulfillRoleStrategy } from './roleStrategyEffects.ts'
import {
  recruitmentFor,
  recruitmentPending,
  requiredRecruiterId,
  resolveRecruitment,
} from './recruitment.ts'
import { openLoyalSweep } from './settlement.ts'
import {
  activeDoctorWard,
  castleRoleFor,
  doctorWardAllowed,
  ILLUSIONIST_GROUP_SIZE,
  replaceCastleRole,
  eligibleCastleRole,
  isConcealedSecretBetrayer,
  passCastleRole,
  recordCastleRoleUse,
  spendCastleRole,
  turnCursedGuest,
  type NightPower,
} from './castleRoles.ts'
import { FINALE_CAST_SIZE } from './seasonPhases.ts'
import { afterCastleDeparture, unsealSecretBetrayer } from './castleRoleEvents.ts'
import { composeConclaveConversation, type ConclaveStyle } from './conclaveConversation.ts'
import { publicTableMemory, TABLE_PRESSURE } from './tableConsequences.ts'
import type { CinematicCastMember } from './CinematicScene'
import { confrontationPitchFactor } from './betrayerConfrontation.ts'

export type ConclaveProposal = {
  speakerId: string
  speakerName: string
  portrait?: string
  nomineeId: string
  nomineeName: string
  argument: string
}

export type ConclaveLine = Omit<ConclaveProposal, 'nomineeId' | 'nomineeName'> & {
  nomineeName?: string
}

export type ConclaveView = {
  targetIds: string[]
  proposals: ConclaveProposal[]
  discussion: ConclaveLine[]
  shieldBriefing?: ConclaveLine[]
  runoff?: string
  ownArgument?: string
  alphaAvailable?: boolean
  nominationBlocked?: boolean
  sealed?: boolean
}

type ShieldBriefing = {
  speakerId: string
  subjectId: string
  read: ShieldRead
}

function isActiveBetrayer(run: Run, actorId: string) {
  return (
    run.private.betrayers.includes(actorId) &&
    run.seats.some(({ id, exit }) => id === actorId && !exit)
  )
}

export function hasActiveBetrayer(run: Run) {
  return run.private.betrayers.some((id) => isActiveBetrayer(run, id))
}

function mayAttendConclave(run: Run, actorId: string) {
  return isActiveBetrayer(run, actorId) && !isConcealedSecretBetrayer(run, actorId)
}

function activeSecretBetrayer(run: Run) {
  return run.private.betrayers.find(
    (id) => isConcealedSecretBetrayer(run, id) && isActiveBetrayer(run, id)
  )
}

type NightRolePrompt =
  | { roleId: 'doctor' | 'extrasense' | 'dark-angel' | 'columbus'; targetIds: string[] }
  | { roleId: 'illusionist'; targetIds?: string[] }
  | { roleId: 'good-witch'; targetIds?: never }

function nightRoleFor(run: Run, actorId: string): NightRolePrompt | undefined {
  // The player's options must not disclose that recruitment is scheduled.
  if (run.phase !== 'night' || run.private.conclaveVote || recruitmentPending(run)) return
  const card = castleRoleFor(run, actorId)
  if (!card || card.passedDay === run.day || !eligibleCastleRole(run, actorId, card.roleId)) return
  if (card.roleId === 'good-witch') return { roleId: card.roleId }
  if (card.roleId === 'illusionist')
    return run.ruleset === 'balanced-v2'
      ? {
          roleId: 'illusionist',
          targetIds: run.seats
            .filter(({ id, exit }) => !exit && !openingNightProtected(run, id))
            .map(({ id }) => id),
        }
      : { roleId: 'illusionist' }
  if (
    card.roleId !== 'doctor' &&
    card.roleId !== 'extrasense' &&
    card.roleId !== 'columbus' &&
    (card.roleId !== 'dark-angel' || run.ruleset !== 'balanced-v2')
  )
    return
  return {
    roleId: card.roleId,
    targetIds: run.seats
      .filter(
        ({ id, exit }) =>
          !exit &&
          (card.roleId === 'doctor'
            ? doctorWardAllowed(run, card, id)
            : card.roleId === 'dark-angel' || id !== actorId)
      )
      .map(({ id }) => id),
  }
}

export function nightCastleRoleFor(run: Run, actorId: string | null) {
  return actorId === run.humanId ? nightRoleFor(run, actorId) : undefined
}

export function resolveNightCastleRole(
  run: Run,
  token: CommandToken,
  choice?: string | readonly string[] | true
): Run {
  if (
    !isCurrentCommand(run, token) ||
    run.presentation?.length ||
    pendingPaidNightShieldPurchase(run)
  )
    return run
  const prompt = nightCastleRoleFor(run, run.humanId)
  if (!prompt) return run
  if (choice === undefined) return passCastleRole(run, run.humanId)
  if (prompt.roleId === 'columbus') {
    return Array.isArray(choice)
      ? spendCastleRole(run, run.humanId, { roleId: prompt.roleId, guestIds: choice })
      : run
  }
  if (prompt.roleId === 'illusionist' && prompt.targetIds) {
    if (
      !Array.isArray(choice) ||
      choice.length !== ILLUSIONIST_GROUP_SIZE ||
      new Set(choice).size !== ILLUSIONIST_GROUP_SIZE ||
      !choice.every((id) => prompt.targetIds?.includes(id))
    )
      return run
    // Commit the two destinations, but resolve the murder before revealing the chosen recipient.
    const committed = spendCastleRole(run, run.humanId, { roleId: 'illusionist', guestIds: choice })
    if (committed === run) return run
    const resolved = resolveConclaveBallot(
      committed,
      { ...token, revision: committed.revision },
      undefined,
      'illusionist'
    )
    // A replacement or blocked proposal must not consume the one-time decoy.
    const redirected = resolved.private.pendingNight?.castleEffect?.kind === 'illusionist'
    const original = castleRoleFor(run, run.humanId)
    return redirected || !original ? resolved : replaceCastleRole(resolved, original)
  }
  if (
    prompt.roleId === 'doctor' ||
    prompt.roleId === 'extrasense' ||
    prompt.roleId === 'dark-angel'
  ) {
    return typeof choice === 'string' && prompt.targetIds.includes(choice)
      ? spendCastleRole(run, run.humanId, { roleId: prompt.roleId, targetId: choice })
      : run
  }
  if (choice !== true) return run
  return resolveConclaveBallot(run, token, undefined, prompt.roleId)
}

function spendAiNightRoles(run: Run) {
  if (!run.private.castleRoles?.length) return run
  let next = run
  for (const { id } of run.seats) {
    if (id === run.humanId) continue
    const prompt = nightRoleFor(next, id)
    if (!prompt?.targetIds || prompt.roleId === 'illusionist') continue
    if (prompt.roleId === 'columbus') {
      const guestIds = aiSurveyGroup(next, id, prompt.targetIds)
      if (guestIds) next = spendCastleRole(next, id, { roleId: 'columbus', guestIds })
      continue
    }
    const targetId =
      prompt.roleId === 'doctor'
        ? aiDoctorTarget(next, id, prompt.targetIds)
        : prompt.roleId === 'dark-angel'
          ? aiWitchOrRedirect(next, id, 'good-witch')
            ? aiDoctorTarget(next, id, prompt.targetIds)
            : undefined
          : aiExtrasenseTarget(next, id, prompt.targetIds)
    if (targetId) next = spendCastleRole(next, id, { roleId: prompt.roleId, targetId })
  }
  // The Night command commits these private preparations in the same revision.
  return next === run ? run : { ...next, revision: run.revision }
}

function hasNightShield(run: Run, targetId: string) {
  return run.private.nightShieldIds.includes(targetId) || hasPaidNightShield(run, targetId)
}

function aiNightPower(run: Run, roleId: NightPower) {
  const card = run.private.castleRoles?.find((card) => card.roleId === roleId)
  if (!card || card.guestId === run.humanId || !eligibleCastleRole(run, card.guestId, roleId))
    return
  if (aiWitchOrRedirect(run, card.guestId, roleId)) return card.guestId
}

function hasMurderConclave(run: Run) {
  return (
    !run.private.conclaveVote &&
    hasActiveBetrayer(run) &&
    run.seats.some(
      ({ id, exit }) => !exit && id !== run.immunityId && !run.private.betrayers.includes(id)
    )
  )
}

export function aiGoodWitch(run: Run) {
  const witch = aiNightPower(run, 'good-witch')
  return witch && hasMurderConclave(run) ? witch : undefined
}

function cancelMurder(run: Run, witch: string): Run {
  const spent = spendCastleRole(run, witch, { roleId: 'good-witch' })
  if (spent === run) return run
  const prevented: Run = {
    ...spent,
    phase: 'night-resolved',
    private: {
      ...spent.private,
      pendingNight: { targetId: null, blocked: false, castleEffect: { kind: 'good-witch' } },
    },
  }
  return fulfillRoleStrategy(prevented, witch, { kind: 'good-witch-protect' })
}

export function nightTargets(run: Run, actorId: string): string[] {
  if (run.phase !== 'night' || !mayAttendConclave(run, actorId) || requiredRecruiterId(run))
    return []
  const ward = darkAngelWard(run, actorId)
  return run.seats
    .filter(
      ({ id, exit }) =>
        !exit &&
        id !== run.immunityId &&
        id !== ward &&
        !openingNightProtected(run, id) &&
        (!run.private.betrayers.includes(id) || isConcealedSecretBetrayer(run, id))
    )
    .map(({ id }) => id)
}

function darkAngelWard(run: Run, voterId: string) {
  return run.private.castleRoles?.find(
    ({ used }) =>
      used?.roleId === 'dark-angel' &&
      !used.ward &&
      used.day === run.day &&
      used.targetId === voterId
  )?.guestId
}

function protectDarkAngel(run: Run, ballots: readonly Ballot[]): Run {
  const angel = run.private.castleRoles?.find(({ roleId }) => roleId === 'dark-angel')
  if (
    run.ruleset === 'balanced-v2' ||
    !angel?.boundBetrayerId ||
    !eligibleCastleRole(run, angel.guestId, 'dark-angel') ||
    !ballots.some(
      ({ voterId, targetId }) => voterId === angel.boundBetrayerId && targetId === angel.guestId
    )
  )
    return run
  return recordCastleRoleUse(run, angel, {
    roleId: 'dark-angel',
    day: run.day,
    targetId: angel.boundBetrayerId,
  })
}

function alphaNominations(run: Run, nominations: Ballot[], humanDouble: boolean) {
  const alpha = run.private.castleRoles?.find(({ roleId }) => roleId === 'alpha-betrayer')
  const ballot = nominations.find(({ voterId }) => voterId === alpha?.guestId)
  if (!alpha || !ballot || !eligibleCastleRole(run, alpha.guestId, 'alpha-betrayer'))
    return { run, nominations }
  const base = countVotes(nominations)
  const support = base.get(ballot.targetId) ?? 0
  const useful =
    !majorityTarget(base, nominations.length) && support >= Math.max(...base.values()) - 1
  const use =
    alpha.guestId === run.humanId
      ? humanDouble && (run.ruleset !== 'balanced-v2' || useful)
      : useful &&
        aiAlphaDouble(run, alpha.guestId, ballot.targetId, support === Math.max(...base.values()))
  if (!use) return { run, nominations }
  return {
    run: recordCastleRoleUse(run, alpha, { roleId: 'alpha-betrayer', day: run.day }),
    nominations: nominations.map((row): Ballot => (row === ballot ? { ...row, weight: 2 } : row)),
  }
}

function tallyNightBallots(run: Run, choices: readonly Ballot[]) {
  const electorate = new Map(
    run.private.betrayers
      .map((id) => [id, nightTargets(run, id)] as const)
      .filter(([, targets]) => targets.length)
  )
  if (choices.length !== electorate.size) return

  const tally = new Map<string, number>()
  for (const { voterId, targetId, weight } of choices) {
    if (!electorate.get(voterId)?.includes(targetId)) return
    if (
      weight !== undefined &&
      (weight !== 2 ||
        castleRoleFor(run, voterId)?.used?.roleId !== 'alpha-betrayer' ||
        castleRoleFor(run, voterId)?.used?.day !== run.day)
    )
      return
    electorate.delete(voterId)
    tally.set(targetId, (tally.get(targetId) ?? 0) + (weight ?? 1))
  }
  return tally
}

function majorityTarget(tally: ReadonlyMap<string, number>, ballotCount: number) {
  return [...tally].find(([, count]) => count > ballotCount / 2)?.[0]
}

function leadingTargets(tally: ReadonlyMap<string, number>) {
  const highest = Math.max(...tally.values())
  return [...tally].filter(([, count]) => count === highest).map(([id]) => id)
}

function countVotes(ballots: readonly Ballot[]) {
  const tally = new Map<string, number>()
  for (const { targetId, weight } of ballots)
    tally.set(targetId, (tally.get(targetId) ?? 0) + (weight ?? 1))
  return tally
}

function ballotLine(
  run: Run,
  ballots: readonly Ballot[],
  displayName: (id: string, fallback: string) => string = (_, name) => name
) {
  return [...countVotes(ballots)]
    .sort((a, b) => b[1] - a[1])
    .map(
      ([id, count]) =>
        `${displayName(id, run.seats.find((seat) => seat.id === id)?.name ?? 'Guest')} ${count}`
    )
    .join(' · ')
}

function runoffTargets(nominations: readonly Ballot[]) {
  const tally = countVotes(nominations)
  const leaders = leadingTargets(tally)
  return leaders.length > 1 ? leaders : [...tally.keys()]
}

export function conclaveGuests(run: Run, actorId: string | null) {
  if (!actorId || !mayAttendConclave(run, actorId)) return []
  const known = new Set([actorId, ...knownTeammateIds(run, actorId)])
  return run.seats
    .filter(({ id }) => run.private.betrayers.includes(id) && !isConcealedSecretBetrayer(run, id))
    .flatMap<CinematicCastMember>(({ id, name, portrait, exit }, conclaveSeat) => {
      if (exit) return []
      return known.has(id)
        ? [{ id, name, portrait, human: id === run.humanId, conclaveSeat }]
        : [{ id: 'hooded-' + conclaveSeat, name: 'Hooded guest', concealed: true, conclaveSeat }]
    })
}

export function rememberHumanConclave(run: Run): Run {
  if (run.phase !== 'night') return run
  const met = new Set(run.private.humanConclaveGuestIds)
  const knownCount = met.size
  for (const guest of conclaveGuests(run, run.humanId)) {
    if (!guest.concealed) met.add(guest.id)
  }
  return met.size === knownCount
    ? run
    : { ...run, private: { ...run.private, humanConclaveGuestIds: [...met] } }
}

export function resolveNight(
  run: Run,
  token: CommandToken,
  choices: readonly Ballot[],
  nominations: readonly Ballot[] = choices
): Run {
  if (run.phase !== 'night' || !isCurrentCommand(run, token)) return run
  if (
    run.private.departurePower ||
    pendingPaidNightShieldPurchase(run) ||
    run.presentation?.includes('recruitment-answer') ||
    recruitmentPending(run) ||
    requiredRecruiterId(run) ||
    nightCastleRoleFor(run, run.humanId)
  )
    return run
  if (choices.some(({ weight }) => weight !== undefined) || !tallyNightBallots(run, choices))
    return run
  const secretId = activeSecretBetrayer(run)
  if (secretId === run.humanId) return run
  const witch = aiGoodWitch(run)
  if (witch) return cancelMurder(run, witch)
  const warded = protectDarkAngel(run, choices)
  if (warded === run)
    return secretId
      ? resolveSealedVote(run, secretId, choices)
      : resolveNightBallot(run, choices, nominations)
  const updated = choices.flatMap(({ voterId, targetId }) => {
    const targets = nightTargets(warded, voterId)
    const eligible = targets.includes(targetId)
      ? targetId
      : chooseNominee(warded, voterId, targets, [])
    return eligible ? [{ voterId, targetId: eligible }] : []
  })
  return secretId
    ? resolveSealedVote(warded, secretId, updated)
    : resolveNightBallot(warded, updated, updated)
}

function resolveNightBallot(
  run: Run,
  choices: readonly Ballot[],
  nominations: readonly Ballot[],
  power?: NightPower
): Run {
  const tally = tallyNightBallots(run, choices)
  const nominated = choices === nominations ? tally : tallyNightBallots(run, nominations)
  if (!tally || !nominated || [...tally.keys()].some((id) => !nominated.has(id))) return run
  const witch = aiGoodWitch(run)
  if (witch) return cancelMurder(run, witch)

  const leaders = leadingTargets(tally)
  const alpha =
    run.ruleset === 'balanced-v2' && leaders.length > 1
      ? run.private.castleRoles?.find((card) => card.roleId === 'alpha-betrayer')
      : undefined
  const castingVote =
    alpha &&
    choices.find(({ voterId, targetId }) => voterId === alpha.guestId && leaders.includes(targetId))
  const decisive =
    castingVote &&
    (alpha.used?.day === run.day || eligibleCastleRole(run, alpha.guestId, 'alpha-betrayer'))
  if (decisive && alpha.used?.day !== run.day)
    run = recordCastleRoleUse(run, alpha, { roleId: 'alpha-betrayer', day: run.day })
  const byDraw = leaders.length > 1 && !decisive
  const originalTargetId = decisive
    ? castingVote.targetId
    : byDraw
      ? seededPick(mulberry32(run.publicSeed ^ Math.imul(run.day, 1229)), leaders.sort())
      : (leaders[0] ?? null)
  return resolveNightTarget(run, originalTargetId, byDraw, power)
}

function resolveNightTarget(
  run: Run,
  originalTargetId: string | null,
  byDraw: boolean,
  power?: NightPower,
  sealedBallot?: NonNullable<Run['private']['pendingNight']>['sealedBallot']
): Run {
  let prepared = spendAiNightRoles(run)
  let targetId = originalTargetId
  let castleEffect: NonNullable<Run['private']['pendingNight']>['castleEffect']
  const illusionist = power === 'illusionist' ? run.humanId : aiNightPower(run, 'illusionist')
  if (originalTargetId && illusionist) {
    let candidates = run.seats.filter(
      ({ id, exit }) => !exit && id !== originalTargetId && !openingNightProtected(run, id)
    )
    const card = castleRoleFor(prepared, illusionist)
    let spent = prepared
    if (run.ruleset === 'balanced-v2') {
      const committed =
        card?.used?.roleId === 'illusionist' && card.used.day === run.day
          ? card.used.guestIds
          : undefined
      if (committed && card) {
        candidates = candidates.filter(({ id }) => committed.includes(id))
        if (candidates.length) spent = replaceCastleRole(prepared, card)
      } else {
        const ranked = createCastleJudgment(prepared, illusionist).rank(
          'kamikaze',
          candidates.map(({ id }) => id)
        )
        const ids = ranked.slice(0, ILLUSIONIST_GROUP_SIZE).map(({ id }) => id)
        spent = spendCastleRole(prepared, illusionist, { roleId: 'illusionist', guestIds: ids })
        candidates = candidates.filter(({ id }) => ids.includes(id))
      }
    } else if (candidates.length) {
      spent = spendCastleRole(prepared, illusionist, { roleId: 'illusionist' })
    }
    if (spent !== prepared) {
      const random = mulberry32(
        (run.private.recruitmentSeed ?? hashId(run.id)) ^ Math.imul(run.day, 16217)
      )
      targetId = seededPick(random, candidates).id
      prepared = fulfillRoleStrategy(spent, illusionist, { kind: 'illusionist-redirect' })
      castleEffect = { kind: 'illusionist', originalTargetId }
    }
  }
  const protectedTarget = Boolean(
    targetId &&
    (targetId === run.immunityId ||
      hasNightShield(prepared, targetId) ||
      activeDoctorWard(prepared, targetId) ||
      isConcealedSecretBetrayer(prepared, targetId))
  )
  if (run.ruleset === 'balanced-v2' && targetId && protectedTarget) {
    for (const card of prepared.private.castleRoles ?? []) {
      const used = card.used
      if (
        (used?.roleId === 'doctor' || (used?.roleId === 'dark-angel' && used.ward)) &&
        used.day === run.day &&
        used.targetId === targetId &&
        targetId !== run.immunityId &&
        !hasNightShield(prepared, targetId) &&
        !isConcealedSecretBetrayer(prepared, targetId)
      )
        prepared = replaceCastleRole(prepared, { ...card, used: { ...used, saved: true } })
    }
  }
  if (
    targetId &&
    canConvertCastleGuest(prepared) &&
    !castleEffect &&
    !protectedTarget &&
    eligibleCastleRole(prepared, targetId, 'cursed')
  )
    castleEffect = { kind: 'cursed' }
  return {
    ...prepared,
    revision: run.revision + 1,
    phase: 'night-resolved',
    private: {
      ...prepared.private,
      pendingNight: {
        targetId,
        blocked: protectedTarget || castleEffect?.kind === 'cursed',
        byDraw,
        ...(sealedBallot && { sealedBallot }),
        ...(castleEffect && { castleEffect }),
      },
    },
  }
}

function discussShields(run: Run): ShieldBriefing[] {
  const candidates = new Set(
    run.seats.filter(({ id, exit }) => !exit && id !== run.immunityId).map(({ id }) => id)
  )
  return run.seats.flatMap(({ id: speakerId }) => {
    if (speakerId === run.humanId || !mayAttendConclave(run, speakerId)) return []
    const teammates = knownTeammateIds(run, speakerId)
    const ranked = [...nightShieldReads(run, speakerId)]
      .filter(
        ([id, read]) =>
          id !== speakerId && candidates.has(id) && !teammates.includes(id) && !read.publicAwardOnly
      )
      .sort(
        ([, a], [, b]) =>
          Math.max(b.protected, b.exposed * 0.6) - Math.max(a.protected, a.exposed * 0.6)
      )
    const topic = ranked.find(([, read]) => Math.max(read.protected, read.exposed) >= 0.1)
    if (!topic) return []
    const [subjectId, read] = topic
    const personality = getSocialPersonality(speakerId)
    const discretion = rapport(run.social, speakerId, subjectId) * personality.loyalty * 0.38
    const willingness =
      0.48 +
      personality.strategicCalculation * 0.25 +
      personality.gossipPropensity * 0.18 -
      discretion
    return shieldRoll(run, speakerId, 20491) < willingness ? [{ speakerId, subjectId, read }] : []
  })
}

function chooseNominee(
  run: Run,
  actorId: string,
  eligibleIds: string[],
  briefing: readonly ShieldBriefing[],
  pitchId?: string
) {
  const perspective = resolutionPerspective(run, actorId, eligibleIds)
  const shieldReads = perspective.shieldReads ?? new Map<string, ShieldRead>()
  for (const { speakerId, subjectId, read } of briefing) {
    if (speakerId === actorId || !eligibleIds.includes(subjectId)) continue
    const own = shieldReads.get(subjectId)
    const trust = rapport(run.social, actorId, speakerId)
    const weight = (0.38 + trust * 0.3) * (read.conflicting ? 0.6 : 1)
    const protectedRead = Math.max(own?.protected ?? 0, read.protected * weight)
    const exposed = Math.max(own?.exposed ?? 0, read.exposed * weight)
    shieldReads.set(subjectId, {
      protected: protectedRead,
      exposed,
      conflicting: Boolean(own?.conflicting || (protectedRead > 0 && exposed > 0)),
      firsthand: own?.firsthand ?? false,
      witnessedGift: own?.witnessedGift ?? false,
    })
  }
  const danger =
    pitchId &&
    run.lastTable?.witnesses?.some(
      ({ speakerId, targetId }) =>
        pitchId === speakerId &&
        (targetId === actorId ||
          perspective.teammates.includes(targetId) ||
          targetId === perspective.revealedBetrayer)
    )
  const trust = rapport(run.social, actorId, run.humanId)
  const fallout = publicTableMemory(run.social, run.humanId, actorId, run.day - 1, run.day).strain
  const nightPitch =
    run.dayFlow && pitchId
      ? {
          id: pitchId,
          weight:
            Math.max(0, 0.04 + trust * 0.2 + (danger ? 0.16 : 0) - fallout * 0.17) *
            confrontationPitchFactor(run, actorId),
        }
      : undefined
  const turned = castleRoleFor(run, actorId)?.used
  if (turned?.roleId === 'cursed' && run.day <= turned.day + 3) {
    const judgment = createCastleJudgment(run, actorId)
    const formerRival = judgment
      .rank('cursed', eligibleIds)
      .find(({ attackedMe, risk, close }) => attackedMe && risk !== 'protected' && !close)
    if (formerRival && judgment.mood === 'wounded') return formerRival.id
  }
  return chooseTarget({ ...perspective, shieldReads, nightPitch }, 'night')
}

function nominate(run: Run, briefing: readonly ShieldBriefing[], humanTargetId?: string): Ballot[] {
  return run.seats.flatMap(({ id: voterId }) => {
    const eligibleIds = nightTargets(run, voterId)
    if (!eligibleIds.length) return []
    const targetId =
      voterId === run.humanId && humanTargetId && eligibleIds.includes(humanTargetId)
        ? humanTargetId
        : chooseNominee(run, voterId, eligibleIds, briefing, humanTargetId)
    return targetId ? [{ voterId, targetId }] : []
  })
}

function caseFor(run: Run, voterId: string, targetId: string) {
  const ownConversations = getSocialView(run, voterId)
  const read = nightShieldReads(run, voterId).get(targetId)
  const publicBallot = run.lastTable?.blind ? undefined : run.lastTable
  const teammates = knownTeammateIds(run, voterId)
  const againstUs = (id: string) => id === voterId || teammates.includes(id)
  const witnessed = run.lastTable?.witnesses?.find(
    ({ speakerId, targetId: accused }) =>
      speakerId === targetId &&
      (againstUs(accused) ||
        run.seats.some(({ id, exit }) => id === accused && exit?.revealedRole === 'betrayer'))
  )
  if (witnessed) {
    return witnessed.targetId === voterId
      ? 'They put me on the spot at the Table. I would rather they had no chance to do it again.'
      : 'They spoke against our side. Another morning gives them time to build on it.'
  }
  if (voterId === run.humanId && read) {
    if (read.publicAwardOnly) return 'They won a Night Shield. They could have passed it on.'
    if (read.conflicting) return 'The stories about their Night Shield don’t agree.'
    if (read.witnessedGift) return 'You know they received a shield. It could have changed hands.'
    if (read.protected) return 'You’ve heard they might have a Night Shield.'
    if (read.exposed) return 'You’ve heard they might have no Night Shield.'
  }
  if (
    run.lastTable?.campaigns?.some(
      (claim) => claim.speakerId === targetId && againstUs(claim.targetId)
    )
  ) {
    return 'They started a case against our side. Give them another day and it might stick.'
  }
  const castAgainst = publicBallot?.revealedBallots?.find(
    ({ voterId }) => voterId === targetId
  )?.targetId
  if (castAgainst === voterId)
    return 'My name was on their slate. I’d rather they didn’t get another one.'
  if (castAgainst && teammates.includes(castAgainst))
    return 'They voted against one of us. I don’t want that vote turning into a bloc.'
  if (voterId !== run.humanId && read && !read.conflicting && read.exposed > 0.38) {
    return 'I heard they might be unprotected tonight. I’d take that chance.'
  }
  if (rapport(ownConversations, voterId, targetId) > 0.12) {
    return 'They trust me. No one will expect me to push for their letter.'
  }
  if ((publicBallot?.tally[targetId] ?? 0) > 0) {
    return 'Their name was already on the ballot. An empty chair sends that vote somewhere else.'
  }
  if (
    ownConversations.some(
      ({ suspectId, kind, day }) =>
        suspectId === targetId &&
        day >= run.day - 1 &&
        (kind === 'share-suspicion' || kind === 'vote-plan' || kind === 'ask-about')
    )
  ) {
    return 'Their name came up in private. Their absence would change that conversation.'
  }
  const possibilities = [
    'It’s a quieter choice. Let the room wonder what we saw in them.',
    'I’d rather make them guess than send the letter everyone expects.',
    'We could choose someone the room won’t see coming.',
  ]
  const position = run.seats.findIndex(({ id }) => id === voterId)
  return possibilities[(run.day + position) % possibilities.length]
}

function projectedTargets(run: Run, actorId: string, known: ReadonlySet<string>) {
  const ward = darkAngelWard(run, actorId)
  return run.seats
    .filter(
      ({ id, exit }) =>
        !exit && id !== actorId && id !== run.immunityId && id !== ward && !known.has(id)
    )
    .map(({ id }) => id)
}

function sealedShortlist(run: Run, secretId: string, nominations: readonly Ballot[]) {
  const ward = darkAngelWard(run, secretId)
  const targets = run.seats.flatMap(({ id, exit }) =>
    !exit &&
    id !== run.immunityId &&
    id !== ward &&
    !openingNightProtected(run, id) &&
    !run.private.betrayers.includes(id)
      ? [id]
      : []
  )
  // Shared nominations narrow the slate. A split Conclave sends an extra reserve name.
  const preferred = [...countVotes(nominations)]
    .sort((a, b) => b[1] - a[1])
    .flatMap(([id]) => (targets.includes(id) ? [id] : []))
  const limit = Math.max(
    2,
    Math.min(4, preferred.length === nominations.length ? preferred.length + 1 : preferred.length)
  )
  const reserve = targets.filter((id) => !preferred.includes(id))
  while (preferred.length < limit && reserve.length) {
    const backup = chooseNominee(run, nominations[0]?.voterId ?? secretId, reserve, [])
    if (!backup) break
    preferred.push(backup)
    reserve.splice(reserve.indexOf(backup), 1)
  }
  return preferred.slice(0, limit)
}

function resolveSealedVote(
  run: Run,
  secretId: string,
  nominations: readonly Ballot[],
  humanTargetId?: string,
  power?: NightPower
) {
  const shortlist = sealedShortlist(run, secretId, nominations)
  if (
    secretId === run.humanId &&
    (humanTargetId ? !shortlist.includes(humanTargetId) : shortlist.length > 0)
  )
    return run
  const targetId =
    (secretId === run.humanId
      ? humanTargetId
      : createCastleJudgment(run, secretId).rank('secret-betrayer', shortlist)[0]?.id) ?? null
  const warded = targetId ? protectDarkAngel(run, [{ voterId: secretId, targetId }]) : run
  if (warded !== run) {
    if (secretId === run.humanId) return { ...warded, revision: run.revision + 1 }
    return resolveSealedVote(warded, secretId, nominations, undefined, power)
  }
  return resolveNightTarget(
    run,
    targetId,
    false,
    power,
    targetId ? { voterId: secretId, targetId, shortlist } : undefined
  )
}

export function getConclaveView(
  run: Run,
  actorId: string | null,
  selectedId?: string,
  translate: (source: string) => string = (source) => source,
  displayName: (id: string, fallback: string) => string = (_, name) => name
): ConclaveView | null {
  if (
    run.phase !== 'night' ||
    !actorId ||
    !isActiveBetrayer(run, actorId) ||
    recruitmentPending(run) ||
    requiredRecruiterId(run) ||
    (aiGoodWitch(run) && recruitmentFor(run, actorId)?.kind !== 'choose')
  )
    return null

  if (isConcealedSecretBetrayer(run, actorId)) {
    return {
      sealed: true,
      targetIds: sealedShortlist(run, actorId, nominate(run, discussShields(run))),
      proposals: [],
      discussion: [],
      ...(darkAngelWard(run, actorId) && { nominationBlocked: true }),
    }
  }

  const known = new Set(knownTeammateIds(run, actorId))
  const seats = new Map(run.seats.map((seat) => [seat.id, seat]))
  const vote = run.private.conclaveVote
  const ward = darkAngelWard(run, actorId)
  const targetIds = vote
    ? runoffTargets(vote.nominations).filter((id) => id !== ward)
    : projectedTargets(run, actorId, known)
  if (vote) {
    const unchanged = (id: string) => vote.nominations.find((ballot) => ballot.voterId === id)
    return {
      targetIds,
      proposals: [],
      discussion: [],
      runoff: ballotLine(run, vote.nominations, displayName),
      ...(ward && { nominationBlocked: true }),
      ownArgument:
        selectedId === unchanged(actorId)?.targetId
          ? translate('You are keeping your vote.')
          : undefined,
    }
  }
  const guests = conclaveGuests(run, actorId)
  const participants = run.seats.filter(({ id }) => mayAttendConclave(run, id))
  const speakerIdFor = (id: string) => guests[participants.findIndex((seat) => seat.id === id)].id
  const styles = new Map<string, ConclaveStyle>(
    participants.map(({ id }) => {
      const personality = getSocialPersonality(id)
      return [
        speakerIdFor(id),
        {
          assertive: personality.assertiveness >= 0.6,
          takesRisks: personality.riskTolerance >= 0.55,
        },
      ]
    })
  )
  const briefing = discussShields(run)
  const proposals = nominate(run, briefing).flatMap(({ voterId, targetId }) => {
    if (voterId === actorId) return []
    const speaker = known.has(voterId) ? seats.get(voterId) : undefined
    const nominee = seats.get(targetId)
    if (!nominee) return []
    return [
      {
        speakerId: speakerIdFor(voterId),
        speakerName: speaker ? displayName(speaker.id, speaker.name) : translate('Hooded voice'),
        portrait: speaker?.portrait,
        nomineeId: targetId,
        nomineeName: displayName(nominee.id, nominee.name),
        argument: translate(caseFor(run, voterId, targetId)),
      },
    ]
  })
  const ownArgument =
    selectedId && targetIds.includes(selectedId)
      ? translate(caseFor(run, actorId, selectedId))
      : undefined
  const shieldBriefing = briefing.flatMap(({ speakerId, subjectId, read }) => {
    if (speakerId === actorId) return []
    const speaker = known.has(speakerId) ? seats.get(speakerId) : undefined
    const seat = seats.get(subjectId)
    if (!seat) return []
    const subject = displayName(subjectId, seat.name)
    const argument = read.conflicting
      ? `I heard two different stories about ${subject} and that shield. I'd keep a second name ready.`
      : read.protected >= read.exposed
        ? read.witnessedGift
          ? `I think ${subject} got a shield earlier. They might have passed it on.`
          : read.firsthand
            ? `${subject} told me they had a shield. Could be a bluff. Do we want to risk it?`
            : `I heard ${subject} might have a shield. It's secondhand. Who else have we got?`
        : read.firsthand
          ? `${subject} says they have no shield. They could be trying to draw us in.`
          : `I heard ${subject} might be open tonight. I can't vouch for it.`
    return [
      {
        speakerId: speakerIdFor(speakerId),
        speakerName: speaker ? displayName(speaker.id, speaker.name) : translate('Hooded voice'),
        portrait: speaker?.portrait,
        aboutId: subjectId,
        cautionsAgainstTarget: read.conflicting || read.protected >= read.exposed,
        argument: translate(argument),
      },
    ]
  })
  const lastTable = run.lastTable
  const publicReceipt =
    lastTable?.blind === false &&
    run.seats.find(({ id }) => id === lastTable.banishedId)?.exit?.day === run.day
      ? lastTable
      : undefined
  const grievance = participants
    .filter(({ id }) => known.has(id) && knownTeammateIds(run, id).includes(actorId))
    .map((seat) => {
      const memory = publicTableMemory(run.social, actorId, seat.id, run.day, run.day)
      if (memory.spoke || memory.voted) return { seat, ...memory }
      // An older save can still recall the most recent public receipt that both guests saw.
      const spoke =
        publicReceipt?.campaigns?.some(
          ({ speakerId, targetId }) => speakerId === actorId && targetId === seat.id
        ) ?? false
      const voted =
        publicReceipt?.revealedBallots?.some(
          ({ voterId, targetId }) => voterId === actorId && targetId === seat.id
        ) ?? false
      const strain = (spoke ? TABLE_PRESSURE.case : 0) + (voted ? TABLE_PRESSURE.ballot : 0)
      return { seat, spoke, voted, strain }
    })
    .filter(({ strain, spoke, voted }) => strain >= 0.13 && (spoke || voted))
    .sort((left, right) => right.strain - left.strain)[0]
  const openingExchange = grievance
    ? [
        {
          speakerId: speakerIdFor(grievance.seat.id),
          speakerName: displayName(grievance.seat.id, grievance.seat.name),
          portrait: grievance.seat.portrait,
          argument: translate(
            grievance.spoke && grievance.voted
              ? 'You made a case against me and wrote my name down. Was that cover, or are we done protecting each other?'
              : grievance.voted
                ? 'You wrote my name down today. I need to know where we stand before we pick anyone tonight.'
                : 'You pushed the room toward me today. Next time, tell me before I have to guess what you’re doing.'
          ),
        },
      ]
    : []
  const discussion = composeConclaveConversation(
    proposals,
    shieldBriefing,
    translate,
    styles,
    openingExchange
  )
  const actor = seats.get(actorId)
  if (actor && targetIds.length) {
    const closingLines =
      participants.length > 1
        ? [
            'It’s almost sunrise. We need to act now.',
            'It’s a tough choice. Let’s make it together.',
            'We’ve talked through the risks. Let’s write down our choices.',
            'The castle will wake soon. Time for us to settle this.',
          ]
        : [
            'It’s almost sunrise. I have to act before the castle wakes.',
            'There’s no easy option tonight. I have to choose.',
          ]
    const closingVoice = mulberry32(run.publicSeed ^ Math.imul(run.day, 21611) ^ hashId(actorId))
    discussion.push({
      speakerId: actor.id,
      speakerName: displayName(actor.id, actor.name),
      portrait: actor.portrait,
      argument: translate(seededPick(closingVoice, closingLines)),
    })
  }
  return {
    targetIds,
    proposals,
    discussion,
    ownArgument,
    shieldBriefing,
    ...(ward && { nominationBlocked: true }),
    ...(eligibleCastleRole(run, actorId, 'alpha-betrayer') && { alphaAvailable: true }),
  }
}

export function getConclaveVerdict(run: Run, actorId: string | null) {
  if (run.phase !== 'night-resolved' || !actorId || !isActiveBetrayer(run, actorId)) return null
  const pending = run.private.pendingNight
  if (isConcealedSecretBetrayer(run, actorId) && !pending?.recruitedId && !pending?.sealedBallot)
    return null
  return pending
    ? {
        targetId:
          pending.castleEffect?.kind === 'illusionist'
            ? pending.castleEffect.originalTargetId
            : pending.targetId,
        byDraw: pending.byDraw,
      }
    : null
}

export function describeConclaveVerdict(
  run: Run,
  actorId: string | null,
  translate: (source: string) => string = (source) => source,
  displayName: (id: string, fallback: string) => string = (_, name) => name
) {
  const verdict = getConclaveVerdict(run, actorId)
  if (!verdict) return
  const recruitedId = run.private.pendingNight?.recruitedId
  if (recruitedId === actorId) {
    const [teammateId] = knownTeammateIds(run, actorId)
    const teammate = run.seats.find(({ id }) => id === teammateId)
    return teammate
      ? translate(
          `You joined the Betrayers. ${displayName(teammate.id, teammate.name)} is your teammate.`
        )
      : translate('You joined the Betrayers.')
  }
  if (recruitedId) {
    const recruit = run.seats.find(({ id }) => id === recruitedId)
    return translate(
      `${recruit ? displayName(recruit.id, recruit.name) : translate('A guest')} accepted your invitation to join the Betrayers.`
    )
  }
  const pending = run.private.pendingNight
  if (pending?.recruitmentOutcome === 'blocked')
    return translate('The summons was blocked. Everyone stays.')
  if (pending?.ultimatumRefused)
    return translate('The Loyal refused the ultimatum and will leave at dawn.')
  if (pending?.recruitmentOutcome === 'declined')
    return translate('The invitation was refused. Everyone stays.')
  if (!verdict.targetId) return translate('The Conclave chose no one.')
  const target = run.seats.find(({ id }) => id === verdict.targetId)
  const name = target ? displayName(target.id, target.name) : translate('A guest')
  const sealedBallot = run.private.pendingNight?.sealedBallot
  if (sealedBallot)
    return sealedBallot.voterId === actorId
      ? translate(`You chose ${name} from the sealed shortlist.`)
      : translate(`${name} was chosen.`)
  const vote = run.private.conclaveVote
  const finalBallots = vote?.runoff ?? vote?.nominations
  const tally =
    finalBallots &&
    translate(
      `${vote?.runoff ? 'Runoff' : 'Ballot'}: ${ballotLine(run, finalBallots, displayName)}.`
    )
  const changes = vote?.runoff?.filter(
    ({ voterId, targetId }) =>
      vote.nominations.find((ballot) => ballot.voterId === voterId)?.targetId !== targetId
  ).length
  const changeLine =
    changes === undefined
      ? undefined
      : changes === 0
        ? 'No votes changed.'
        : changes === 1
          ? 'One vote changed.'
          : `${changes} votes changed.`
  const majority =
    finalBallots &&
    majorityTarget(
      countVotes(finalBallots),
      finalBallots.reduce((sum, { weight }) => sum + (weight ?? 1), 0)
    )
  const decision = verdict.byDraw
    ? `${name} was chosen by draw.`
    : majority === verdict.targetId
      ? `${name} was chosen by majority vote.`
      : `${name} was chosen with the most votes.`
  return [tally, changeLine && translate(changeLine), translate(decision)].filter(Boolean).join(' ')
}

export function resolveConclave(
  run: Run,
  token: CommandToken,
  humanTargetId?: string,
  humanDouble = false,
  invite = false
): Run {
  if (
    run.phase !== 'night' ||
    !isCurrentCommand(run, token) ||
    recruitmentPending(run) ||
    run.presentation?.includes('recruitment-answer')
  )
    return run
  if (run.private.departurePower) return run
  if (pendingPaidNightShieldPurchase(run)) return run
  if (nightCastleRoleFor(run, run.humanId)) return run
  return resolveConclaveBallot(run, token, humanTargetId, undefined, humanDouble, invite)
}

function resolveConclaveBallot(
  run: Run,
  token: CommandToken,
  humanTargetId?: string,
  power?: NightPower,
  humanDouble = false,
  invite = false
): Run {
  if (recruitmentPending(run)) return run
  const compulsory = requiredRecruiterId(run)
  if (
    compulsory ||
    invite ||
    (!isActiveBetrayer(run, run.humanId) && !run.private.conclaveVote && hasActiveBetrayer(run))
  ) {
    const prepared = spendAiNightRoles(unsealSecretBetrayer(run))
    const recruited = resolveRecruitment(prepared, token, humanTargetId, invite)
    if (recruited !== prepared) {
      if (
        recruited.phase !== 'night' ||
        !recruited.private.recruitment?.ultimatumAnswer?.accepted ||
        isActiveBetrayer(recruited, recruited.humanId)
      )
        return recruited
      // When both Betrayers are AI, resolve their ordinary ballot in this same action.
      run = recruited
    } else if (compulsory || invite) return run
  }
  const witch = power === 'good-witch' && hasMurderConclave(run) ? run.humanId : aiGoodWitch(run)
  if (witch) {
    const cancelled = cancelMurder(run, witch)
    if (cancelled !== run) return cancelled
  }
  const humanIsBetrayer = mayAttendConclave(run, run.humanId)
  const pending = run.private.conclaveVote
  const briefing = discussShields(run)
  const secretId = activeSecretBetrayer(run)
  if (secretId === run.humanId)
    return resolveSealedVote(run, secretId, nominate(run, briefing), humanTargetId, power)
  if (pending) {
    const targets = runoffTargets(pending.nominations)
    const humanTargets = targets.filter((id) => id !== darkAngelWard(run, run.humanId))
    if (
      humanIsBetrayer &&
      humanTargets.length &&
      (!humanTargetId || !humanTargets.includes(humanTargetId))
    )
      return run
    return resolveConclaveRunoff(run, pending.nominations, targets, briefing, humanTargetId, power)
  }
  if (humanIsBetrayer) {
    const known = new Set(knownTeammateIds(run, run.humanId))
    const targetIds = projectedTargets(run, run.humanId, known)
    if (targetIds.length && (!humanTargetId || !targetIds.includes(humanTargetId))) return run
  }

  // An unknown Betrayer can appear to be a viable target. The private votes move to a backup.
  const proposed = nominate(run, briefing, humanIsBetrayer ? humanTargetId : undefined)
  const warded = protectDarkAngel(run, proposed)
  if (warded !== run && humanTargetId && darkAngelWard(warded, run.humanId) === humanTargetId)
    return { ...warded, revision: run.revision + 1 }
  const preparedBallot = alphaNominations(
    warded,
    warded === run
      ? proposed
      : nominate(warded, briefing, humanIsBetrayer ? humanTargetId : undefined),
    humanDouble
  )
  const { nominations } = preparedBallot
  run = preparedBallot.run
  const tally = tallyNightBallots(run, nominations)
  if (!tally) return run
  if (secretId) return resolveSealedVote(run, secretId, nominations, undefined, power)
  if (
    !nominations.length ||
    majorityTarget(
      tally,
      nominations.reduce((sum, { weight }) => sum + (weight ?? 1), 0)
    )
  ) {
    const resolved = resolveNightBallot(run, nominations, nominations, power)
    return resolved === run
      ? run
      : { ...resolved, private: { ...resolved.private, conclaveVote: { nominations } } }
  }
  if (humanIsBetrayer) {
    const prepared = spendAiNightRoles(run)
    return {
      ...prepared,
      revision: run.revision + 1,
      private: { ...prepared.private, conclaveVote: { nominations } },
    }
  }
  return resolveConclaveRunoff(
    run,
    nominations,
    runoffTargets(nominations),
    briefing,
    undefined,
    power
  )
}

function resolveConclaveRunoff(
  run: Run,
  nominations: Ballot[],
  targets: string[],
  briefing: readonly ShieldBriefing[],
  humanTargetId?: string,
  power?: NightPower
) {
  const tally = countVotes(nominations)
  const random = mulberry32(run.publicSeed ^ Math.imul(run.day, 4261))
  const runoff = nominations.map(({ voterId, targetId }) => {
    const nomination = { voterId, targetId }
    if (voterId === run.humanId && humanTargetId) return { voterId, targetId: humanTargetId }
    const alternatives = targets.filter(
      (id) => id !== targetId && id !== darkAngelWard(run, voterId)
    )
    const preferred = chooseNominee(run, voterId, alternatives, briefing, humanTargetId)
    if (!preferred) return nomination

    // The closer a proposal is to passing, the easier it is to compromise on it.
    const support = tally.get(preferred) ?? 0
    return !targets.includes(nomination.targetId) ||
      random() < 0.2 + support / (nominations.length * 2)
      ? { ...nomination, targetId: preferred }
      : nomination
  })
  const warded = protectDarkAngel(run, runoff)
  if (warded !== run) {
    if (humanTargetId && darkAngelWard(warded, run.humanId) === humanTargetId)
      return { ...warded, revision: run.revision + 1 }
    return resolveConclaveRunoff(warded, nominations, targets, briefing, humanTargetId, power)
  }
  const secretId = activeSecretBetrayer(run)
  if (secretId) {
    const prepared = { ...run, private: { ...run.private, conclaveVote: undefined } }
    return resolveSealedVote(prepared, secretId, runoff, undefined, power)
  }
  const resolved = resolveNightBallot(run, runoff, nominations, power)
  return resolved === run
    ? run
    : { ...resolved, private: { ...resolved.private, conclaveVote: { nominations, runoff } } }
}

export function revealDawn(run: Run, token: CommandToken): Run {
  const night = run.private.pendingNight
  if (
    run.phase !== 'night-resolved' ||
    !isCurrentCommand(run, token) ||
    run.presentation?.length ||
    !night
  )
    return run
  const turned =
    night.castleEffect?.kind === 'cursed' && night.targetId
      ? turnCursedGuest(run, night.targetId)
      : run
  const eliminatedId =
    night.blocked || (night.targetId && openingNightProtected(run, night.targetId))
      ? null
      : night.targetId
  const cause: 'ultimatum' | 'night' = night.ultimatumRefused ? 'ultimatum' : 'night'
  const seats = run.seats.map((seat) =>
    seat.id === eliminatedId ? { ...seat, exit: { cause, day: run.day } } : seat
  )
  const day = run.day + 1
  const recruitment = turned.private.recruitment
  const dawn = deliverNightDecision(run, {
    ...turned,
    seats,
    day,
    lastDawn: { day, eliminatedId },
    revision: run.revision + 1,
    phase:
      seats.filter(({ exit }) => !exit).length === FINALE_CAST_SIZE ? 'final-challenge' : 'dawn',
    immunityId: undefined,
    votePlans: undefined,
    private: {
      ...turned.private,
      nightShieldIds: [],
      nightShieldAwardIds: undefined,
      lastShieldSave:
        night.blocked && night.targetId && hasNightShield(run, night.targetId)
          ? { day, id: night.targetId }
          : undefined,
      conclaveVote: undefined,
      pendingNight: undefined,
      ...(recruitment?.ultimatumAnswer && {
        recruitment: { ...recruitment, ultimatumAnswer: undefined },
      }),
    },
  })
  const next = eliminatedId ? afterCastleDeparture(run, dawn, eliminatedId) : dawn
  return openLoyalSweep(unsealSecretBetrayer(finishOpeningBoundary(next, 'nightResolved')))
}
