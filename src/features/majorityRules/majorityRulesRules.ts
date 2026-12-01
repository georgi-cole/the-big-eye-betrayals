export const majorityRulesMinorityInstructions = [
  'The minority is the answer with the fewest votes. Answers with zero votes do not count.',
  'The elimination limit is 3 players with 9 or more still in, 2 with 6–8 still in, and 1 with 5 or fewer still in.',
  'Everyone stays if the smallest groups tie, if everyone picks the same answer, or if the smallest group exceeds the limit.',
]

export const BETRAYALS_MAJORITY_MINORITY_GAP_PERCENT = 20
export const BETRAYALS_MAJORITY_ROUND_LIMIT = 8

export function majorityRulesMinorityLimit(activeCount: number): number {
  return activeCount >= 9 ? 3 : activeCount >= 6 ? 2 : 1
}
