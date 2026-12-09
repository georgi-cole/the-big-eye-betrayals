import { expect, it, vi } from 'vitest'
import * as chainOfGreed from '../components/ChainOfGreed/chainOfGreedLogic'
import { simulateCapitalization } from '../components/Capitalization/capitalizationUtils'
import { computeAiSolveProfile } from '../components/CodeBreakerComp/codeBreakerLogic'
import { simulatePrizeOutcome } from './challengePrizeSimulations'
import { BETRAYALS_AI_POOL } from './cast'
import {
  calculateChallengePrize,
  challengePrizeGameKeys,
  getChallengePrizeRule,
} from './challengePrizes'
import {
  challengePlayers,
  challengeSeed,
  collectChallengePrizeEvidence,
  eligibleChallengeGames,
  scoreField,
  simulateSharedChainBank,
} from './challengeRotation'
import { startRun, type Run } from './run'

const run = {
  ...startRun(
    { id: 'human', name: 'Guest' },
    BETRAYALS_AI_POOL,
    { realityMode: 'off' },
    { id: 'prizes', publicSeed: 42, roleSeed: 19 }
  ),
  phase: 'immunity' as const,
  day: 4,
}
function field(size: number): Run {
  return {
    ...run,
    seats: run.seats.map((p, i) => (i < size ? p : { ...p, exit: { day: 1, cause: 'night' } })),
  }
}
function rows(...scores: number[]) {
  return scores.map((score, i) => ({
    contestantId: 'seat-' + i,
    score,
    placement: i + 1,
    potContribution: 0.5,
  }))
}

const scheduled = new Map<
  string,
  { run: Run; game: ReturnType<typeof eligibleChallengeGames>[number] }
>()
for (const size of [25, 16, 8, 7, 6, 5]) {
  const r = field(size)
  for (const game of eligibleChallengeGames(r))
    if (!scheduled.has(game.key)) scheduled.set(game.key, { run: r, game })
}

it('publishes rules for the complete regular rotation', () => {
  expect([...scheduled.keys()].sort()).toEqual([...challengePrizeGameKeys].sort())
  expect(scheduled.size).toBe(30)
})

it.each([...scheduled])(
  'settles and reproduces the published rule for %s',
  (_, { run: r, game }) => {
    const rule = getChallengePrizeRule(game.key, r.phase)!
    expect(rule.description).toBeTruthy()
    expect(rule.details.length).toBeGreaterThan(0)
    const scores = scoreField(r, game)
    const evidence = collectChallengePrizeEvidence(r, game)
    const receipt = calculateChallengePrize(r, game.key, scores, evidence)!
    expect(receipt.amount).toBe(receipt.lines.reduce((sum, line) => sum + line.amount, 0))
    expect(receipt.cap).toBe(1000)
    expect(receipt.amount).toBeGreaterThanOrEqual(0)
    expect(receipt.amount).toBeLessThanOrEqual(1000)
    expect(scoreField({ ...r }, game)).toEqual(scores)
    expect(collectChallengePrizeEvidence({ ...r }, game)).toEqual(evidence)
  }
)

it('uses native units and includes a forfeiting contestant as zero', () => {
  const scores = rows(300, 150, 0)
  expect(calculateChallengePrize(run, 'quickTap', scores)?.amount).toBe(650)
  expect(
    calculateChallengePrize(
      run,
      'quickTap',
      scores.map((r) => ({ ...r, placement: 1 }))
    )?.amount
  ).toBe(650)
  expect(calculateChallengePrize(run, 'quickTap', rows(750, 375, 0), { vip: true })?.amount).toBe(
    650
  )
  expect(calculateChallengePrize(run, 'quickTap', rows(0))?.amount).toBe(0)
  expect(
    calculateChallengePrize(run, 'quickTap', [{ ...rows(999)[0], forfeited: true }])?.amount
  ).toBe(0)
  expect(
    calculateChallengePrize(run, 'quickTap', [{ ...rows(999)[0], forfeited: true }, rows(300)[0]])
      ?.amount
  ).toBe(650)
  expect(calculateChallengePrize(run, 'riskWheel', rows(-666, 1000, 333, 100))?.amount).toBe(833)
  expect(calculateChallengePrize(run, 'cardClash', rows(28000, 24000))?.amount).toBe(714)
  expect(calculateChallengePrize(run, 'gatesOfTheEye', rows(600, 300))?.amount).toBe(750)
  expect(calculateChallengePrize(run, 'houseOfDarkness', rows(0, 0), { group: 0.45 })?.amount).toBe(
    450
  )
  expect(calculateChallengePrize(run, 'famousFigures', rows(60, 30))?.amount).toBe(750)
  expect(calculateChallengePrize(run, 'logicLocks', rows(100, 50))?.amount).toBe(750)
  expect(calculateChallengePrize(run, 'tiltLabyrinth', rows(0, 60_000, 120_000))?.amount).toBe(167)
  expect(calculateChallengePrize(run, 'mysticChamber', rows(800, 200))?.amount).toBe(0)
  expect(calculateChallengePrize(run, 'crystal_path_shattered', rows(0, 73, 10))?.amount).toBe(730)
})

it('settles objective milestones and the published race bonus only once', () => {
  expect(
    calculateChallengePrize(run, 'holdWall', rows(1, 2), { milestones: [1, 0, 1] })?.amount
  ).toBe(650)
  expect(
    calculateChallengePrize(run, 'percentagePanic', rows(-40, -90), { group: 0.5, bonus: 1 })
      ?.amount
  ).toBe(550)
  expect(
    calculateChallengePrize(run, 'glass_bridge_brutal', rows(16), { group: 1, bonus: 1 })?.amount
  ).toBe(1000)
  expect(
    calculateChallengePrize(run, 'glass_bridge_brutal', rows(8), { group: 0.5, bonus: 0 })?.amount
  ).toBe(300)
  expect(calculateChallengePrize(run, 'chainOfGreed', rows(9000), { group: 0.25 })?.amount).toBe(
    250
  )
  expect(calculateChallengePrize(run, 'riskWheelAbyss', rows(1), { group: 0.61 })?.amount).toBe(610)
  expect(calculateChallengePrize(run, 'capitalization', rows(55), { group: 0.6 })?.amount).toBe(600)
})

it('honors the uncapped shared team bank and doubles the Loyal sweep race budget', () => {
  const finale: Run = { ...field(5), phase: 'final-challenge' }
  const game = eligibleChallengeGames(finale)[0]
  expect(game.key).toBe('chainOfGreed')
  expect(getChallengePrizeRule(game.key, finale.phase)?.cap).toBeNull()
  expect(calculateChallengePrize(finale, game.key, rows(0), undefined, 5000)?.amount).toBe(5000)
  expect(calculateChallengePrize(finale, game.key, rows(9999), undefined, 0)?.amount).toBe(0)
  expect(simulateSharedChainBank(finale, game)).toBe(simulateSharedChainBank({ ...finale }, game))
  const sweep: Run = { ...field(7), phase: 'final-challenge', loyalSweep: {} }
  expect(calculateChallengePrize(sweep, 'quickTap', rows(300, 150, 0))?.amount).toBe(1300)
})

it('simulates all nine Capitalization questions with the seeded castle field and a zero forfeit share', () => {
  const { run: r, game } = scheduled.get('capitalization')!
  const players = challengePlayers(r, game).filter((player) => !player.isHuman)
  const seed = challengeSeed(r)
  const fullField = simulateCapitalization(players, seed, undefined, false)
  const withCuts = simulateCapitalization(players, seed)
  const result = simulatePrizeOutcome(game.key, players, seed, () => 0, false, false, 1)

  expect(result.rawResults).toEqual(fullField.rawResults)
  expect(result.rawResults).not.toEqual(withCuts.rawResults)
  expect(result.rankedIds).toEqual(fullField.rankedIds)
  expect(result.prizeEvidence?.group).toBeCloseTo(
    (fullField.prizeEvidence.group * players.length) / (players.length + 1)
  )
})

it('settles Solo Rush over three rounds and keeps stronger eliminated banks above weaker ones', () => {
  const game = scheduled.get('chainOfGreed')!.game
  const players = challengePlayers(field(9), game).filter((player) => !player.isHuman)
  const banks = Object.fromEntries(players.map((player, index) => [player.id, 500 + index * 10]))
  const simulate = vi
    .spyOn(chainOfGreed, 'simulateFinalAiWindow')
    .mockImplementation((player, chain) => ({
      chain,
      score: banks[player.id],
      mistakes: 0,
      correct: 1,
      banks: 1,
      recovered: 0,
      lost: 0,
      safetyAvailable: true,
      immunityEarned: false,
    }))
  try {
    const result = simulatePrizeOutcome(game.key, players, 42, () => 0, false, false, 0)
    expect(simulate).toHaveBeenCalledTimes(8 + 5 + 2)
    expect(result.rankedIds).toEqual(players.map((player) => player.id).reverse())
    expect(result.prizeEvidence?.group).toBe(1)
    expect(getChallengePrizeRule(game.key, 'immunity')?.details[0]).toContain('three rounds')
  } finally {
    simulate.mockRestore()
  }
})

it('uses Vault Cracker castle difficulty for skipped challenge scores', () => {
  const { run: r, game } = scheduled.get('logicLocks')!
  const scores = scoreField(r, game)
  for (const player of challengePlayers(r, game).filter((player) => !player.isHuman)) {
    expect(scores.find((entry) => entry.contestantId === player.contestantId)?.score).toBe(
      computeAiSolveProfile(challengeSeed(r), player.id, undefined, 1, 'castle').score
    )
  }
})
