import { describe, expect, it } from 'vitest'
import { simulateMinigameAiScore } from '../../ai/competition'
import { rankPressurePlankResults } from './pressurePlankLogic'

describe('Pressure Plank standings', () => {
  it('caps equal runs at 150 seconds, then ranks highest remaining stability first', () => {
    const ranked = rankPressurePlankResults(
      ['human', 'fall', 'steady', 'middle'],
      { human: 150, fall: 149.999, steady: 155, middle: 150 },
      28,
      { measuredStability: { human: 19, fall: 93, steady: 76, middle: 54 } }
    )
    expect(
      ranked.map(({ playerId, survivalSeconds, remainingStability }) => [
        playerId,
        survivalSeconds,
        remainingStability,
      ])
    ).toEqual([
      ['steady', 150, 76],
      ['middle', 150, 54],
      ['human', 150, 19],
      ['fall', 149.999, 93],
    ])
  })

  it('draws exact ties independently of starting order and game reload', () => {
    const ids = ['one', 'two', 'three', 'four']
    const times = Object.fromEntries(ids.map((id) => [id, 150]))
    const measuredStability = Object.fromEntries(ids.map((id) => [id, 50]))
    const measuredSafeZoneSeconds = Object.fromEntries(ids.map((id) => [id, 120]))
    const rank = (order: string[], seed: number) =>
      rankPressurePlankResults(order, times, seed, { measuredStability, measuredSafeZoneSeconds })
    expect(rank(ids, 17)).toEqual(rank([...ids].reverse(), 17))
    expect(
      new Set(Array.from({ length: 10 }, (_, seed) => rank(ids, seed)[0].playerId)).size
    ).toBeGreaterThan(1)
  })

  it('uses time in the green zone after equal survival time and stability', () => {
    const ranked = rankPressurePlankResults(['early', 'steady'], { early: 150, steady: 150 }, 28, {
      measuredStability: { early: 50, steady: 50 },
      measuredSafeZoneSeconds: { early: 117.091, steady: 120.012 },
    })
    expect(ranked.map(({ playerId, safeZoneSeconds }) => [playerId, safeZoneSeconds])).toEqual([
      ['steady', 120.012],
      ['early', 117.091],
    ])
  })

  it('uses the completed game order within time ties without reversing different times', () => {
    const ranked = rankPressurePlankResults(['a', 'b', 'c'], { a: 150, b: 103, c: 150 }, 28, {
      reportedOrder: ['b', 'c', 'a'],
    })
    expect(ranked.map(({ playerId }) => playerId)).toEqual(['c', 'a', 'b'])
  })

  it('allows full-length AI runs without clustering strong players at the cap', () => {
    const scoresFor = (skill: number) =>
      Array.from({ length: 2500 }, (_, seed) =>
        simulateMinigameAiScore({
          gameKey: 'pressurePlank',
          seed,
          playerId: 'virtual-guest',
          profile: {
            overall: skill,
            physical: skill,
            mental: skill,
            precision: skill,
            nerve: skill,
            consistency: skill,
            clutch: skill,
            chokeRisk: 100 - skill,
            luck: skill,
          },
        })
      )
    const weak = scoresFor(30)
    const strong = scoresFor(90)
    expect(Math.max(...weak)).toBe(150)
    expect(Math.max(...strong)).toBe(150)
    const fullRuns = (scores: number[]) => scores.filter((score) => score === 150).length
    expect(fullRuns(strong)).toBeGreaterThan(fullRuns(weak))
    expect(fullRuns(strong)).toBeLessThan(strong.length * 0.1)
  })
})
