import { mulberry32 } from '../../store/rng'

export const PRESSURE_PLANK_SAFE_ZONE_INITIAL_HALF_WIDTH = 22
export const PRESSURE_PLANK_SAFE_ZONE_MIN_HALF_WIDTH = 2
export const PRESSURE_PLANK_SAFE_ZONE_SHRINK_DURATION_SECONDS = 75
export const PRESSURE_PLANK_STABILITY_MAX = 100
export const PRESSURE_PLANK_ROUND_SECONDS = 150
/**
 * The physics value tracks the needle centre, but the player sees a 6 px-wide
 * marker rendered on a throttled React update cadence. Near the 4-unit minimum
 * safe zone, that visual footprint plus render lag can make a marker still look
 * inside/overlapping the green band after its hidden centre has moved slightly
 * past the mathematical edge. Keep a small gameplay buffer so visible-safe
 * positions never drain stability because of that presentation mismatch.
 */
export const PRESSURE_PLANK_SAFE_ZONE_DAMAGE_GRACE = 3

export interface PressurePlankRankedResult {
  playerId: string
  survivalSeconds: number
  remainingStability: number
  safeZoneSeconds: number
  rank: number
}

export function normalizePressurePlankSurvivalSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0
  return Math.round(Math.max(0, Math.min(PRESSURE_PLANK_ROUND_SECONDS, seconds)) * 1000) / 1000
}

export function hasPressurePlankRoundExpired(elapsedSeconds: number): boolean {
  return elapsedSeconds >= PRESSURE_PLANK_ROUND_SECONDS
}

function pressurePlankPlayerSeed(seed: number, playerId: string): number {
  let hash = (0x811c9dc5 ^ (seed >>> 0)) >>> 0
  for (let index = 0; index < playerId.length; index += 1) {
    hash ^= playerId.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash
}

function normalizeStability(stability: number): number {
  return Math.round(Math.max(0, Math.min(PRESSURE_PLANK_STABILITY_MAX, stability)) * 10) / 10
}

function simulateRemainingStability(seconds: number, seed: number, playerId: string): number {
  if (seconds === 0) return 0
  const roll = mulberry32(pressurePlankPlayerSeed(seed ^ 0x7f4a7c15, playerId))()
  if (seconds === PRESSURE_PLANK_ROUND_SECONDS) return normalizeStability(8 + 88 * roll)
  // Most simulated falls exhaust the stability bar. Some lose their balance at the edge.
  return roll < 0.75 ? 0 : normalizeStability((roll - 0.75) * 120)
}

function simulateSafeZoneSeconds(
  seconds: number,
  stability: number,
  seed: number,
  playerId: string
): number {
  const roll = mulberry32(pressurePlankPlayerSeed(seed ^ 0x517cc1b7, playerId))()
  const safeShare =
    seconds === PRESSURE_PLANK_ROUND_SECONDS
      ? 0.83 + (stability / PRESSURE_PLANK_STABILITY_MAX) * 0.1 + roll * 0.06
      : 0.35 + (seconds / PRESSURE_PLANK_ROUND_SECONDS) * 0.41 + roll * 0.14
  return seconds * safeShare
}

export function rankPressurePlankResults(
  participantIds: readonly string[],
  survivalSecondsByPlayerId: Readonly<Record<string, number>>,
  seed: number,
  options: {
    measuredStability?: Readonly<Record<string, number>>
    measuredSafeZoneSeconds?: Readonly<Record<string, number>>
    reportedOrder?: readonly string[]
  } = {}
): PressurePlankRankedResult[] {
  const reportedPlaces = new Map(options.reportedOrder?.map((id, index) => [id, index]))
  const hasCompleteOrder =
    options.reportedOrder?.length === participantIds.length &&
    reportedPlaces.size === participantIds.length &&
    participantIds.every((id) => reportedPlaces.has(id))
  return participantIds
    .map((playerId) => {
      const survivalSeconds = normalizePressurePlankSurvivalSeconds(
        survivalSecondsByPlayerId[playerId] ?? 0
      )
      const measured = options.measuredStability?.[playerId]
      const remainingStability =
        measured !== undefined && Number.isFinite(measured)
          ? normalizeStability(measured)
          : simulateRemainingStability(survivalSeconds, seed, playerId)
      const measuredSafeZoneSeconds = options.measuredSafeZoneSeconds?.[playerId]
      const safeZoneSeconds =
        measuredSafeZoneSeconds !== undefined && Number.isFinite(measuredSafeZoneSeconds)
          ? measuredSafeZoneSeconds
          : simulateSafeZoneSeconds(survivalSeconds, remainingStability, seed, playerId)
      return {
        playerId,
        survivalSeconds,
        remainingStability,
        safeZoneSeconds: normalizePressurePlankSurvivalSeconds(
          Math.min(survivalSeconds, safeZoneSeconds)
        ),
        draw: mulberry32(pressurePlankPlayerSeed(seed, playerId))(),
      }
    })
    .sort((a, b) => {
      const timeDifference = b.survivalSeconds - a.survivalSeconds
      if (timeDifference !== 0) return timeDifference
      // The completed minigame already measured the human's stability. Preserve
      // its order on recovery, while keeping different survival times authoritative.
      if (hasCompleteOrder) return reportedPlaces.get(a.playerId)! - reportedPlaces.get(b.playerId)!
      return (
        b.remainingStability - a.remainingStability ||
        b.safeZoneSeconds - a.safeZoneSeconds ||
        a.draw - b.draw ||
        a.playerId.localeCompare(b.playerId)
      )
    })
    .map(({ playerId, survivalSeconds, remainingStability, safeZoneSeconds }, index) => ({
      playerId,
      survivalSeconds,
      remainingStability,
      safeZoneSeconds,
      rank: index + 1,
    }))
}

export function getPressurePlankSafeZoneHalfWidth(elapsedSeconds: number): number {
  const progress = Math.min(
    1,
    Math.max(0, elapsedSeconds) / PRESSURE_PLANK_SAFE_ZONE_SHRINK_DURATION_SECONDS
  )
  return (
    PRESSURE_PLANK_SAFE_ZONE_INITIAL_HALF_WIDTH -
    (PRESSURE_PLANK_SAFE_ZONE_INITIAL_HALF_WIDTH - PRESSURE_PLANK_SAFE_ZONE_MIN_HALF_WIDTH) *
      progress
  )
}

export function getPressurePlankStabilityDamagePerSecond(
  balance: number,
  safeZoneHalfWidth: number,
  fallThreshold: number
): number {
  const protectedHalfWidth = safeZoneHalfWidth + PRESSURE_PLANK_SAFE_ZONE_DAMAGE_GRACE
  const outside = Math.abs(balance) - protectedHalfWidth
  if (outside <= 0) return 0
  const availableDangerRange = Math.max(1, fallThreshold - protectedHalfWidth)
  const dangerRatio = Math.min(1, outside / availableDangerRange)
  return 10 + dangerRatio * 38
}

export function getPressurePlankGaugeSafeZoneBounds(
  safeZoneHalfWidth: number,
  maxBalance: number
): { leftPercent: number; widthPercent: number } {
  const safeMaxBalance = Math.max(1, Math.abs(maxBalance))
  const clampedHalfWidth = Math.min(safeMaxBalance, Math.max(0, safeZoneHalfWidth))
  const halfWidthPercent = (clampedHalfWidth / (2 * safeMaxBalance)) * 100
  return {
    leftPercent: 50 - halfWidthPercent,
    widthPercent: halfWidthPercent * 2,
  }
}
