import { openingNightProtected, openingTableProtected } from './firstSeasonOpening.ts'
import {
  castleRoleFor,
  CHANGE_OF_HEART_CAST,
  eligibleCastleRole,
  isConcealedSecretBetrayer,
  recordCastleRoleUse,
  replaceCastleRole,
  SECRET_BETRAYER_CAST,
} from './castleRoles.ts'
import { hasPaidNightShield } from './economy.ts'
import { canConvertCastleGuest } from './conversionRules.ts'
import { prepareAiRoleConversations } from './roleAi.ts'
import { recordSocialWallet } from './socialResources.ts'
import { mediumRevivalTargets } from './mediumReturnOpinion.ts'
import { fulfillRoleStrategy } from './roleStrategyEffects.ts'
import { activeBetrayerIds, eligibleBanishmentTargets, isCurrentCommand } from './run.ts'
import type { CommandToken, Run } from './run.ts'
import { openLoyalSweep } from './settlement.ts'
import { FINALE_CAST_SIZE } from './seasonPhases.ts'
import {
  aiChangeOfHeart,
  aiDepartureTarget,
  aiDivaTarget,
  aiMediumTarget,
  aiPoliticianOrder,
} from './castleRoleDecisions.ts'

type DayPower = 'medium' | 'diva' | 'change-of-heart'

export function dayCastleRole(
  run: Run,
  actorId: string
): { roleId: DayPower; targets: string[] } | undefined {
  const { roleId } = castleRoleFor(run, actorId) ?? {}
  if (!roleId || run.presentation?.length || !eligibleCastleRole(run, actorId, roleId)) return
  if (roleId === 'medium' && run.phase === 'dawn') {
    const targets = mediumRevivalTargets(run)
    if (targets.length) return { roleId, targets }
  }
  if (
    roleId === 'change-of-heart' &&
    run.phase === 'dawn' &&
    canConvertCastleGuest(run) &&
    run.seats.filter(({ exit }) => !exit).length <= CHANGE_OF_HEART_CAST
  )
    return { roleId, targets: [] }
  if (roleId === 'diva' && run.phase === 'shield-deals')
    return {
      roleId,
      targets: run.seats.filter(({ id, exit }) => !exit && id !== actorId).map(({ id }) => id),
    }
}

function applyDayRole(run: Run, actorId: string, roleId: DayPower, targetId?: string): Run {
  const card = castleRoleFor(run, actorId)
  const prompt = dayCastleRole(run, actorId)
  if (!card || prompt?.roleId !== roleId) return run
  const { day } = run
  if (roleId === 'change-of-heart') {
    const turned = replaceCastleRole(run, { ...card, status: 'retired', used: { roleId, day } })
    return {
      ...turned,
      private: { ...turned.private, betrayers: [...turned.private.betrayers, actorId] },
    }
  }
  if (!targetId || !prompt.targets.includes(targetId)) return run
  if (roleId === 'medium') {
    const rememberedVote =
      [...(run.investigation?.votes ?? [])]
        .reverse()
        .flatMap(({ ballots }) =>
          ballots.filter(({ voterId }) => voterId === targetId).map(({ targetId: vote }) => vote)
        )[0] ??
      run.lastTable?.revealedBallots?.find(({ voterId }) => voterId === targetId)?.targetId
    const publicLoyal = run.seats.find(({ id }) => id === targetId)?.exit?.revealedRole === 'loyal'
    const used = recordCastleRoleUse(run, card, {
      roleId,
      day,
      targetId,
      rememberedVote,
      ...(publicLoyal && { publicLoyal: true }),
    })
    const revived = {
      ...used,
      seats: used.seats.map((seat) => (seat.id === targetId ? { ...seat, exit: undefined } : seat)),
    }
    return fulfillRoleStrategy(revived, actorId, { kind: 'medium', targetId })
  }
  const shield = run.private.nightShieldIds.includes(targetId) || hasPaidNightShield(run, targetId)
  const votedFor =
    [...(run.investigation?.votes ?? [])]
      .reverse()
      .flatMap(({ ballots }) => ballots.filter(({ voterId }) => voterId === targetId))
      .at(0)?.targetId ??
    run.lastTable?.revealedBallots?.find(({ voterId }) => voterId === targetId)?.targetId
  return recordCastleRoleUse(run, card, {
    roleId,
    day,
    targetId,
    fact: shield
      ? 'shield'
      : run.ruleset === 'balanced-v2'
        ? 'no-shield'
        : votedFor
          ? 'ballot'
          : 'quiet',
    ...((!shield || run.ruleset === 'balanced-v2') && votedFor && { subjectId: votedFor }),
  })
}

export function resolveDayCastleRole(
  run: Run,
  token: CommandToken,
  roleId: DayPower,
  targetId?: string
): Run {
  if (!isCurrentCommand(run, token)) return run
  const next = applyDayRole(run, run.humanId, roleId, targetId)
  return next === run ? run : { ...next, revision: run.revision + 1 }
}

export function prepareDayCastleRoles(run: Run): Run {
  let next = run
  if (run.ruleset === 'balanced-v2' && run.phase === 'dawn' && run.day % 2 === 0) {
    const introvert = run.private.castleRoles?.find(({ roleId }) => roleId === 'introvert')
    if (
      introvert &&
      eligibleCastleRole(run, introvert.guestId, 'introvert') &&
      introvert.passedDay !== run.day
    ) {
      next = replaceCastleRole(next, { ...introvert, passedDay: run.day })
      next = { ...next, socialWallets: recordSocialWallet(next, introvert.guestId, { info: 75 }) }
    }
  }
  for (const { guestId } of run.private.castleRoles ?? []) {
    if (guestId === run.humanId) continue
    const prompt = dayCastleRole(next, guestId)
    if (!prompt) continue
    if (prompt.roleId === 'change-of-heart') {
      if (aiChangeOfHeart(next, guestId)) next = applyDayRole(next, guestId, prompt.roleId)
      continue
    }
    const target =
      prompt.roleId === 'diva'
        ? aiDivaTarget(next, guestId, prompt.targets)
        : aiMediumTarget(next, guestId, prompt.targets)
    if (target) next = applyDayRole(next, guestId, prompt.roleId, target)
  }
  return prepareAiRoleConversations(next)
}

export function unsealSecretBetrayer(run: Run): Run {
  const secretId = run.private.hiddenBetrayerIds?.find((id) => isConcealedSecretBetrayer(run, id))
  const card = secretId && castleRoleFor(run, secretId)
  if (
    !card ||
    (run.seats.filter(({ exit }) => !exit).length > SECRET_BETRAYER_CAST &&
      activeBetrayerIds(run).length > 2) ||
    !run.seats.some(({ id, exit }) => id === secretId && !exit)
  )
    return run
  const used = recordCastleRoleUse(run, card, { roleId: 'secret-betrayer', day: run.day })
  return {
    ...used,
    private: {
      ...used.private,
      hiddenBetrayerIds: used.private.hiddenBetrayerIds?.filter((id) => id !== secretId),
    },
  }
}

export function afterCastleDeparture(before: Run, after: Run, guestId: string): Run {
  const exit = after.seats.find(({ id }) => id === guestId)?.exit
  if (exit && before.private.betrayers.includes(guestId)) {
    const visibility = exit.revealedRole === 'betrayer' ? 'public' : 'hidden'
    for (const card of before.private.castleRoles ?? []) {
      const used = card.used
      if (
        used?.roleId !== 'medium' ||
        !used.publicLoyal ||
        used.laterBetrayerExit === 'public' ||
        used.laterBetrayerExit === visibility
      )
        continue
      after = replaceCastleRole(after, {
        ...card,
        used: { ...used, laterBetrayerExit: visibility },
      })
    }
  }
  const card = castleRoleFor(before, guestId)
  if (
    !card ||
    (card.roleId !== 'last-will' && card.roleId !== 'kamikaze') ||
    !eligibleCastleRole(before, guestId, card.roleId)
  )
    return after
  const protectedIds = after.seats
    .filter(
      ({ id, exit }) =>
        !exit &&
        (id === before.immunityId ||
          before.private.nightShieldIds.includes(id) ||
          hasPaidNightShield(before, id) ||
          before.private.castleRoles?.some(
            ({ used }) =>
              used?.roleId === 'doctor' && used.day === before.day && used.targetId === id
          ))
    )
    .map(({ id }) => id)
  const queued: Run = {
    ...after,
    private: { ...after.private, departurePower: { roleId: card.roleId, guestId, protectedIds } },
  }
  if (guestId === before.humanId) return queued
  const openingProtected = (id: string) =>
    card.roleId === 'kamikaze' &&
    (before.phase === 'night-resolved'
      ? openingNightProtected(before, id)
      : openingTableProtected(before, id))
  const targets = after.seats
    .filter(({ id, exit }) => !exit && !openingProtected(id))
    .map(({ id }) => id)
  const refused = before.private.pendingNight
  const knownRecruiter =
    refused?.ultimatumRefused && refused.targetId === guestId
      ? activeBetrayerIds(before)[0]
      : undefined
  const target =
    knownRecruiter && !openingProtected(knownRecruiter)
      ? knownRecruiter
      : aiDepartureTarget(after, guestId, targets, card.roleId)
  return applyDeparturePower(queued, target)
}

function applyDeparturePower(run: Run, targetId?: string): Run {
  const pending = run.private.departurePower
  if (!pending) return run
  const card = castleRoleFor(run, pending.guestId)
  if (!card || (targetId && !run.seats.some(({ id, exit }) => id === targetId && !exit))) return run
  const next: Run = { ...run, private: { ...run.private, departurePower: undefined } }
  if (!targetId) return next
  if (pending.roleId === 'last-will') {
    const targetRole = castleRoleFor(run, targetId)
    return recordCastleRoleUse(next, card, {
      roleId: 'last-will',
      day: run.day,
      targetId,
      allegiance: run.private.betrayers.includes(targetId) ? 'betrayer' : 'loyal',
      ...(targetRole && targetRole.status !== 'retired' && { revealedRole: targetRole.roleId }),
    })
  }
  if (run.ruleset === 'balanced-v2') {
    // Suspicion, not an extra execution. The target still gets a fair vote.
    return recordCastleRoleUse(next, card, {
      roleId: 'kamikaze',
      day: run.day,
      targetId,
      blocked: false,
      mark: true,
    })
  }
  const blocked =
    pending.protectedIds.includes(targetId) ||
    run.seats.filter(({ exit }) => !exit).length <= FINALE_CAST_SIZE
  const used = recordCastleRoleUse(next, card, {
    roleId: 'kamikaze',
    day: run.day,
    targetId,
    blocked,
  })
  if (blocked) return used
  const day = run.phase === 'dawn' ? run.day - 1 : run.day
  const seats = used.seats.map((seat) =>
    seat.id === targetId ? { ...seat, exit: { day, cause: 'night' as const } } : seat
  )
  return afterCastleDeparture(run, { ...used, seats }, targetId)
}

export function resolveDeparturePower(run: Run, token: CommandToken, targetId?: string): Run {
  if (
    !isCurrentCommand(run, token) ||
    run.presentation?.length ||
    run.private.departurePower?.guestId !== run.humanId
  )
    return run
  const next = applyDeparturePower(run, targetId)
  return next === run
    ? run
    : { ...openLoyalSweep(unsealSecretBetrayer(next)), revision: run.revision + 1 }
}

export function politicianOrder(run: Run, voterId: string) {
  if (run.phase !== 'round-table' || run.runoffIds || run.tableCount) return
  const order = run.private.castleRoles?.find(({ roleId }) => roleId === 'politician')?.used
  if (
    order?.roleId === 'politician' &&
    order.day === run.day &&
    order.voterId === voterId &&
    eligibleBanishmentTargets(run, voterId).includes(order.targetId)
  )
    return order
}

export function resolvePolitician(
  run: Run,
  token: CommandToken,
  voterId: string,
  targetId: string
): Run {
  if (!isCurrentCommand(run, token) || !roleTableOpen(run)) return run
  const card = castleRoleFor(run, run.humanId)
  if (
    !card ||
    !eligibleCastleRole(run, run.humanId, 'politician') ||
    voterId === run.humanId ||
    !run.seats.some(({ id, exit }) => id === voterId && !exit) ||
    !eligibleBanishmentTargets(run, voterId).includes(targetId)
  )
    return run
  return recordCastleRoleUse({ ...run, revision: run.revision + 1 }, card, {
    roleId: 'politician',
    day: run.day,
    voterId,
    targetId,
  })
}

export function preparePolitician(run: Run): Run {
  if (!roleTableOpen(run)) return run
  const card = run.private.castleRoles?.find(({ roleId }) => roleId === 'politician')
  if (!card || card.guestId === run.humanId || !eligibleCastleRole(run, card.guestId, 'politician'))
    return run
  const order = aiPoliticianOrder(run, card.guestId)
  return order
    ? recordCastleRoleUse(run, card, { roleId: 'politician', day: run.day, ...order })
    : run
}

export function roleTableOpen(run: Run): boolean {
  return (
    run.phase === 'round-table' && !run.tableCount && !run.runoffIds && (run.tableRound ?? 1) === 1
  )
}
