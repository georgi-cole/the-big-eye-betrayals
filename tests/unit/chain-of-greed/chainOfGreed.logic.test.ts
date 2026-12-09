import { describe, expect, it } from 'vitest'
import { selectCompetitionLastPlaceIds } from '../../../src/components/MinigameHost/competitionRetryEligibility'
import { mulberry32 } from '../../../src/store/rng'
import {
  buildFinalRawResults,
  buildChainOfGreedStandings,
  CHAIN_LADDER,
  CHAIN_SHOE_TOTAL_CARDS,
  createInitialChainState,
  createChainOfGreedRng,
  drawNextNumber,
  buildAiVoteRecords,
  decideAiAction,
  getNextNumberOdds,
  getRemainingNumberCount,
  getChainVoteRelationship,
  getStandardRoundEliminationCount,
  getStandardRoundTurnCap,
  rankPlayersByRoundPerformance,
  rankSoloRushPlayers,
  resolveChainAction,
  resolveChainOfGreedParticipants,
  resolvePawnedRoundBank,
  resolveVoteElimination,
  type ChainOfGreedPlayerState,
} from '../../../src/components/ChainOfGreed/chainOfGreedLogic'

function buildPlayer(id: string): ChainOfGreedPlayerState {
  return {
    id,
    name: id,
    isHuman: id === 'human',
    avatar: '◉',
    precomputedScore: 50,
    isEliminated: false,
    safetyAvailable: true,
    totalContribution: 0,
    roundContribution: 0,
    totalBanked: 0,
    roundBanked: 0,
    totalRecovered: 0,
    roundRecovered: 0,
    roundLost: 0,
    roundCorrectGuesses: 0,
    roundWrongGuesses: 0,
    roundBanks: 0,
    roundBusts: 0,
    totalCorrectGuesses: 0,
    totalWrongGuesses: 0,
    totalBanks: 0,
    totalBusts: 0,
    voteCount: 0,
    semifinalScore: 0,
    finalScore: 0,
    finalWrongGuesses: 0,
    finalCorrectGuesses: 0,
    finalBanks: 0,
    turnsTakenThisRound: 0,
    personality: { aggression: 0.5, caution: 0.5, volatility: 0.5, social: 0.5 },
    lastRoundPerformance: 0,
    latestMoment: null,
  }
}

describe('chainOfGreedLogic', () => {
  it('keeps the human in the field when the safety challenge shuffles them past the player cap', () => {
    const guests = Array.from({ length: 24 }, (_, index) => ({
      id: `guest-${index}`,
      name: `Guest ${index}`,
      isHuman: false,
      precomputedScore: 50,
      previousPR: null,
    }))
    const human = { ...guests[0], id: 'human', name: 'You', isHuman: true }
    const participants = resolveChainOfGreedParticipants({ participants: [...guests, human] })

    expect(participants.map(({ id }) => id)).toEqual([
      ...guests.slice(0, 15).map(({ id }) => id),
      human.id,
    ])
  })

  it('keeps a second-place finisher out of Reverse Time despite a zero prize payout', () => {
    const players = ['human', 'winner', 'third', 'last'].map(buildPlayer)
    const scores = { human: 800, winner: 875, third: 700, last: 625 }
    const completion = {
      authoritativeWinnerId: 'winner',
      rawResults: buildFinalRawResults(players, 'winner', 875),
      ...buildChainOfGreedStandings(players, scores, ['winner'], []),
    }
    expect(completion.rawResults.human).toBe(0)
    expect(completion.authoritativeRankedIds).toEqual(['winner', 'human', 'third', 'last'])
    expect(selectCompetitionLastPlaceIds(completion, players, false)).toEqual(['last'])
  })

  it('uses elimination order rather than payout or an earlier-round bank for shared last place', () => {
    const players = ['human', 'winner', 'third', 'last-a', 'last-b'].map(buildPlayer)
    players
      .filter((p) => ['third', 'last-a', 'last-b'].includes(p.id))
      .forEach((p) => (p.isEliminated = true))
    const completion = buildChainOfGreedStandings(
      players,
      { human: 800, winner: 875, 'last-a': 9000 },
      ['winner'],
      [['last-a', 'last-b'], ['third']]
    )
    expect(completion.authoritativeRankedIds).toEqual([
      'winner',
      'human',
      'third',
      'last-a',
      'last-b',
    ])
    expect(selectCompetitionLastPlaceIds(completion, players, false)).toEqual(['last-a', 'last-b'])
  })

  it('does not infer a losing place from a legacy payout without elimination history', () => {
    const players = ['human', 'winner', 'last'].map(buildPlayer)
    players[2].isEliminated = true
    const completion = {
      authoritativeWinnerId: 'winner',
      rawResults: buildFinalRawResults(players, 'winner', 875),
      ...buildChainOfGreedStandings(players, {}, ['winner'], []),
    }
    expect(selectCompetitionLastPlaceIds(completion, players, false)).toEqual([])
  })

  it('ranks the strongest round performer by clean play, then banked value', () => {
    const ranking = rankPlayersByRoundPerformance([
      {
        ...buildPlayer('clean-small-bank'),
        roundContribution: 40,
        roundCorrectGuesses: 3,
      },
      {
        ...buildPlayer('clean-large-bank'),
        roundContribution: 110,
        roundCorrectGuesses: 1,
      },
      {
        ...buildPlayer('risky-large-bank'),
        roundContribution: 500,
        roundCorrectGuesses: 8,
        roundWrongGuesses: 1,
      },
    ])

    expect(ranking.map((player) => player.id)).toEqual([
      'clean-large-bank',
      'clean-small-bank',
      'risky-large-bank',
    ])
  })

  it('doubles a pawned Round Bank on a hit and clears it on a miss', () => {
    expect(resolvePawnedRoundBank(250, 250, true)).toBe(500)
    expect(resolvePawnedRoundBank(250, 250, false)).toBe(0)
    expect(resolvePawnedRoundBank(250, 250, false, 25)).toBe(25)
  })

  it('ranks Solo Rush players by bank, then correct calls, then mistakes', () => {
    const players = [
      { ...buildPlayer('top'), finalWrongGuesses: 8, finalCorrectGuesses: 1 },
      { ...buildPlayer('middle'), finalWrongGuesses: 0, finalCorrectGuesses: 1 },
      { ...buildPlayer('fewer-misses'), finalWrongGuesses: 7, finalCorrectGuesses: 0 },
      { ...buildPlayer('fewest-correct'), finalWrongGuesses: 0, finalCorrectGuesses: 0 },
      { ...buildPlayer('more-correct'), finalWrongGuesses: 9, finalCorrectGuesses: 4 },
    ]

    const ranking = rankSoloRushPlayers(
      {
        top: 300,
        middle: 50,
        'fewer-misses': 50,
        'fewest-correct': 50,
        'more-correct': 50,
      },
      players
    )

    expect(ranking.ordered.map((player) => player.id)).toEqual([
      'top',
      'more-correct',
      'middle',
      'fewest-correct',
      'fewer-misses',
    ])
    expect(ranking.eliminatedIds).toEqual(['fewer-misses', 'fewest-correct'])
  })

  it('eliminates the inactive player when an equal-bank rival has more correct calls', () => {
    const players = [
      buildPlayer('leader'),
      { ...buildPlayer('human'), finalWrongGuesses: 0, finalCorrectGuesses: 0 },
      { ...buildPlayer('active-rival'), finalWrongGuesses: 6, finalCorrectGuesses: 5 },
    ]

    const ranking = rankSoloRushPlayers({ leader: 300, human: 0, 'active-rival': 0 }, players, 2)

    expect(ranking.ordered.map((player) => player.id)).toEqual(['leader', 'active-rival', 'human'])
    expect(ranking.eliminatedIds).toEqual(['human'])
  })

  it.each([
    [2, 0, 0],
    [3, 0, 1],
    [4, 1, 1],
    [5, 2, 1],
    [6, 3, 1],
    [7, 3, 2],
    [14, 3, 3],
  ])('cuts correctly across three rounds with %i guests', (count, firstCut, secondCut) => {
    const players = Array.from({ length: count }, (_, index) => buildPlayer(String(index)))
    const scores = Object.fromEntries(players.map(({ id }, index) => [id, index * 100]))
    const first = rankSoloRushPlayers(scores, players, 1)
    const second = rankSoloRushPlayers(
      scores,
      players.filter(({ id }) => !first.eliminatedIds.includes(id)),
      2
    )
    const third = rankSoloRushPlayers(
      scores,
      second.ordered.filter(({ id }) => !second.eliminatedIds.includes(id)),
      3
    )

    expect(first.eliminatedIds).toEqual(players.slice(0, firstCut).map(({ id }) => id))
    expect(second.eliminatedIds).toEqual(
      players.slice(firstCut, firstCut + secondCut).map(({ id }) => id)
    )
    expect(third.eliminatedIds).toEqual([])
    expect(third.winnerIds).toEqual([String(count - 1)])
  })

  it('keeps immune players safe and eliminates the lowest unprotected bank', () => {
    const players = [buildPlayer('leader'), buildPlayer('immune'), buildPlayer('unprotected')]
    const ranking = rankSoloRushPlayers({ leader: 300, immune: 0, unprotected: 0 }, players, 2, [
      'immune',
    ])
    expect(ranking.eliminatedIds).toEqual(['unprotected'])
  })

  it('eliminates nobody when every player earns immunity', () => {
    const players = [buildPlayer('one'), buildPlayer('two'), buildPlayer('three')]
    const ranking = rankSoloRushPlayers({ one: 300, two: 100, three: 0 }, players, 2, [
      'one',
      'two',
      'three',
    ])
    expect(ranking.eliminatedIds).toEqual([])
  })

  it('keeps immune players after Round 2 and fills remaining finalist places by rank', () => {
    const players = [
      buildPlayer('leader'),
      buildPlayer('immune'),
      buildPlayer('third'),
      buildPlayer('last'),
    ]
    const ranking = rankSoloRushPlayers(
      { leader: 900, immune: 100, third: 300, last: 50 },
      players,
      2,
      ['immune']
    )
    expect(ranking.eliminatedIds).toEqual(['last', 'third'])
  })

  it('ranks the biggest final bank first even when an immune finalist banked zero', () => {
    const finalists = [buildPlayer('immune-one'), buildPlayer('immune-two'), buildPlayer('leader')]
    const scores = { 'immune-one': 21100, 'immune-two': 0, leader: 22400 }
    const ranking = rankSoloRushPlayers(scores, finalists, 3, ['immune-one', 'immune-two'])
    expect(ranking.eliminatedIds).toEqual([])
    expect(ranking.winnerIds).toEqual(['leader'])

    const eliminated = { ...buildPlayer('eliminated'), isEliminated: true, finalScore: 30000 }
    const results = buildChainOfGreedStandings(
      [...finalists, eliminated],
      scores,
      ranking.winnerIds,
      [['eliminated']],
      'solo'
    )
    expect(results.authoritativeRankedIds).toEqual([
      'leader',
      'immune-one',
      'immune-two',
      'eliminated',
    ])
  })

  it('eliminates everyone fully tied at the lowest Solo Rush rank', () => {
    const players = [
      buildPlayer('leader'),
      { ...buildPlayer('tied-one'), finalWrongGuesses: 2, finalCorrectGuesses: 1 },
      { ...buildPlayer('tied-two'), finalWrongGuesses: 2, finalCorrectGuesses: 1 },
      buildPlayer('higher-bank'),
      buildPlayer('middle-bank'),
    ]

    const ranking = rankSoloRushPlayers(
      { leader: 300, 'tied-one': 50, 'tied-two': 50, 'higher-bank': 100, 'middle-bank': 150 },
      players
    )

    expect(ranking.eliminatedIds).toHaveLength(2)
    expect(ranking.eliminationGroups).toEqual([expect.arrayContaining(['tied-one', 'tied-two'])])
  })

  it('breaks exact cut ties by a seeded draw and shares exact final ties', () => {
    const players = Array.from({ length: 4 }, (_, index) => buildPlayer(String(index)))
    const scores = Object.fromEntries(players.map(({ id }) => [id, 0]))
    const ranking = rankSoloRushPlayers(scores, players, 1, [], 42)
    expect(ranking.eliminatedIds).toHaveLength(1)
    expect(rankSoloRushPlayers(scores, [...players].reverse(), 1, [], 42).eliminatedIds).toEqual(
      ranking.eliminatedIds
    )
    expect(rankSoloRushPlayers(scores, players, 3).winnerIds).toEqual(
      expect.arrayContaining(['0', '1', '2', '3'])
    )
  })

  it('uses the requested elimination schedule', () => {
    expect(getStandardRoundEliminationCount(14, 1, 14)).toBe(2)
    expect(getStandardRoundEliminationCount(14, 4, 8)).toBe(1)
    expect(getStandardRoundEliminationCount(10, 2, 8)).toBe(2)
    expect(getStandardRoundEliminationCount(8, 1, 8)).toBe(1)
  })

  it('gives every contestant the same number of scheduled calls', () => {
    expect(getStandardRoundTurnCap(13)).toBe(13)
    expect(getStandardRoundTurnCap(12)).toBe(12)
    expect(getStandardRoundTurnCap(11)).toBe(22)
    expect(getStandardRoundTurnCap(9)).toBe(18)
    expect(getStandardRoundTurnCap(5)).toBe(10)
  })

  it('keeps seed zero deterministic', () => {
    const first = createChainOfGreedRng(0)
    const second = createChainOfGreedRng(0)
    expect(first.seed).toBe(0)
    expect(first.rng()).toBe(second.rng())
  })

  it('bank secures the active pot and keeps the current reference number', () => {
    const chain = {
      step: 3,
      pot: CHAIN_LADDER[2],
      referenceNumber: 61,
      recentNumbers: [18, 44, 61],
    }

    const resolution = resolveChainAction('bank', chain, () => 0.5)
    expect(resolution.securedDelta).toBe(150)
    expect(resolution.updatedChain.referenceNumber).toBe(61)
    expect(resolution.updatedChain.step).toBe(0)
    expect(resolution.updatedChain.pot).toBe(0)
  })

  it('treats equal reveals as a miss for higher/lower guesses', () => {
    const chain = {
      step: 2,
      pot: CHAIN_LADDER[1],
      referenceNumber: 44,
      recentNumbers: [20, 44],
    }

    const resolution = resolveChainAction('higher', chain, () => 0.4343434343)
    expect(resolution.revealedNumber).toBe(44)
    expect(resolution.wasCorrect).toBe(false)
    expect(resolution.equalMiss).toBe(true)
    expect(resolution.lostAmount).toBe(100)
    expect(resolution.updatedChain.referenceNumber).toBe(44)
  })

  it('spends Safety on a miss, recovering half the active pot', () => {
    const chain = {
      step: 2,
      pot: CHAIN_LADDER[1],
      referenceNumber: 44,
      recentNumbers: [20, 44],
    }
    const resolution = resolveChainAction('higher', chain, () => 0.1, true)
    expect(resolution).toMatchObject({
      wasCorrect: false,
      safetyUsed: true,
      recoveredDelta: 50,
      securedDelta: 0,
      individualDelta: 50,
      lostAmount: 50,
      busted: true,
    })
  })

  it('keeps Safety armed through a bank so it applies to the required guess', () => {
    const chain = { step: 2, pot: 100, referenceNumber: 44, recentNumbers: [20, 44] }
    const resolution = resolveChainAction('bank', chain, () => 0.1, true)
    expect(resolution).toMatchObject({
      securedDelta: 100,
      recoveredDelta: 0,
      safetyUsed: false,
      updatedChain: { step: 0, pot: 0, referenceNumber: 44 },
    })
  })

  it('reports exact next-number odds across ordinary and extreme references', () => {
    for (const chain of [
      { step: 1, pot: 50, referenceNumber: 5, recentNumbers: [5, 12, 18] },
      { step: 1, pot: 50, referenceNumber: 47, recentNumbers: [12, 25, 46] },
      { step: 1, pot: 50, referenceNumber: 96, recentNumbers: [72, 89, 96] },
    ]) {
      const odds = getNextNumberOdds(chain)
      expect(odds.lower + odds.equal + odds.higher).toBeCloseTo(1, 10)
      expect(odds.equal).toBeGreaterThan(0)
      expect(odds.lower).toBeGreaterThan(0)
      expect(odds.higher).toBeGreaterThan(0)
    }
  })

  it('matches the displayed odds against seeded draws from the live number generator', () => {
    const chain = { step: 2, pot: 100, referenceNumber: 7, recentNumbers: [31, 52, 7] }
    const expected = getNextNumberOdds(chain)
    const rng = mulberry32(90421)
    const sampleCount = 50_000
    const actual = { lower: 0, equal: 0, higher: 0 }

    for (let index = 0; index < sampleCount; index += 1) {
      const value = drawNextNumber(chain, rng)
      if (value < chain.referenceNumber) actual.lower += 1
      else if (value > chain.referenceNumber) actual.higher += 1
      else actual.equal += 1
    }

    expect(actual.lower / sampleCount).toBeCloseTo(expected.lower, 2)
    expect(actual.equal / sampleCount).toBeCloseTo(expected.equal, 3)
    expect(actual.higher / sampleCount).toBeCloseTo(expected.higher, 2)
  })

  it('builds winner-take-all raw results', () => {
    const players = [buildPlayer('human'), buildPlayer('ai-1'), buildPlayer('ai-2')]
    expect(buildFinalRawResults(players, 'ai-1', 3450)).toEqual({
      human: 0,
      'ai-1': 3450,
      'ai-2': 0,
    })
  })

  it('deals the opening number from the shared shoe', () => {
    const chain = createInitialChainState(() => 0)
    expect(chain.referenceNumber).toBeGreaterThanOrEqual(1)
    expect(chain.referenceNumber).toBeLessThanOrEqual(100)
    expect(chain.drawnNumbers).toEqual([chain.referenceNumber])
    expect(getRemainingNumberCount(chain)).toBe(CHAIN_SHOE_TOTAL_CARDS - 1)
  })

  it('makes public card history shift the higher/lower odds', () => {
    const chain = {
      step: 1,
      pot: 50,
      referenceNumber: 50,
      recentNumbers: [50],
      drawnNumbers: [50, ...Array.from({ length: 50 }, (_, index) => index + 51)],
    }
    const odds = getNextNumberOdds(chain)

    expect(odds.lower).toBeGreaterThan(odds.higher)
    expect(odds.lower + odds.equal + odds.higher).toBeCloseTo(1, 10)
    expect(getRemainingNumberCount(chain)).toBe(CHAIN_SHOE_TOTAL_CARDS - 51)
  })

  it('does not create a fake vote tie when one player clearly has the highest tally', () => {
    const players = [
      buildPlayer('human'),
      buildPlayer('ai-1'),
      buildPlayer('ai-2'),
      buildPlayer('ai-3'),
    ]
    const elimination = resolveVoteElimination({
      activePlayers: players,
      votes: [
        {
          voterId: 'human',
          voterName: 'human',
          targetId: 'ai-1',
          targetName: 'ai-1',
          reason: 'clear miss',
        },
        {
          voterId: 'ai-2',
          voterName: 'ai-2',
          targetId: 'ai-1',
          targetName: 'ai-1',
          reason: 'clear miss',
        },
        {
          voterId: 'ai-3',
          voterName: 'ai-3',
          targetId: 'ai-1',
          targetName: 'ai-1',
          reason: 'clear miss',
        },
      ],
      eliminateCount: 1,
      rng: () => 0.5,
    })

    expect(elimination.eliminatedIds).toEqual(['ai-1'])
    expect(elimination.tieBreaks).toEqual([])
  })

  it('protects seeded allies from AI votes while still targeting poor performance', () => {
    const voter = buildPlayer('voter')
    const ally = { ...buildPlayer('ally'), roundContribution: 90 }
    const weak = { ...buildPlayer('weak'), roundWrongGuesses: 2 }
    const seed = Array.from({ length: 2_000 }, (_, index) => index + 1).find(
      (candidateSeed) =>
        getChainVoteRelationship(candidateSeed, voter.id, ally.id) === 'ally' &&
        getChainVoteRelationship(candidateSeed, voter.id, weak.id) === 'neutral'
    )
    expect(seed).toBeDefined()

    const votes = buildAiVoteRecords({
      activePlayers: [voter, ally, weak],
      roundNumber: 1,
      seed: seed!,
    })
    const voterRecord = votes.find((vote) => vote.voterId === voter.id)

    expect(voterRecord?.targetId).toBe(weak.id)
    expect(voterRecord?.reason).toMatch(/tough calls/i)
  })

  it('lets the strongest human player decide a vote-count tie for elimination', () => {
    const human = {
      ...buildPlayer('human'),
      roundContribution: 500,
      roundBanked: 250,
      roundCorrectGuesses: 5,
    }
    const players = [human, buildPlayer('a'), buildPlayer('b'), buildPlayer('c')]
    const vote = (voterId: string, targetId: string) => ({
      voterId,
      voterName: voterId,
      targetId,
      targetName: targetId,
      reason: 'Round record',
    })
    const result = resolveVoteElimination({
      activePlayers: players,
      votes: [vote('human', 'a'), vote('b', 'a'), vote('c', 'b'), vote('a', 'b')],
      eliminateCount: 1,
      rng: () => 0.5,
    })

    expect(result.eliminatedIds).toEqual([])
    expect(result.tieBreaks[0]).toMatchObject({
      type: 'decision',
      candidateIds: ['a', 'b'],
      deciderId: 'human',
      eliminationCount: 1,
      decisionPending: true,
    })
    expect(result.tieBreaks[0]?.message).toMatch(/a and b tied.*human decides/i)
    expect(result.updatedPlayers.every((player) => !player.isEliminated)).toBe(true)
  })

  it.each([
    [2, 'higher'],
    [98, 'lower'],
  ])(
    'uses the shoe odds at %i even for aggressive guests under pressure',
    (referenceNumber, expected) => {
      const player = {
        ...buildPlayer('rival'),
        personality: { aggression: 1, caution: 0, volatility: 1, social: 0.5 },
      }
      const leader = { ...buildPlayer('leader'), roundContribution: 10000 }
      expect(
        decideAiAction({
          aiCapability: 0.6,
          player,
          chain: { referenceNumber, step: 0, pot: 0, recentNumbers: [referenceNumber] },
          remainingTurns: 1,
          phase: 'standard',
          activePlayers: [leader, player],
          bankAvailable: false,
        })
      ).toBe(expected)
    }
  )

  it('uses the actual remaining shoe, including equal and exhausted shoes', () => {
    const fullShoe = Array.from(
      { length: CHAIN_SHOE_TOTAL_CARDS },
      (_, index) => Math.floor(index / 2) + 1
    )
    const player = buildPlayer('rival')
    const choose = (drawnNumbers: number[]) =>
      decideAiAction({
        player,
        chain: { referenceNumber: 98, step: 0, pot: 0, recentNumbers: [98], drawnNumbers },
        remainingTurns: 5,
        phase: 'standard',
        activePlayers: [player],
      })
    expect(choose(fullShoe.filter((number) => number !== 99))).toBe('higher')
    expect(choose(fullShoe.filter((number) => number !== 98))).toBe('equal')
    expect(choose(fullShoe)).toBe('lower')
  })

  it('prevents AI from banking twice in the same turn', () => {
    const player = {
      ...buildPlayer('ai-1'),
      precomputedScore: 88,
      roundContribution: 40,
      personality: { aggression: 0.35, caution: 0.92, volatility: 0.1, social: 0.5 },
    }

    const choice = decideAiAction({
      player,
      chain: {
        step: 4,
        pot: CHAIN_LADDER[3],
        referenceNumber: 58,
        recentNumbers: [24, 39, 58],
      },
      remainingTurns: 2,
      phase: 'standard',
      activePlayers: [player, buildPlayer('ai-2')],
      bankAvailable: false,
    })

    expect(choice).not.toBe('bank')
  })
})
