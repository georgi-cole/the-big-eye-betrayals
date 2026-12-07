export function holdTheWallPrizeMilestones(durationsMs: readonly number[]): number[] {
  const field = durationsMs.length
  if (field < 2) return [0, 0, 0]
  const held = (ms: number) => durationsMs.filter((duration) => duration >= ms).length
  return [
    Number(held(10_000) >= Math.ceil(0.6 * field)),
    Number(held(20_000) >= Math.ceil(0.3 * field)),
    Number(held(35_000) >= 2),
  ]
}

/** The deal and regrip pause the contest. Spectator playback advances its clock faster. */
export interface HoldClock {
  updatedAt: number
  elapsed: number
  speed: number
}

export function activeHoldTime(clock: HoldClock, now: number): number {
  return clock.elapsed + Math.max(0, now - clock.updatedAt) * clock.speed
}
