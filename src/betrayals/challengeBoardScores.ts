import {
  advanceTurn,
  chooseAiBox,
  createInitialState,
  getCurrentPlayer,
  resolveBoxSelection,
} from '../components/GridOfLuck/gridOfLuckLogic'
import {
  createChamberState,
  rankChamberPlayers,
  simulateChamberFinish,
} from '../components/GridOfLuck/chamberGame'
import riskWheel, {
  advanceFromRoundSummary,
  initRiskWheel,
  resolveAllAiTurns,
} from '../features/riskWheel/riskWheelSlice'
import { mulberry32 } from '../store/rng'
import type { PrizeSimulationPlayer, SimulatedScoreOutcome } from './challengeScoreSimulations'

function finishGrid(players: readonly PrizeSimulationPlayer[], seed: number) {
  let state = createInitialState(
    players.map((player) => ({ ...player, isHuman: false, avatar: '' })),
    seed
  )
  const rng = mulberry32(seed)
  while (state.gamePhase !== 'finished') {
    const actor = getCurrentPlayer(state)
    if (!actor.isEliminated) {
      const box = chooseAiBox(state, actor.id, rng)
      state = resolveBoxSelection(state, actor.id, box.id, rng).state
      if (state.gamePhase === 'finished') break
    }
    state = advanceTurn(state).state
  }
  const ranked = [...state.players].sort((a, b) => b.lp - a.lp || b.support - a.support)
  return {
    rawResults: Object.fromEntries(ranked.map((player) => [player.id, player.lp])),
    rankedIds: ranked.map((player) => player.id),
  }
}

function finishWheel(players: readonly PrizeSimulationPlayer[], seed: number) {
  const ids = players.map((player) => player.id)
  let state = riskWheel(
    undefined,
    initRiskWheel({ participantIds: ids, competitionType: 'LOH', seed, humanPlayerId: null })
  )
  while (state.phase !== 'complete') {
    state = riskWheel(
      state,
      state.phase === 'round_summary' ? advanceFromRoundSummary() : resolveAllAiTurns()
    )
  }
  const rankedIds = [...state.eliminatedPlayerIds].reverse()
  if (state.winnerId) rankedIds.unshift(state.winnerId)
  // Eliminated contestants have no score in the final regulation round.
  return {
    rawResults: Object.fromEntries(ids.map((id) => [id, state.finalScores?.[id] ?? 0])),
    rankedIds,
  }
}

export function simulateBoardOutcome(
  key: string,
  players: readonly PrizeSimulationPlayer[],
  seed: number
): SimulatedScoreOutcome | undefined {
  if (!['gridOfLuck', 'mysticChamber', 'riskWheel'].includes(key)) return undefined
  if (!players.length) return { rawResults: {}, rankedIds: [] }
  if (key === 'gridOfLuck') return finishGrid(players, seed)
  if (key === 'riskWheel') return finishWheel(players, seed)
  const field = players.map((player) => ({ ...player, isHuman: false }))
  const chamber = simulateChamberFinish(createChamberState(field, seed), mulberry32(seed))
  return {
    rawResults: Object.fromEntries(chamber.players.map((player) => [player.id, player.power])),
    rankedIds: rankChamberPlayers(chamber).map((player) => player.id),
  }
}
