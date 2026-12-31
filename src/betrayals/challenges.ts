import { syncOpeningProgress } from './firstSeasonOpening.ts'
import { mulberry32 } from '../store/rng.ts'
import { isCurrentCommand, viewFor } from './run.ts'
import type { CommandToken, Run } from './run.ts'
import { openShieldDeals } from './dayAftermath.ts'
import { prepareVotePlans } from './votePlans.ts'
import { walletsAfterChallenge, recordSocialWallet } from './socialResources.ts'
import { openCastleMoment } from './castleLife.ts'
import { recordBetrayalsChallengeRewards } from './economy.ts'
import { FINALE_CAST_SIZE, NIGHT_SHIELD_COUNT } from './seasonPhases.ts'
import { requiresOpeningBlindBallot } from './fireRules.ts'
import { castleRoleFor, eligibleCastleRole, recordCastleRoleUse } from './castleRoles.ts'
import { calculateChallengePrize } from './challengePrizes.ts'
import type { ReactMinigameCompletion } from '../minigames/competitionResult.ts'
import { aiFatiguedTrial } from './castleRoleDecisions.ts'
import { recordEngagement } from './engagement.ts'

export type RankedScore = {
  contestantId: string
  score: number
  rankScore?: number
  tieBreak?: number
  placement?: number
  potContribution: number
  forfeited?: boolean
}

export function chooseFatiguedSafety(run: Run): Run {
  const card = castleRoleFor(run, run.humanId)
  return run.phase === 'immunity' && card && eligibleCastleRole(run, run.humanId, 'fatigued')
    ? recordCastleRoleUse(run, card, { roleId: 'fatigued', day: run.day, challenge: 'safety' })
    : run
}

function fatiguedChallenge(run: Run, id: string) {
  const card = castleRoleFor(run, id)
  if (card?.roleId !== 'fatigued' || card.status === 'retired') return
  if (card.used?.roleId === 'fatigued' && card.used.day === run.day) return card.used.challenge
  if (!eligibleCastleRole(run, id, 'fatigued')) return
  if (id !== run.humanId) return aiFatiguedTrial(run, id)
  return 'immunity'
}

export function challengeContestantIds(run: Run): string[] {
  if (run.phase !== 'immunity' && run.phase !== 'safety' && run.phase !== 'final-challenge')
    return []
  return run.seats
    .filter(({ id, exit }) => {
      const available = fatiguedChallenge(run, id)
      return (
        !exit &&
        (run.phase !== 'safety' || run.immunityId !== id) &&
        (!available || run.phase === 'final-challenge' || available === run.phase)
      )
    })
    .map(({ id }) => id)
}

function rank(run: Run, scores: readonly RankedScore[]): RankedScore[] {
  const salt = run.phase === 'safety' ? 33 : run.phase === 'immunity' ? 72 : 99
  const random = mulberry32(run.publicSeed ^ Math.imul(run.day, 2654435761) ^ salt)
  // A game can report its winner and last place without ordering the middle of the field.
  const unreportedPlacement = scores.length - 0.5
  const withTieDraw = [...scores]
    .sort((a, b) => a.contestantId.localeCompare(b.contestantId))
    .map((result) => ({ result, draw: random() }))
  return withTieDraw
    .sort((left, right) => {
      const a = left.result
      const b = right.result
      return (
        Number(Boolean(a.forfeited)) - Number(Boolean(b.forfeited)) ||
        (a.placement ?? unreportedPlacement) - (b.placement ?? unreportedPlacement) ||
        (b.rankScore ?? b.score) - (a.rankScore ?? a.score) ||
        (a.tieBreak ?? Infinity) - (b.tieBreak ?? Infinity) ||
        left.draw - right.draw
      )
    })
    .map(({ result }) => result)
}

export function resolveChallenge(
  run: Run,
  token: CommandToken,
  scores: readonly RankedScore[],
  gameKey?: string,
  publicResults = false,
  sharedBank?: number,
  voluntaryForfeit = false,
  evidence?: ReactMinigameCompletion['prizeEvidence']
): Run {
  if (!isCurrentCommand(run, token) || run.pendingChallengePrize) return run
  if (
    sharedBank !== undefined &&
    (run.phase !== 'final-challenge' || !Number.isSafeInteger(sharedBank) || sharedBank < 0)
  )
    return run
  const expected = new Set(challengeContestantIds(run))
  if (expected.size === 0 || scores.length !== expected.size) return run
  for (const score of scores) {
    if (
      !expected.delete(score.contestantId) ||
      !Number.isFinite(score.score) ||
      (score.rankScore !== undefined && !Number.isFinite(score.rankScore)) ||
      (score.tieBreak !== undefined && !Number.isFinite(score.tieBreak)) ||
      (score.placement !== undefined &&
        (!Number.isInteger(score.placement) ||
          score.placement < 1 ||
          score.placement > scores.length)) ||
      !Number.isFinite(score.potContribution) ||
      score.potContribution < 0 ||
      score.potContribution > 1
    )
      return run
  }

  const standings = rank(run, scores)
  let pot = run.pot
  let pendingChallengePrize: Run['pendingChallengePrize']
  if (run.prizeRulesVersion === 2 && gameKey) {
    if (run.phase !== 'immunity' && run.phase !== 'safety' && run.phase !== 'final-challenge')
      return run
    const receipt = calculateChallengePrize(run, gameKey, standings, evidence, sharedBank)
    if (!receipt || !Number.isSafeInteger(pot + receipt.amount)) return run
    pendingChallengePrize = {
      ...receipt,
      phase: run.phase,
      id: challengePrizeId(run.id, run.day, run.phase),
    }
  } else {
    // Older saves and callers which supply a score field without a minigame use the original contract.
    const cap = run.phase === 'final-challenge' ? 2000 : 1000
    const contribution = standings.reduce(
      (total, result) => total + (result.forfeited ? 0 : result.potContribution),
      0
    )
    pot += sharedBank ?? Math.round((cap * contribution) / standings.length)
    if (!Number.isSafeInteger(pot)) return run
  }
  const revision = run.revision + 1
  let afterChallenge: Run = {
    ...run,
    pot,
    ...(pendingChallengePrize && { pendingChallengePrize }),
    revision,
    ...(gameKey
      ? {
          challengeHistory: [
            ...(run.challengeHistory ?? []).filter((key) => key !== gameKey),
            gameKey,
          ],
        }
      : {}),
    socialWallets: walletsAfterChallenge(run, standings),
  }
  if (
    voluntaryForfeit &&
    (run.phase === 'immunity' || (run.phase === 'safety' && publicResults)) &&
    standings.some(({ contestantId, forfeited }) => contestantId === run.humanId && forfeited)
  ) {
    afterChallenge = recordEngagement(afterChallenge, [
      { source: `challenge:${run.day}:${run.phase}`, day: run.day, kind: 'forfeited' },
    ])
  }
  const tired = run.private.castleRoles?.find(({ roleId }) => roleId === 'fatigued')
  if (
    run.phase !== 'final-challenge' &&
    tired &&
    eligibleCastleRole(run, tired.guestId, 'fatigued') &&
    standings.some(({ contestantId }) => contestantId === tired.guestId)
  ) {
    const challenge = run.phase === 'immunity' ? 'immunity' : 'safety'
    afterChallenge = recordCastleRoleUse(afterChallenge, tired, {
      roleId: 'fatigued',
      day: run.day,
      challenge,
    })
  }
  if (
    run.ruleset === 'balanced-v2' &&
    run.phase !== 'final-challenge' &&
    tired &&
    standings.some(({ contestantId, forfeited }) => contestantId === tired.guestId && !forfeited) &&
    castleRoleFor(afterChallenge, tired.guestId)?.used?.day === run.day
  ) {
    // The role exchanges the second challenge opportunity for social resources, not free immunity.
    afterChallenge = {
      ...afterChallenge,
      socialWallets: recordSocialWallet(afterChallenge, tired.guestId, { energy: 2, info: 25 }),
    }
  }
  if (run.phase === 'immunity') {
    const next: Run = {
      ...afterChallenge,
      phase: 'after-immunity',
      immunityId: standings[0].contestantId,
    }
    return recordBetrayalsChallengeRewards(
      run,
      openCastleMoment(prepareVotePlans(syncOpeningProgress(run, next)), 'lunch'),
      standings
    )
  }
  if (run.phase === 'safety') {
    const nightShieldIds = standings
      .slice(0, NIGHT_SHIELD_COUNT)
      .map(({ contestantId }) => contestantId)
    const awarded: Run = {
      ...afterChallenge,
      phase: 'shield-deals',
      private: {
        ...afterChallenge.private,
        nightShieldIds,
        nightShieldAwardIds: undefined,
        safetyStandings: {
          day: run.day,
          publicResults,
          rows: standings.map(({ contestantId, score, forfeited }) => ({
            contestantId,
            score,
            forfeited,
          })),
        },
      },
    }
    const next = openCastleMoment(openShieldDeals(awarded), 'supper')
    return recordBetrayalsChallengeRewards(run, next, standings)
  }
  const loyalSweep = run.loyalSweep && {
    finalists: standings.slice(0, FINALE_CAST_SIZE).map(({ contestantId }) => contestantId),
  }
  return recordBetrayalsChallengeRewards(
    run,
    {
      ...afterChallenge,
      phase: requiresOpeningBlindBallot(run) ? 'final-banishment' : 'end-vote',
      loyalSweep,
      // Played Chain rounds show their own team scoreboard. A forfeited round finishes offscreen.
      ...(voluntaryForfeit &&
        pendingChallengePrize?.gameKey === 'chainOfGreed' &&
        !loyalSweep && { presentation: ['shared-chain-results'] }),
    },
    standings
  )
}

export function challengePrizeId(runId: string, day: number, phase: string) {
  return `betrayals:${runId}:pot:${day}:${phase}`
}

/** Play accepts exactly the receipt which was persisted with this challenge result. */
export function bankChallengePrize(run: Run, token: CommandToken): Run {
  const receipt = run.pendingChallengePrize
  if (!receipt || !isCurrentCommand(run, token)) return run
  const pot = run.pot + receipt.amount
  if (!Number.isSafeInteger(pot)) return run
  return syncOpeningProgress(run, {
    ...run,
    revision: run.revision + 1,
    pot,
    pendingChallengePrize: undefined,
  })
}

export function safetyResultsFor(
  run: Run,
  actorId: string | null,
  displayName: (id: string, fallback: string) => string = (_, name) => name
) {
  const standings = run.private.safetyStandings
  if (!standings || standings.day !== run.day) return []
  const view = viewFor(run, actorId)
  const activeViewer = view.seats.some(({ id, exit }) => id === actorId && !exit)
  const rewardedReveal = activeViewer && actorId === run.humanId && standings.rewardedReveal
  const names = new Map(view.seats.map(({ id, name }) => [id, displayName(id, name)]))
  return standings.rows.map(({ contestantId, score, forfeited }, index) => {
    const own = activeViewer && contestantId === actorId
    const shield = index < NIGHT_SHIELD_COUNT
    const revealName =
      standings.publicResults ||
      own ||
      (shield && (rewardedReveal || view.teammateIds.includes(contestantId)))
    return {
      name: revealName ? (names.get(contestantId) ?? null) : null,
      own,
      score,
      place: index + 1,
      forfeited: Boolean(forfeited),
      shield: revealName ? shield : undefined,
    }
  })
}

export function canRevealSafetyWinners(run: Run, actorId: string | null): boolean {
  const standings = run.private.safetyStandings
  return (
    run.phase === 'shield-deals' &&
    run.presentation?.[0] === 'safety-results' &&
    actorId === run.humanId &&
    run.seats.some(({ id, exit }) => id === actorId && !exit) &&
    standings?.day === run.day &&
    !standings.publicResults &&
    !standings.rewardedReveal &&
    safetyResultsFor(run, actorId)
      .slice(0, NIGHT_SHIELD_COUNT)
      .some(({ name }) => name === null)
  )
}

export function revealSafetyWinners(run: Run, token: CommandToken): Run {
  const standings = run.private.safetyStandings
  if (!standings || !isCurrentCommand(run, token) || !canRevealSafetyWinners(run, run.humanId))
    return run
  return {
    ...run,
    revision: run.revision + 1,
    private: {
      ...run.private,
      safetyStandings: { ...standings, rewardedReveal: true },
    },
  }
}
