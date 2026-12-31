import type { Run } from './run.ts'

export const BALANCED_START_BETRAYERS = 3
export const BALANCED_CONVERSION_MIN_CAST = 10
export const BALANCED_MAX_BETRAYERS = BALANCED_START_BETRAYERS + 1

/** The private list retains every person who has held Betrayer allegiance, including departures. */
export function canConvertCastleGuest(run: Run): boolean {
  if (run.ruleset !== 'balanced-v2') return true
  return (
    run.private.betrayers.length < BALANCED_MAX_BETRAYERS &&
    run.seats.filter(({ exit }) => !exit).length >= BALANCED_CONVERSION_MIN_CAST &&
    !run.loyalSweep &&
    !run.result &&
    !['final-challenge', 'final-banishment', 'end-vote', 'settled'].includes(run.phase)
  )
}
