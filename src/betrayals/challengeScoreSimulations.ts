import {
  fieldHealthFraction,
  darknessPrizeFraction,
  buildInitialContestants,
  rankContestants,
  simulateDarknessRound,
} from '../components/HouseOfDarknessComp/houseOfDarknessSimulation'
import {
  HOUSE_OF_DARKNESS_MAX_CURSE_CHARGES,
  HOUSE_OF_DARKNESS_MAX_ROUNDS,
  getHouseOfDarknessCharmOffers,
} from '../components/HouseOfDarknessComp/houseOfDarknessUtils'
import {
  createHouseOfCardsAiProfiles,
  simulateHouseOfCardsAiRound,
} from '../features/houseOfCards/houseOfCardsAi'
import { HOUSE_OF_CARDS_TILE_COUNTS } from '../features/houseOfCards/houseOfCardsSlice'
import {
  simulateRemainingRounds,
  getRankedTimingEntries,
} from '../components/TimingBar/timingBarLogic'
import { buildAiSubmissionFn } from '../components/TimingBar/timingBarAi'
import {
  createInitialParticipants,
  getShuffledProfiles,
  rankGateParticipants,
  simulateRemainingGateRounds,
} from '../components/GatesOfTheEye/gatesOfTheEyeLogic'
import {
  createInitialContestant,
  simulateAiContestant,
  buildRawResults,
  rankVaultContestants,
} from '../components/VaultVerdict/vaultVerdictLogic'
import { autoFinishBoxedOut, createBoxedOutState, standings } from '../features/boxedOut/rules'
import majorityRules, {
  advanceIntro,
  advanceReveal,
  initMajorityRules,
  lockRound,
  rollFinalDuel,
  rollThreeWayDuel,
} from '../features/majorityRules/majorityRulesSlice'
import famousFigures, {
  startFamousFigures,
  finishAllRounds,
} from '../features/famousFigures/famousFiguresSlice'
import { rankFamousFigures } from '../features/famousFigures/standings'
import { NUMBER_TRIVIA_QUESTIONS } from '../components/NumberTrivia/numberTriviaData'
import {
  compareTriviaStandings,
  computeNumberTriviaRoundScore,
  createNumberTriviaAiRng,
  getNumberTriviaDuelLoserId,
  getNumberTriviaEliminationCount,
  getNumberTriviaFinalistIds,
  NUMBER_TRIVIA_DUEL_STARTING_LIVES,
  NUMBER_TRIVIA_TOTAL_ROUNDS,
  simulateNumberTriviaAiPerformance,
  type TriviaStanding,
} from '../components/NumberTrivia/numberTriviaUtils'
import { simulateBoardOutcome } from './challengeBoardScores'
import { mulberry32, seededPickN } from '../store/rng'
import type { CompetitionSkillProfile } from '../ai/competition/types'

export interface PrizeSimulationPlayer {
  id: string
  name: string
  isHuman: boolean
  precomputedScore: number
  competitionProfile: CompetitionSkillProfile
}
export interface SimulatedScoreOutcome {
  prizeEvidence?: { group: number }
  rawResults: Record<string, number>
  rankedIds?: string[]
}

function playNumberTrivia(players: PrizeSimulationPlayer[], seed: number): SimulatedScoreOutcome {
  const questions = seededPickN(
    mulberry32(seed),
    NUMBER_TRIVIA_QUESTIONS,
    NUMBER_TRIVIA_QUESTIONS.length
  )
  const entries: TriviaStanding[] = players.map((p) => ({
    participantId: p.id,
    participantName: p.name,
    isHuman: false,
    cumulativeScore: 0,
    lastRoundScore: 0,
    lastRoundAttempts: 0,
    lastRoundTimeMs: 0,
    lastRoundGuessed: false,
    eliminatedRound: null,
  }))
  const skills = new Map(players.map((p) => [p.id, p.precomputedScore]))
  const lives = new Map<string, number>()
  for (let round = 1; ; round++) {
    const duel = round > NUMBER_TRIVIA_TOTAL_ROUNDS
    const active = entries.filter((e) => e.eliminatedRound === null)
    if (duel && active.length <= 1) break
    const performances = active.map((entry) => {
      const participantId = entry.participantId
      const performance = simulateNumberTriviaAiPerformance(
        {
          roundNumber: round,
          precomputedScore: skills.get(participantId)!,
          question: questions[(round - 1) % questions.length],
        },
        createNumberTriviaAiRng({ seed, roundNumber: round, participantId })
      )
      entry.lastRoundScore = computeNumberTriviaRoundScore(performance)
      entry.cumulativeScore += entry.lastRoundScore
      entry.lastRoundGuessed = performance.guessed
      entry.lastRoundAttempts = performance.attempts
      entry.lastRoundTimeMs = performance.timeMs
      return { participantId, performance }
    })
    active.sort(compareTriviaStandings)
    if (duel) {
      const loser = getNumberTriviaDuelLoserId(
        performances,
        createNumberTriviaAiRng({ seed, roundNumber: round, participantId: 'duel-tiebreak' })
      )!
      const left = lives.get(loser)! - 1
      lives.set(loser, left)
      if (!left) active.find((e) => e.participantId === loser)!.eliminatedRound = round
    } else if (round === NUMBER_TRIVIA_TOTAL_ROUNDS) {
      for (const id of getNumberTriviaFinalistIds(active))
        lives.set(id, NUMBER_TRIVIA_DUEL_STARTING_LIVES)
      for (const entry of active) if (!lives.has(entry.participantId)) entry.eliminatedRound = round
    } else if (getNumberTriviaEliminationCount(round, active.length)) {
      active.at(-1)!.eliminatedRound = round
    }
  }
  entries.sort(
    (a, b) =>
      (lives.get(b.participantId) ?? -1) - (lives.get(a.participantId) ?? -1) ||
      compareTriviaStandings(a, b)
  )
  return {
    rawResults: Object.fromEntries(entries.map((e) => [e.participantId, e.cumulativeScore])),
    rankedIds: entries.map((e) => e.participantId),
  }
}

function playDarkness(ids: string[], seed: number): SimulatedScoreOutcome {
  const boards: number[] = []
  const states = buildInitialContestants(ids)
  const profiles = createHouseOfCardsAiProfiles(ids, null, seed)
  for (let round = 1; round <= HOUSE_OF_DARKNESS_MAX_ROUNDS; round++) {
    const living = Object.values(states).filter((p) => p.alive)
    if (living.length <= 1) break
    const leader = [...living].sort((a, b) => b.health - a.health)[0].id
    const offers = getHouseOfDarknessCharmOffers(seed, round, {
      aliveCount: living.length,
      lowHealthPresent: living.some((p) => p.health <= 25),
      queuedCursePresent: living.some((p) => p.curseCharges > 0),
      mode: 'depth',
      round,
    }).map((x) => x.id)
    const results = living.map((p) =>
      simulateDarknessRound(
        p,
        round,
        leader,
        offers,
        states,
        seed,
        profiles[p.id].sessionAbility,
        'competitive'
      )
    )
    for (const { next } of results) states[next.id] = next
    for (const { result } of results) {
      const target = result.curseTargetId && states[result.curseTargetId]
      if (target && target.alive)
        target.curseCharges = Math.min(HOUSE_OF_DARKNESS_MAX_CURSE_CHARGES, target.curseCharges + 2)
    }
    boards.push(fieldHealthFraction(states))
  }
  return {
    prizeEvidence: { group: darknessPrizeFraction(boards, fieldHealthFraction(states)) },
    rawResults: Object.fromEntries(Object.values(states).map((p) => [p.id, p.health])),
    rankedIds: rankContestants(states, ids).map((p) => p.id),
  }
}

function playMemoryBoards(ids: string[], seed: number): SimulatedScoreOutcome {
  const profiles = createHouseOfCardsAiProfiles(ids, null, seed)
  const scores = Object.fromEntries(ids.map((id) => [id, 0]))
  const mistakes = new Map<string, number[]>()
  for (let round = 1; round <= 4; round++) {
    const leader = Math.max(...Object.values(scores))
    for (const id of ids) {
      const history = mistakes.get(id) ?? []
      const result = simulateHouseOfCardsAiRound({
        playerId: id,
        round,
        pairCount: HOUSE_OF_CARDS_TILE_COUNTS[round - 1] / 2,
        tournamentSeed: seed,
        sessionAbility: profiles[id].sessionAbility,
        isBehind: scores[id] < leader,
        recentMistakes: history.length
          ? history.reduce((sum, n) => sum + n, 0) / history.length
          : undefined,
      })
      scores[id] += result.score
      mistakes.set(id, [...history, result.mistakes].slice(-3))
    }
  }
  return { rawResults: scores }
}

export function simulateChallengeScoreOutcome(
  key: string,
  players: PrizeSimulationPlayer[],
  seed: number
): SimulatedScoreOutcome | undefined {
  const ids = players.map((p) => p.id)
  if (!ids.length) return { rawResults: {}, rankedIds: [] }
  switch (key) {
    case 'boxedOut': {
      const game = autoFinishBoxedOut(createBoxedOutState(players, seed))
      return { rawResults: game.scores, rankedIds: standings(game) }
    }
    case 'gatesOfTheEye': {
      const { resolution } = simulateRemainingGateRounds({
        participants: createInitialParticipants(players).map((p) => ({
          ...p,
          isHuman: false,
          aiStyle: p.aiStyle ?? 'analyst',
        })),
        profiles: getShuffledProfiles(seed),
        startRound: 1,
        seed,
      })
      return {
        rawResults: Object.fromEntries(resolution.participants.map((p) => [p.id, p.score])),
        rankedIds: rankGateParticipants(resolution.participants, resolution.winnerId!).map(
          (p) => p.id
        ),
      }
    }
    case 'batteryLow': {
      const results = players.map((p, i) =>
        simulateAiContestant(createInitialContestant(p, i, seed, false), seed + 909, players.length)
      )
      return {
        rawResults: buildRawResults(results),
        rankedIds: rankVaultContestants(results).map((p) => p.contestantId),
      }
    }
    case 'famousFigures': {
      const initial = famousFigures(
        undefined,
        startFamousFigures({ participantIds: ids, seed, competitionType: 'LOH' })
      )
      const game = famousFigures(initial, finishAllRounds())
      return {
        rawResults: game.playerScores,
        rankedIds: rankFamousFigures(
          ids,
          game.playerScores,
          game.playerRoundScores,
          game.tieBreakOrder
        ),
      }
    }
    case 'majorityRules': {
      let game = majorityRules(
        undefined,
        initMajorityRules({
          participantIds: ids,
          seed,
          competitionType: 'LOH',
          humanPlayerId: null,
          betrayalsRules: true,
        })
      )
      game = majorityRules(game, advanceIntro())
      while (game.phase !== 'winner' && game.phase !== 'complete') {
        if (game.phase === 'question')
          game = majorityRules(majorityRules(game, lockRound()), advanceReveal())
        else if (game.phase === 'three_way_duel_roll')
          game = majorityRules(game, rollThreeWayDuel())
        else if (game.phase === 'final_duel_roll') game = majorityRules(game, rollFinalDuel())
        else break
      }
      return {
        rawResults: game.majorityPicks ?? {},
        rankedIds: [
          ...(game.winnerId ? [game.winnerId] : []),
          ...game.activeIds.filter((id) => id !== game.winnerId),
          ...[...game.eliminatedIds].reverse(),
        ],
      }
    }
    case 'timingBar': {
      const rounds = simulateRemainingRounds({
        activeParticipantIds: ids,
        allParticipants: players.map((p) => ({ ...p, avatar: '' })),
        aiSubmissionFn: buildAiSubmissionFn(
          Object.fromEntries(players.map((p) => [p.id, p.competitionProfile])),
          players[0].competitionProfile
        ),
        startingRoundNumber: 1,
        seed,
      })
      const rankedIds = [
        ...new Set([
          ...getRankedTimingEntries(rounds.at(-1)).map((p) => p.participantId),
          ...rounds
            .slice()
            .reverse()
            .flatMap((r) => r.eliminatedIds.slice().reverse()),
        ]),
      ]
      const rawResults = Object.fromEntries(
        ids.map((id) => {
          const scores = rounds.flatMap((r) =>
            r.entries.filter((e) => e.participantId === id).map((e) => e.finalAccuracy)
          )
          return [
            id,
            scores.length
              ? Math.round((10 * scores.reduce((a, b) => a + b, 0)) / scores.length) / 10
              : 0,
          ]
        })
      )
      return { rawResults, rankedIds }
    }
    case 'cardClash':
      return playMemoryBoards(ids, seed)
    case 'houseOfDarkness':
      return playDarkness(ids, seed)
    case 'threeDigitsQuiz':
      return playNumberTrivia(players, seed)
    case 'estimationGame':
      return { rawResults: Object.fromEntries(players.map((p) => [p.id, p.precomputedScore])) }
    default:
      return simulateBoardOutcome(key, players, seed)
  }
}
