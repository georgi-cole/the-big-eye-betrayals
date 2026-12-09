import { describe, expect, it } from 'vitest'
import { simulateBoardOutcome } from './challengeBoardScores'
import type { PrizeSimulationPlayer } from './challengeScoreSimulations'

const players: PrizeSimulationPlayer[] = Array.from({ length: 5 }, (_, index) => ({
  id: 'p' + index,
  name: 'Guest ' + index,
  isHuman: !index,
  precomputedScore: 40 + index,
  competitionProfile: {
    physical: 0.5,
    mental: 0.5,
    precision: 0.5,
    nerve: 0.5,
    consistency: 0.5,
    clutch: 0.5,
    chokeRisk: 0.5,
    luck: 0.5,
  },
}))

describe('native board-game prize simulations', () => {
  it.each(['gridOfLuck', 'mysticChamber', 'riskWheel'])(
    'finishes the whole %s field with its native scores and placements',
    (key) => {
      const first = simulateBoardOutcome(key, players, 193)!
      expect(first).toEqual(simulateBoardOutcome(key, players, 193))
      expect(new Set(first.rankedIds)).toEqual(new Set(players.map((p) => p.id)))
      expect(Object.keys(first.rawResults).sort()).toEqual(players.map((p) => p.id))
      expect(Object.values(first.rawResults).every(Number.isFinite)).toBe(true)
      expect(first).not.toEqual(simulateBoardOutcome(key, players, 987))
      expect(first.rawResults).not.toEqual(
        Object.fromEntries(players.map((p) => [p.id, p.precomputedScore]))
      )
      expect(simulateBoardOutcome(key, [], 0)).toEqual({ rawResults: {}, rankedIds: [] })
    }
  )

  it('retains the board currency and leaves earlier wheel eliminations without a final-round bank', () => {
    const grid = simulateBoardOutcome('gridOfLuck', players, 193)!
    expect(grid.rawResults[grid.rankedIds![0]]).toBe(Math.max(...Object.values(grid.rawResults)))
    const wheel = simulateBoardOutcome('riskWheel', players, 193)!
    expect(wheel.rawResults[wheel.rankedIds!.at(-1)!]).toBe(0)
    expect(simulateBoardOutcome('holdWall', players, 193)).toBeUndefined()
  })
})
