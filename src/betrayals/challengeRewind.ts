import {
  completeRetryMetrics,
  selectCompetitionLastPlaceIds,
} from '../components/MinigameHost/competitionRetryEligibility'
import type { ReactMinigameCompletion } from '../minigames/competitionResult'
import { getDurableItem } from '../store/durablePersistence'
import { challengePlayers, type ChallengeGame } from './challengeRotation'
import type { Run } from './run'

export type ChallengeReceipt = {
  score: number
  tieBreak?: number
  completion?: ReactMinigameCompletion
}

export type ChallengeRewind =
  | { status: 'offered'; result: ChallengeReceipt }
  | { status: 'ready'; result: ChallengeReceipt }
  | { status: 'playing'; result: ChallengeReceipt }

export function challengeRewindKey(run: Run, game: ChallengeGame) {
  return `big-eye:betrayals:challenge-rewind:v1:${run.id}:${run.day}:${run.phase}:${run.revision}:${game.key}`
}

export function readChallengeRewind(key: string): ChallengeRewind | undefined {
  try {
    const saved: ChallengeRewind | null = JSON.parse(getDurableItem(key) ?? 'null')
    if (
      (saved?.status === 'offered' || saved?.status === 'ready' || saved?.status === 'playing') &&
      Number.isFinite(saved.result?.score)
    )
      return saved
  } catch {
    // An unreadable record should never block a challenge from opening.
  }
}

export function canReverseChallenge(run: Run, game: ChallengeGame, result: ChallengeReceipt) {
  if ((run.phase !== 'immunity' && run.phase !== 'safety') || !Number.isFinite(result.score))
    return false
  const field = challengePlayers(run, game)
  if (field.length < 2) return false
  let scorecard = result.completion
  const order = scorecard?.authoritativeRankedIds
  const ids = new Set(field.map(({ id }) => id))
  if (
    scorecard &&
    order?.length === field.length &&
    new Set(order).size === field.length &&
    order.every((id) => ids.has(id)) &&
    scorecard.authoritativeLastPlaceIds === undefined &&
    !scorecard.authoritativeLastPlaceId
  ) {
    // Feature-owned full standings are authoritative in Betrayals. Preserve
    // any published ties and accept the final row when no ties were supplied.
    const last = order[order.length - 1]
    scorecard = {
      ...scorecard,
      authoritativeLastPlaceIds: scorecard.authoritativeTiedGroups?.find((group) =>
        group.includes(last)
      ) ?? [last],
    }
  }
  const complete = completeRetryMetrics(scorecard, field, run.humanId, result.score)
  return selectCompetitionLastPlaceIds(complete, field, Boolean(game.lowerScoreWins)).includes(
    run.humanId
  )
}
