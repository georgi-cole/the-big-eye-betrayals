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

export function fireInstructions(rules: FireRules) {
  if (rules === 'loyal-sweep') {
    return 'The Loyals won the hunt. Pour water to close the season. Everyone who survived the sweep shares the pot.'
  }
  if (rules === 'betrayers-only') {
    return 'Only Betrayers remain. If everyone pours water, you split the pot. Gasoline takes the pot for those who pour it. If everyone pours gasoline, the whole pot burns.'
  }
  return 'Everyone must choose water to end the season. Any gasoline calls another banishment.'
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
