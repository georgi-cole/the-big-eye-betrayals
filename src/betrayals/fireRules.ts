import type { EndVote, Run } from './run.ts'
import { FINALE_CAST_SIZE } from './seasonPhases.ts'

export type FireRules = 'standard' | 'betrayers-only' | 'loyal-sweep'

export function fireVoterIds(run: Run) {
  return run.loyalSweep?.finalists ?? run.seats.filter(({ exit }) => !exit).map(({ id }) => id)
}

export function fireRulesFor(run: Run): FireRules {
  if (run.loyalSweep) return 'loyal-sweep'
  const ids = fireVoterIds(run)
  return ids.length >= 2 &&
    ids.length <= FINALE_CAST_SIZE &&
    ids.every((id) => run.private.betrayers.includes(id))
    ? 'betrayers-only'
    : 'standard'
}

export function fireVerdict(rules: FireRules, votes: readonly EndVote[]) {
  const gasoline = votes.filter(({ choice }) => choice === 'banish').length
  if (rules === 'betrayers-only') {
    if (!gasoline) return 'share'
    return gasoline === votes.length ? 'burn' : 'take'
  }
  return gasoline ? 'continue' : 'end'
}

export function fireInstructions(rules: FireRules, balanced = false) {
  if (rules === 'loyal-sweep') {
    return balanced
      ? 'The Loyals won the hunt. Everyone who survived shares the pot. Reveal the winners.'
      : 'The Loyals won the hunt. Pour water to close the season. Everyone who survived the sweep shares the pot.'
  }
  if (rules === 'betrayers-only') {
    return 'Only Betrayers remain. If everyone pours water, you split the pot. Gasoline takes the pot for those who pour it. If everyone pours gasoline, the whole pot burns.'
  }
  return 'Everyone must choose water to end the season. Any gasoline calls another banishment.'
}

/** In a mixed Final Five it is too early to stop. The first elimination must be blind. */
export function requiresOpeningBlindBallot(run: Run): boolean {
  return (
    run.ruleset === 'balanced-v2' &&
    fireRulesFor(run) === 'standard' &&
    fireVoterIds(run).length === FINALE_CAST_SIZE &&
    !run.finalBanishments?.length
  )
}

export function fireButtonCopy(rules: FireRules) {
  if (rules === 'betrayers-only') {
    return {
      water: 'Water to share the pot',
      waterHint: 'Share the pot',
      gasoline: 'Gasoline to take the pot',
      gasolineHint: 'Take the pot',
    }
  }
  return {
    water: 'Water to end the season',
    waterHint: 'Vote to end',
    gasoline: 'Gasoline to banish again',
    gasolineHint: 'Banish again',
  }
}

export function fireVerdictCopy(rules: FireRules, votes: readonly EndVote[]) {
  switch (fireVerdict(rules, votes)) {
    case 'share':
      return {
        title: 'The pot is shared',
        detail: 'Everyone poured water. The Betrayers split the pot.',
        action: 'Reveal the winners',
      }
    case 'take':
      return {
        title: 'Gasoline takes the pot',
        detail: 'The Betrayers who poured gasoline take the pot.',
        action: 'Reveal the winners',
      }
    case 'burn':
      return {
        title: 'The pot burns',
        detail: 'Everyone poured gasoline. No one takes the pot.',
        action: 'End the season',
      }
    case 'continue':
      return {
        title: 'The fire still burns',
        detail: 'The guests return to the Round Table.',
        action: 'Return to the Round Table',
      }
    case 'end':
      return {
        title: 'The fire is out',
        detail: 'Everyone chose water. The season is over.',
        action: 'Reveal the winners',
      }
  }
}

/** History is public, bounded by the three possible blind exiles, and survives save/restore. */
export function validFinaleHistory(run: Run): boolean {
  const { fireRounds, finalBanishments } = run
  if (run.phase === 'end-vote' && requiresOpeningBlindBallot(run)) return false
  if (fireRounds === undefined && finalBanishments === undefined) return true
  if (run.ruleset !== 'balanced-v2') return false
  if (finalBanishments !== undefined) {
    if (
      !Array.isArray(finalBanishments) ||
      finalBanishments.length > 3 ||
      new Set(finalBanishments).size !== finalBanishments.length ||
      finalBanishments.some(
        (id) =>
          typeof id !== 'string' ||
          !run.seats.some(
            (seat) =>
              seat.id === id &&
              seat.exit?.cause === 'banished' &&
              seat.exit.revealedRole === undefined
          )
      )
    )
      return false
  }
  if (fireRounds === undefined) return true
  if (!Array.isArray(fireRounds) || fireRounds.length > 3) return false
  return fireRounds.every((round, index) => {
    if (
      !round ||
      !Array.isArray(round.remainingIds) ||
      round.remainingIds.length < 2 ||
      round.remainingIds.length > FINALE_CAST_SIZE ||
      new Set(round.remainingIds).size !== round.remainingIds.length ||
      round.remainingIds.some(
        (id: unknown) => typeof id !== 'string' || !run.seats.some((seat) => seat.id === id)
      ) ||
      !Array.isArray(round.votes) ||
      round.votes.length !== round.remainingIds.length
    )
      return false
    const participants = new Set(round.remainingIds)
    if (
      !round.votes.every(
        (vote: EndVote) =>
          vote &&
          (vote.choice === 'end' || vote.choice === 'banish') &&
          participants.delete(vote.voterId)
      )
    )
      return false
    const prior = fireRounds[index - 1]
    return (
      !prior ||
      (prior.remainingIds.length === round.remainingIds.length + 1 &&
        round.remainingIds.every((id: string) => prior.remainingIds.includes(id)))
    )
  })
}
