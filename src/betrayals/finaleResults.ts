import { FINAL_SURVIVOR_COUNT } from './seasonPhases'
import { translateBetrayals, type BetrayalsLanguage } from './localization/useBetrayalsLanguage'
import type { Run } from './run'

type Result = NonNullable<Run['result']>

export const finaleEnding = {
  'last-betrayer': 'The last Betrayer was eliminated.',
  'betrayers-only': 'Only Betrayers were left at the fire.',
  unanimous: 'Every remaining guest voted to end the season.',
  'final-two': `The season ended automatically when ${FINAL_SURVIVOR_COUNT} guests remained.`,
} as const

export function finalePayout(points: number, language: BetrayalsLanguage): string {
  return translateBetrayals(language, points === 1 ? '{count} point' : '{count} points', {
    count: points.toLocaleString(language === 'bg' ? 'bg-BG' : 'en-US'),
  })
}

export function finaleExplanation(
  role: Result['winningRole'],
  sweep: boolean,
  reason?: Result['reason']
) {
  if (role === 'none') return 'Everyone poured gasoline. No one receives a payout.'
  if (sweep) return 'Every Loyal who survived the sweep shares the pot.'
  if (reason === 'betrayers-only') return 'The payout follows the final pours.'
  return role === 'loyal'
    ? 'Only Loyals remained, so they split the pot.'
    : 'A Betrayer was still in the game. The surviving Betrayers take the pot.'
}
