import type { RelationshipsMap } from '../../social/types'
import type { StrategicAllianceSnapshot } from '../../types'
import {
  chooseHouseOfDarknessAiCharm,
  getHouseOfDarknessAiAbility,
  simulateHouseOfDarknessAiMemory,
  type HouseOfDarknessAiDifficulty,
} from './houseOfDarknessAiBalance'
import {
  getHouseOfDarknessPairCount,
  HOUSE_OF_DARKNESS_STARTING_HEALTH,
  HOUSE_OF_DARKNESS_MAX_ROUNDS,
  HOUSE_OF_DARKNESS_MAX_CURSE_CHARGES,
  getHouseOfDarknessOmen,
  applyHouseOfDarknessMistakes,
  recoverHouseOfDarknessHealth,
  type HouseOfDarknessCharmId,
} from './houseOfDarknessUtils'
export interface ContestantState {
  id: string
  health: number
  alive: boolean
  eliminatedRound: number | null
  completedRounds: number
  totalMistakes: number
  totalDamage: number
  totalTimeMs: number
  curseCharges: number
}

export interface RoundResult {
  id: string
  startingHealth: number
  healthAfterDamage: number
  endingHealth: number
  damage: number
  recovered: number
  mistakes: number
  timeMs: number
  died: boolean
  charm: HouseOfDarknessCharmId
  curseTargetId?: string
  curseChargesAdded?: number
  blockedDamage: number
  lastChanceUsed: boolean
}

export function buildInitialContestants(ids: string[]): Record<string, ContestantState> {
  return Object.fromEntries(
    ids.map((id) => [
      id,
      {
        id,
        health: HOUSE_OF_DARKNESS_STARTING_HEALTH,
        alive: true,
        eliminatedRound: null,
        completedRounds: 0,
        totalMistakes: 0,
        totalDamage: 0,
        totalTimeMs: 0,
        curseCharges: 0,
      },
    ])
  )
}

export function rankContestants(
  states: Record<string, ContestantState>,
  participantOrder: string[]
): ContestantState[] {
  return Object.values(states).sort((first, second) => {
    if (first.alive !== second.alive) return first.alive ? -1 : 1
    if (!first.alive && !second.alive) {
      if (first.completedRounds !== second.completedRounds)
        return second.completedRounds - first.completedRounds
      if (first.eliminatedRound !== second.eliminatedRound)
        return (second.eliminatedRound ?? 0) - (first.eliminatedRound ?? 0)
      if (first.totalTimeMs !== second.totalTimeMs) return second.totalTimeMs - first.totalTimeMs
      if (first.totalMistakes !== second.totalMistakes)
        return first.totalMistakes - second.totalMistakes
      return participantOrder.indexOf(first.id) - participantOrder.indexOf(second.id)
    }
    if (first.completedRounds !== second.completedRounds)
      return second.completedRounds - first.completedRounds
    if (first.health !== second.health) return second.health - first.health
    if (first.totalDamage !== second.totalDamage) return first.totalDamage - second.totalDamage
    if (first.totalMistakes !== second.totalMistakes)
      return first.totalMistakes - second.totalMistakes
    if (first.totalTimeMs !== second.totalTimeMs) return first.totalTimeMs - second.totalTimeMs
    return participantOrder.indexOf(first.id) - participantOrder.indexOf(second.id)
  })
}

export function simulateDarknessRound(
  player: ContestantState,
  simulatedRound: number,
  leaderId: string | undefined,
  offerIds: HouseOfDarknessCharmId[],
  roundStartStates: Record<string, ContestantState>,
  sessionSeed: number,
  baseAbility: number,
  aiDifficulty: HouseOfDarknessAiDifficulty,
  relationships?: RelationshipsMap,
  alliances?: StrategicAllianceSnapshot[]
): { next: ContestantState; result: RoundResult } {
  const simulatedPairCount = getHouseOfDarknessPairCount(simulatedRound)
  const targetCandidates = Object.values(roundStartStates).filter(
    (state) =>
      state.alive &&
      state.id !== player.id &&
      state.curseCharges < HOUSE_OF_DARKNESS_MAX_CURSE_CHARGES
  )
  const selectedOmen = getHouseOfDarknessOmen(simulatedRound, sessionSeed)
  const aiAbility = getHouseOfDarknessAiAbility({
    baseAbility,
    round: simulatedRound,
    health: player.health,
    difficulty: aiDifficulty,
  })
  const choice = chooseHouseOfDarknessAiCharm({
    playerId: player.id,
    seed: sessionSeed,
    offers: offerIds,
    ability: aiAbility,
    round: simulatedRound,
    health: player.health,
    averageRecentMistakes:
      player.completedRounds > 0 ? player.totalMistakes / player.completedRounds : 1.4,
    queuedCurseCharges: player.curseCharges,
    omenDamageBonus: selectedOmen.damageBonus,
    omenFirstMistakeBonus: selectedOmen.firstMistakeBonus,
    aliveCount: Object.values(roundStartStates).filter((state) => state.alive).length,
    leaderId,
    strategicContext: { relationships, alliances },
    potentialTargets: targetCandidates.map(({ id, health, curseCharges }) => ({
      id,
      health,
      queuedCurseCharges: curseCharges,
    })),
  })
  const charm = choice.charm
  const targetId = charm === 'curse' ? choice.targetId : undefined
  const performance = simulateHouseOfDarknessAiMemory({
    playerId: player.id,
    round: simulatedRound,
    pairCount: simulatedPairCount,
    tournamentSeed: sessionSeed,
    sessionAbility: aiAbility,
    charm,
    difficulty: aiDifficulty,
    recentMistakes:
      player.completedRounds > 0 ? player.totalMistakes / player.completedRounds : undefined,
  })
  const damageResolution = applyHouseOfDarknessMistakes({
    health: player.health,
    sessionSeed,
    playerId: player.id,
    round: simulatedRound,
    mistakeStartIndex: 0,
    mistakeCount: performance.mistakes,
    damageBonus: selectedOmen.damageBonus + (charm === 'bargain' ? 3 : 0),
    firstMistakeBonus: selectedOmen.firstMistakeBonus,
    curseCharges: charm === 'cleanse' ? 0 : player.curseCharges,
    shieldBlocks: charm === 'shield' ? 2 : 0,
    lastChanceAvailable: charm === 'last-chance',
  })
  const completedBoard = damageResolution.lethalMistakeIndex === null
  const mistakesTaken =
    damageResolution.lethalMistakeIndex === null
      ? performance.mistakes
      : damageResolution.lethalMistakeIndex + 1
  const elapsedMs =
    damageResolution.lethalMistakeIndex === null
      ? performance.timeMs
      : Math.max(
          1,
          Math.round((performance.timeMs * mistakesTaken) / Math.max(1, performance.mistakes))
        )
  const endingHealth = recoverHouseOfDarknessHealth(
    damageResolution.health,
    damageResolution.damage,
    completedBoard,
    (charm === 'heal' ? 8 : charm === 'bargain' ? 14 : 0) + selectedOmen.recoveryBonus,
    !damageResolution.lastChanceUsed
  )
  const alive = completedBoard && endingHealth > 0
  const next: ContestantState = {
    ...player,
    health: endingHealth,
    alive,
    eliminatedRound: alive ? null : simulatedRound,
    completedRounds: player.completedRounds + (completedBoard ? 1 : 0),
    totalMistakes: player.totalMistakes + mistakesTaken,
    totalDamage: player.totalDamage + damageResolution.damage,
    totalTimeMs: player.totalTimeMs + elapsedMs,
    curseCharges:
      charm === 'cleanse'
        ? 0
        : Math.max(0, player.curseCharges - damageResolution.curseChargesConsumed),
  }
  return {
    next,
    result: {
      id: player.id,
      startingHealth: player.health,
      healthAfterDamage: damageResolution.health,
      endingHealth,
      damage: damageResolution.damage,
      recovered: Math.max(0, Math.round((endingHealth - damageResolution.health) * 10) / 10),
      mistakes: mistakesTaken,
      timeMs: elapsedMs,
      died: !alive,
      charm,
      curseTargetId: targetId,
      blockedDamage: damageResolution.blockedDamage,
      lastChanceUsed: damageResolution.lastChanceUsed,
    },
  }
}

export function fieldHealthFraction(states: Record<string, ContestantState>): number {
  const field = Object.values(states)
  return field.length
    ? field.reduce((total, p) => total + p.health, 0) /
        (field.length * HOUSE_OF_DARKNESS_STARTING_HEALTH)
    : 0
}

/** The last secured health persists when the competition ends before board six. */
export function darknessPrizeFraction(boards: readonly number[], finalHealth: number): number {
  let total = 0
  for (let board = 0; board < HOUSE_OF_DARKNESS_MAX_ROUNDS; board++)
    total += boards[board] ?? finalHealth
  return total / HOUSE_OF_DARKNESS_MAX_ROUNDS
}
