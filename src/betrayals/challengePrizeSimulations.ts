import type { CompetitionSkillProfile } from '../ai/competition/types'
import { simulateCapitalization } from '../components/Capitalization/capitalizationUtils'
import { computeAiSolveProfile } from '../components/CodeBreakerComp/codeBreakerLogic'
import {
  createChainOfGreedPlayers,
  createInitialChainState,
  decideAiAction,
  resolveChainAction,
  rankSoloRushPlayers,
  simulateFinalAiWindow,
  soloRoundPrizeFraction,
  SOLO_RUSH_DURATION_MS,
  SOLO_RUSH_ROUND_COUNT,
  shouldAiUseSafety,
  CHAIN_TURN_PIPELINE_DURATIONS,
  getSharedRoundDurationMs,
} from '../components/ChainOfGreed/chainOfGreedLogic'
import {
  buildInitialState,
  trapAuctionPrizeEvidence,
} from '../components/TrapAuction/trapAuctionHelpers'
import { trapAuctionReducer } from '../components/TrapAuction/trapAuctionReducer'
import cwgo, {
  startCwgoCompetition,
  autoFillAIGuesses,
  revealMassResults,
  confirmMassElimination,
  revealDuelResults,
  confirmDuelElimination,
} from '../features/cwgo/cwgoCompetitionSlice'
import type { CwgoResult } from '../features/cwgo/cwgoHelpers'
import { generateBridgeRows, simulateAiTurn } from '../features/glassBridge/glassBridgeSlice'
import { buildAiDropSchedule } from '../features/holdTheWall/holdTheWallSlice'
import { holdTheWallPrizeMilestones } from '../features/holdTheWall/prizeEvidence'
import { simulatePercentagePanic } from '../features/percentagePanic/logic'
import type { ChallengePrizeEvidence } from '../minigames/competitionResult'
import {
  createRowStream,
  HIDDEN_BRIDGE_LENGTH,
  STARTING_SP,
  STARTING_HINTS,
  pickAiPersonality,
  simulateAiRun,
  rankPlayers,
  normalizeSurvivalIndices,
} from '../minigames/crystalPathShattered/shatteredLogic'
import { scoreQuickTapVipAiOnly } from '../minigames/quickTapRace/vip/quickTapVipLogic'
import {
  abyssPrizeEvidence,
  abyssStandings,
  simulateAbyss,
  startAbyss,
} from '../minigames/socialChallenges/abyss/abyssRules'
import { runLastLightSimulation } from '../minigames/socialChallenges/lastLight/lastLightLogic'
import {
  finalStandings,
  rpsPrizeEvidence,
  simulateRpsGame,
} from '../minigames/socialChallenges/rps/rules'
import { mulberry32 } from '../store/rng'
import { simulateChallengeScoreOutcome } from './challengeScoreSimulations'

type Player = {
  id: string
  name: string
  isHuman: boolean
  previousPR: number | null
  avatar?: string
  precomputedScore: number
  competitionProfile: CompetitionSkillProfile
}
type OfflineOutcome = {
  rankedIds?: string[]
  rawResults?: Record<string, number>
  prizeEvidence?: ChallengePrizeEvidence
  sharedBank?: number
}

export function bridgePrizeEvidence(
  rows: number,
  progress: readonly { furthestRowReached: number; finishTimeMs?: number; forfeited?: boolean }[]
) {
  const runs = progress.filter((p) => !p.forfeited)
  return {
    group: rows > 0 ? Math.max(0, ...runs.map((p) => p.furthestRowReached)) / rows : 0,
    bonus: Number(runs.some((p) => p.finishTimeMs !== undefined)),
  }
}

export function cwgoPrizeEvidence(results: readonly CwgoResult[]) {
  const group =
    results.reduce((sum, r) => {
      if (r.wentOver) return sum
      if (r.diff === 0) return sum + 1
      return sum + Math.max(0, Math.min(1, r.guess / (r.guess + r.diff)))
    }, 0) / 2
  return { group }
}

function simulateCwgo(ids: string[], seed: number): OfflineOutcome {
  let state = cwgo(undefined, startCwgoCompetition({ participantIds: ids, seed, prizeType: 'LOH' }))
  while (state.status === 'mass_input' || state.status === 'duel_input') {
    state = cwgo(state, autoFillAIGuesses({ humanIds: [] }))
    state =
      state.status === 'mass_input'
        ? cwgo(cwgo(state, revealMassResults()), confirmMassElimination())
        : cwgo(cwgo(state, revealDuelResults()), confirmDuelElimination())
  }
  return {
    rankedIds: [...state.aliveIds, ...state.eliminationOrder.slice().reverse()],
    prizeEvidence: cwgoPrizeEvidence(state.revealResults),
  }
}

function simulateBridge(players: Player[], seed: number): OfflineOutcome {
  const rng = mulberry32(seed)
  const rows = generateBridgeRows(rng, 16)
  const rawResults: Record<string, number> = {}
  const progress = players.map((player) => {
    const steps = simulateAiTurn(rows, rng, player.competitionProfile)
    let furthestRowReached = 0
    for (const step of steps) {
      const row = rows[step.row - 1]
      if (step.result === 'safe') {
        row.revealedSafeSide = step.chosenSide
        furthestRowReached = step.row
      } else if (step.chosenSide === 'left') row.leftBroken = true
      else row.rightBroken = true
    }
    rawResults[player.id] = furthestRowReached
    return {
      furthestRowReached,
      finishTimeMs: furthestRowReached === rows.length ? steps.length : undefined,
    }
  })
  return { rawResults, prizeEvidence: bridgePrizeEvidence(rows.length, progress) }
}

function simulateChain(players: Player[], seed: number, shared: boolean): OfflineOutcome {
  const rng = mulberry32(seed)
  let field = createChainOfGreedPlayers(
    players.map((p) => ({ ...p, avatar: p.avatar ?? '' })),
    rng
  )
  const banks: Record<string, number> = {}
  if (shared) {
    let bank = 0
    let chain = createInitialChainState(rng)
    let remaining = getSharedRoundDurationMs(field.length, field.length)
    const pipeline = Object.values(CHAIN_TURN_PIPELINE_DURATIONS).reduce((sum, ms) => sum + ms, 0)
    let turn = 0
    let bankAvailable = true
    while (field.length && remaining >= pipeline) {
      const player = field[turn % field.length]
      const choice = decideAiAction({
        player,
        chain,
        remainingTurns: Math.ceil(remaining / pipeline),
        phase: 'standard',
        activePlayers: field,
        bankAvailable,
      })
      const result = resolveChainAction(
        choice,
        chain,
        rng,
        player.safetyAvailable && shouldAiUseSafety(player, chain, choice)
      )
      if (result.safetyUsed) player.safetyAvailable = false
      chain = result.updatedChain
      const secured = result.securedDelta + result.recoveredDelta
      bank += secured
      player.roundContribution += secured
      player.roundWrongGuesses += Number(result.wasCorrect === false)
      player.roundBusts += Number(result.busted)
      banks[player.id] = player.roundContribution
      bankAvailable = choice !== 'bank'
      if (choice !== 'bank') turn++
      remaining -= pipeline + Math.round(rng() * 1800)
    }
    return { sharedBank: bank, rawResults: banks }
  }
  let group = 0
  const out: string[] = []
  const immuneIds = new Set<string>()
  for (let round = 1; round <= SOLO_RUSH_ROUND_COUNT && field.length > 0; round++) {
    const scores: Record<string, number> = {}
    for (const player of field) {
      const result = simulateFinalAiWindow(
        player,
        createInitialChainState(rng),
        0,
        SOLO_RUSH_DURATION_MS,
        field,
        rng,
        true
      )
      banks[player.id] = scores[player.id] = result.score
      player.finalCorrectGuesses = result.correct
      player.finalWrongGuesses = result.mistakes
      player.safetyAvailable = result.safetyAvailable
      if (round < SOLO_RUSH_ROUND_COUNT && result.immunityEarned) immuneIds.add(player.id)
    }
    group += soloRoundPrizeFraction(Object.values(scores)) / SOLO_RUSH_ROUND_COUNT
    const ranking = rankSoloRushPlayers(scores, field, round, [...immuneIds], seed)
    const eliminated = new Set<string>(ranking.eliminatedIds)
    out.unshift(...ranking.ordered.filter((p) => eliminated.has(p.id)).map((p) => p.id))
    field = ranking.ordered.filter((p) => !eliminated.has(p.id))
  }
  return {
    rankedIds: [...field.map((p) => p.id), ...out],
    rawResults: banks,
    prizeEvidence: { group },
  }
}

export function simulatePrizeOutcome(
  key: string,
  players: Player[],
  seed: number,
  preference: (from: string, to: string) => number,
  shared: boolean,
  vip: boolean,
  forfeits: number
): OfflineOutcome {
  const ids = players.map((p) => p.id)
  if (!ids.length) return {}
  // Guests who forfeit preserve none of their original resources.
  const originalFieldShare = (group: number) => ({
    group: (group * ids.length) / (ids.length + forfeits),
  })
  switch (key) {
    case 'holdWall': {
      const times = buildAiDropSchedule(seed, ids, null)
      const ordered = [...ids].sort((a, b) => times[b] - times[a])
      const end = times[ordered[1]] ?? 0
      const rawResults = Object.fromEntries(ids.map((id) => [id, Math.min(end, times[id])]))
      return {
        rankedIds: ordered,
        rawResults,
        prizeEvidence: {
          milestones: holdTheWallPrizeMilestones([
            ...Object.values(rawResults),
            ...Array(forfeits).fill(0),
          ]),
        },
      }
    }
    case 'capitalization': {
      const result = simulateCapitalization(players, seed, undefined, false)
      return { ...result, prizeEvidence: originalFieldShare(result.prizeEvidence.group) }
    }
    case 'percentagePanic':
      return ids.length >= 2 ? simulatePercentagePanic(ids, seed) : {}
    case 'rockPaperScissors': {
      const result = simulateRpsGame(ids, seed, preference)
      return {
        rankedIds: finalStandings(result).flat(),
        prizeEvidence: originalFieldShare(rpsPrizeEvidence(result).group),
      }
    }
    case 'lastLight': {
      const result = runLastLightSimulation({ participants: ids, seed, preference })
      return {
        rankedIds: result.rankedGroups.flat(),
        rawResults: result.rawResults,
        prizeEvidence: originalFieldShare(result.prizeEvidence.group),
      }
    }
    case 'riskWheelAbyss': {
      if (ids.length < 2) return {}
      const result = simulateAbyss(startAbyss(ids, seed), preference)
      return { rankedIds: abyssStandings(result), prizeEvidence: abyssPrizeEvidence(result) }
    }
    case 'chainOfGreed':
      return simulateChain(players, seed, shared)
    case 'dontGoOver':
      return simulateCwgo(ids, seed)
    case 'trapAuction': {
      const result = trapAuctionReducer(buildInitialState(players, seed, 'LOH', 'bid'), {
        type: 'SKIP_TO_RESULTS',
      })
      return {
        rankedIds: [...result.players]
          .sort((a, b) => (a.placement ?? Infinity) - (b.placement ?? Infinity))
          .map((p) => p.id),
        prizeEvidence: originalFieldShare(trapAuctionPrizeEvidence(result.players).group),
      }
    }
    case 'glass_bridge_brutal':
      return simulateBridge(players, seed)
    case 'crystal_path_shattered': {
      const rng = mulberry32(seed)
      const rows = createRowStream(rng).take(HIDDEN_BRIDGE_LENGTH)
      const runs = players.map(
        (p) =>
          simulateAiRun(
            {
              ...p,
              sp: STARTING_SP,
              hints: STARTING_HINTS,
              furthestRow: 0,
              effects: [],
              eliminated: false,
              eliminatedRow: null,
              finishedAtMs: null,
              survivalIndex: 0,
            },
            rows,
            pickAiPersonality(p.competitionProfile, rng),
            rng
          ).player
      )
      return {
        rankedIds: rankPlayers(normalizeSurvivalIndices(runs)).map((p) => p.id),
        rawResults: Object.fromEntries(runs.map((p) => [p.id, p.furthestRow])),
      }
    }
    case 'logicLocks':
      return {
        rawResults: Object.fromEntries(
          ids.map((id) => [id, computeAiSolveProfile(seed, id, undefined, 1, 'castle').score])
        ),
      }
    case 'quickTap':
    case 'quickTapSeasons':
      return vip
        ? {
            rawResults: scoreQuickTapVipAiOnly({
              seed,
              participantIds: ids,
              profiles: Object.fromEntries(players.map((p) => [p.id, p.competitionProfile])),
              mode: key === 'quickTap' ? 'race' : 'seasons',
            }),
          }
        : {}
    default: {
      const result = simulateChallengeScoreOutcome(key, players, seed)
      if (key === 'houseOfDarkness' && result?.prizeEvidence?.group !== undefined)
        return { ...result, prizeEvidence: originalFieldShare(result.prizeEvidence.group) }
      return result ?? {}
    }
  }
}
