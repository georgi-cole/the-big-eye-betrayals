import { BETRAYALS_MAJORITY_MINORITY_GAP_PERCENT } from '../features/majorityRules/majorityRulesRules'
import { simulateMinigameAiScore } from '../ai/competition'
import { simulateColorMatchAiRoundScore } from '../components/ColorMatchComp/colorMatchUtils'
import { competitionAttemptSeed } from '../components/MinigameHost/competitionAttemptSeed'
import {
  PRESSURE_PLANK_ROUND_SECONDS,
  rankPressurePlankResults,
} from '../components/PressurePlank/pressurePlankLogic'
import { getCompetitionProfile } from '../data/houseguests'
import type {
  ChallengePrizeEvidence,
  ReactMinigameCompletion,
} from '../minigames/competitionResult'
import { getGame, supportsPlayerCount, type GameRegistryEntry } from '../minigames/registryBase'
import { simulateSocialChallengeScores } from '../minigames/socialChallenges/simulation'
import {
  abyssStandings,
  simulateAbyss,
  startAbyss,
} from '../minigames/socialChallenges/abyss/abyssRules'
import { isSocialChallengeGameKey, socialPreference } from '../minigames/socialChallenges/shared'
import { simulatePrizeOutcome } from './challengePrizeSimulations'
import { mulberry32, seededPickN } from '../store/rng'
import { challengeRelationships } from './challengeRelationships'
import { betrayalsChallengePotTarget } from './challengeExperience'
import { challengeContestantIds, type RankedScore } from './challenges'
import { CAST_SIZE, type Run } from './run'
import { FINALE_CAST_SIZE } from './seasonPhases'

const TURN_BASED_CAST_LIMIT = 8
export const HOLD_WALL_FIRST_DAY = 4

export type ChallengeGame = GameRegistryEntry & {
  play: 'solo' | 'parallel' | 'simultaneous' | 'turn-based'
  publicResults: boolean
  potTarget: number | 'placement'
  firstDay?: number
  maxCastSize?: number
  lowerScoreWins?: boolean
  potOffset?: number
}

function sharedGame(
  key: string,
  play: ChallengeGame['play'],
  potTarget: ChallengeGame['potTarget'],
  instructions?: string[],
  overrides?: Partial<
    Pick<
      ChallengeGame,
      | 'firstDay'
      | 'maxCastSize'
      | 'lowerScoreWins'
      | 'potOffset'
      | 'minPlayers'
      | 'maxPlayers'
      | 'publicResults'
    >
  >
): ChallengeGame {
  const game = getGame(key)
  if (!game) throw new Error(`Unknown Betrayals challenge: ${key}`)
  return {
    ...game,
    play,
    publicResults: play === 'simultaneous' || play === 'turn-based',
    potTarget,
    instructions: instructions ?? game.instructions,
    ...overrides,
  }
}

const rotation = [
  sharedGame('rockPaperScissors', 'turn-based', 'placement'),
  sharedGame('lastLight', 'simultaneous', 'placement'),
  sharedGame('riskWheelAbyss', 'parallel', 'placement', undefined, { publicResults: true }),
  sharedGame('gridOfLuck', 'turn-based', 1000, undefined, { maxCastSize: 6, maxPlayers: 6 }),
  sharedGame('glass_bridge_brutal', 'turn-based', 'placement', undefined, { maxCastSize: 7 }),
  sharedGame('riskWheel', 'turn-based', 1000),
  sharedGame('mysticChamber', 'turn-based', 1000),
  sharedGame('percentagePanic', 'turn-based', 900, undefined, { potOffset: 900 }),
  sharedGame('boxedOut', 'simultaneous', 2500),
  sharedGame('gatesOfTheEye', 'simultaneous', 3500),
  sharedGame('quickTap', 'solo', 300),
  sharedGame('colorMatch', 'solo', 100, [
    'Use the red, green, and blue sliders to match the target color.',
    'Submit your mix before time runs out. A timeout scores zero for that round.',
    'You can use up to two hints. Each hint takes 5% off your final average score.',
  ]),
  sharedGame(
    'majorityRules',
    'simultaneous',
    6,
    [
      'You get three hints, with one use per hint.',
      `Only answers with votes count. A single last-place group goes out if it gets over ${BETRAYALS_MAJORITY_MINORITY_GAP_PERCENT}% fewer votes than the leading answer.`,
      'When two players remain, a final dice duel decides the winner.',
    ],
    { minPlayers: 2 }
  ),
  sharedGame('cardClash', 'parallel', 3900, [
    'Race on your own memory board across four rounds, from 8 to 20 tiles.',
    'Choose one of the three tools on offer before each round.',
    'Match cards quickly and with few mistakes. The highest total across all four boards wins.',
  ]),
  sharedGame('batteryLow', 'parallel', 100, [
    'Choose a reserve battery and keep it sealed while you open the rest of the rack.',
    'Accept the Bank’s offer to lock in your charge, or keep playing. You can counteroffer once.',
    'If you play to the end, your reserve battery decides your final charge. Highest charge wins.',
  ]),
  sharedGame('quickTapSeasons', 'solo', 360),
  sharedGame('timingBar', 'parallel', 100),
  sharedGame('estimationGame', 'solo', 100),
  sharedGame('holdWall', 'simultaneous', 'placement', undefined, {
    firstDay: HOLD_WALL_FIRST_DAY,
  }),
  sharedGame('famousFigures', 'simultaneous', 600),
  sharedGame('pressurePlank', 'parallel', PRESSURE_PLANK_ROUND_SECONDS),
  sharedGame('logicLocks', 'parallel', 1000),
  sharedGame('tiltLabyrinth', 'parallel', 120_000, undefined, { lowerScoreWins: true }),
  sharedGame('threeDigitsQuiz', 'simultaneous', 5000),
  sharedGame(
    'capitalization',
    'parallel',
    900,
    [
      'The globe spins to reveal which of the three continents you will play.',
      'Answer the capital city for three countries on that continent.',
      'You have unlimited attempts, but faster first-try answers score much higher.',
      'You may skip any country for zero points.',
      'Everyone stays in the challenge through Question 9.',
      'Your scores carry across all three continents. The highest final score wins.',
    ],
    { publicResults: true }
  ),
  sharedGame('dontGoOver', 'simultaneous', 'placement'),
  sharedGame('crystal_path_shattered', 'parallel', 'placement'),
  sharedGame('trapAuction', 'simultaneous', 'placement'),
  sharedGame(
    'chainOfGreed',
    'parallel',
    'placement',
    [
      'Solo Rush gives each contestant a private chain and one minute to build a bank.',
      'Call higher, equal, or lower. Risk your whole bank before a guess to double it on a hit or lose it on a miss.',
      'The lowest three unprotected banks can be cut in each of the first two rounds. At least two guests play the third and final round.',
    ],
    { maxPlayers: 16 }
  ),
  sharedGame('houseOfDarkness', 'parallel', 'placement'),
]

const finalChallenge = sharedGame('chainOfGreed', 'turn-based', 2000, [
  'All five guests play one Shared Chain round for the season pot.',
  'Take turns calling Higher, Equal, or Lower. Bank the chain to secure what you have built.',
  'When time runs out, the team bank goes into the season pot and every guest advances to the Dark Forest.',
])

const sweepChallenge = sharedGame('quickTap', 'solo', 300, [
  ...(getGame('quickTap')?.instructions ?? []),
  'The top five go to the fire. Every Loyal who survived the sweep shares the pot.',
])

export function eligibleChallengeGames(run: Run): ChallengeGame[] {
  const fieldSize = challengeContestantIds(run).length
  if (!fieldSize) return []
  if (run.phase === 'final-challenge')
    return [run.loyalSweep && fieldSize > FINALE_CAST_SIZE ? sweepChallenge : finalChallenge]
  const castSize = run.seats.filter(({ exit }) => !exit).length
  return rotation.filter(
    (game) =>
      supportsPlayerCount(game, fieldSize) &&
      run.day >= (game.firstDay ?? 1) &&
      castSize <= (game.maxCastSize ?? Infinity) &&
      (game.play !== 'turn-based' || (castSize <= TURN_BASED_CAST_LIMIT && fieldSize >= 2))
  )
}

export function challengeGame(run: Run, overrideKey?: string): ChallengeGame | undefined {
  const eligible = eligibleChallengeGames(run)
  if (!eligible.length) return undefined
  if (overrideKey && (run.phase === 'immunity' || run.phase === 'safety')) {
    const override = eligible.find(({ key }) => key === overrideKey)
    if (override) return override
  }
  const castSize = run.seats.filter(({ exit }) => !exit).length
  const history = run.challengeHistory ?? []
  if (
    run.day === 1 &&
    (castSize === CAST_SIZE ||
      (castSize === CAST_SIZE - 1 && run.firstSeasonOpening?.hallMurder === 'revealed'))
  ) {
    const opening =
      run.phase === 'immunity' ? 'majorityRules' : run.phase === 'safety' ? 'quickTap' : undefined
    const game = eligible.find(({ key }) => key === opening && !history.includes(key))
    if (game) return game
  }

  const preferred = eligible.filter(({ publicResults }) =>
    run.phase === 'immunity' ? publicResults : run.phase !== 'safety' || !publicResults
  )
  const unplayedPreferred = preferred.filter(({ key }) => !history.includes(key))
  const unplayed = unplayedPreferred.length
    ? unplayedPreferred
    : eligible.filter(({ key }) => !history.includes(key))
  if (unplayed.length === 0) {
    return (preferred.length ? preferred : eligible).reduce((next, game) =>
      history.indexOf(game.key) < history.indexOf(next.key) ? game : next
    )
  }

  // Give games with a narrow late-season window a chance before the end vote.
  const castLimit = (game: ChallengeGame) =>
    Math.min(
      game.maxCastSize ?? Infinity,
      game.maxPlayers ?? Infinity,
      game.play === 'turn-based' ? TURN_BASED_CAST_LIMIT : Infinity
    )
  const tightestLimit = Math.min(...unplayed.map(castLimit))
  const candidates = unplayed.filter((game) => castLimit(game) === tightestLimit)
  return candidates[Math.floor(mulberry32(challengeSeed(run))() * candidates.length)]
}

export function challengeSeed(run: Run): number {
  return (run.publicSeed ^ Math.imul(run.day, 1193) ^ Math.imul(run.revision, 71)) >>> 0 || 1
}

export function challengePlayers(
  run: Run,
  game: ChallengeGame,
  anonymousName = (alias: number) => `Guest ${alias}`,
  attempt = 0
) {
  const field = challengeContestantIds(run)
  const baseSeed = challengeSeed(run)
  const seed = competitionAttemptSeed(baseSeed, attempt)
  const seats = new Map(run.seats.map((seat) => [seat.id, seat]))
  const blind = run.phase === 'safety' && !game.publicResults
  const order = blind ? seededPickN(mulberry32(baseSeed), field, field.length) : field
  return order.map((contestantId, index) => {
    const seat = seats.get(contestantId)!
    const isHuman = contestantId === run.humanId
    const alias = blind && !isHuman ? index + 1 : null
    const competitionProfile = getCompetitionProfile(contestantId)
    const precomputedScore = isHuman
      ? 0
      : game.key === 'colorMatch'
        ? Array.from({ length: 5 }, (_, round) =>
            simulateColorMatchAiRoundScore(
              {
                id: contestantId,
                participantIndex: index,
                precomputedScore: competitionProfile.precision,
              },
              round + 1,
              seed
            )
          ).reduce((sum, points) => sum + points, 0) / 5
        : simulateMinigameAiScore({
            gameKey: game.key,
            seed,
            playerId: contestantId,
            participantIndex: index,
            profile: competitionProfile,
            quickTapMultiTouch: game.key === 'quickTap',
            timeLimitMs: game.lowerScoreWins ? 120_000 : game.timeLimitMs,
          })
    return {
      contestantId,
      id: alias === null ? contestantId : `safety-guest-${alias}`,
      name: alias === null ? seat.name : anonymousName(alias),
      avatar: alias === null ? seat.portrait : undefined,
      isHuman,
      competitionProfile,
      precomputedScore,
      previousPR: null,
    }
  })
}

// Scoring and settlement share the same seeded field outcome when nobody plays the round.
const simulatedByRun = new WeakMap<Run, Map<string, ReturnType<typeof simulatePrizeOutcome>>>()

function offlineOutcome(run: Run, game: ChallengeGame, vip = false, attempt = 0) {
  const entries = simulatedByRun.get(run) ?? new Map()
  const key = game.key + ':' + attempt + (vip ? ':vip' : '')
  if (!entries.has(key)) {
    const players = challengePlayers(run, game, undefined, attempt)
    const field = players.filter((p) => !p.isHuman)
    const social = {
      relationships: challengeRelationships(
        run,
        field.map((p) => p.id)
      ),
    }
    entries.set(
      key,
      simulatePrizeOutcome(
        game.key,
        field,
        competitionAttemptSeed(challengeSeed(run), attempt),
        (from, to) => socialPreference(social, from, to),
        run.phase === 'final-challenge',
        vip,
        players.length - field.length
      )
    )
    simulatedByRun.set(run, entries)
  }
  return entries.get(key) as ReturnType<typeof simulatePrizeOutcome>
}

export function collectChallengePrizeEvidence(
  run: Run,
  game: ChallengeGame,
  completion?: ReactMinigameCompletion,
  vip = false
): ChallengePrizeEvidence {
  const isVip =
    completion?.prizeEvidence?.vip ?? (completion?.betrayalsQuickTapVariant !== undefined || vip)
  const evidence = completion
    ? completion.prizeEvidence
    : offlineOutcome(run, game, isVip).prizeEvidence
  return { ...evidence, vip: isVip }
}

export function simulateSharedChainBank(run: Run, game: ChallengeGame) {
  return offlineOutcome(run, game).sharedBank ?? 0
}

export function scoreField(
  run: Run,
  game: ChallengeGame,
  human?: { score: number; tieBreak?: number; completion?: ReactMinigameCompletion },
  vip = false
): RankedScore[] {
  const completion = human?.completion
  const attempt = completion?.betrayalsChallengeAttempt ?? 0
  const players = challengePlayers(run, game, undefined, attempt)
  const offline =
    run.prizeRulesVersion === 2 &&
    (!human || (!completion?.rawResults && game.key === 'estimationGame'))
      ? offlineOutcome(run, game, vip, attempt)
      : undefined
  const potTarget = betrayalsChallengePotTarget(game, completion)
  if (
    run.prizeRulesVersion !== 2 &&
    !human &&
    (isSocialChallengeGameKey(game.key) || game.key === 'riskWheelAbyss')
  ) {
    const ids = players.filter(({ isHuman }) => !isHuman).map(({ id }) => id)
    const social = { relationships: challengeRelationships(run, ids) }
    const seed = challengeSeed(run)
    const simulated =
      game.key === 'riskWheelAbyss'
        ? Object.fromEntries(
            abyssStandings(
              simulateAbyss(startAbyss(ids, seed), (from, to) => socialPreference(social, from, to))
            ).map((id, index) => [id, (ids.length - index) * 100])
          )
        : simulateSocialChallengeScores(game.key, ids, seed, social)
    return players.map(({ contestantId, id, isHuman }) => {
      const score = simulated?.[id] ?? 0
      return {
        contestantId,
        score,
        potContribution: score / (players.length * 100),
        forfeited: isHuman,
      }
    })
  }
  const pressurePlankRanking =
    game.key === 'pressurePlank'
      ? rankPressurePlankResults(
          players.map(({ id }) => id),
          Object.fromEntries(
            players.map(({ id, isHuman, precomputedScore }) => [
              id,
              completion?.rawResults?.[id] ?? (isHuman ? (human?.score ?? 0) : precomputedScore),
            ])
          ),
          competitionAttemptSeed(challengeSeed(run), attempt),
          { reportedOrder: completion?.authoritativeRankedIds }
        )
      : undefined
  const pressurePlankTimes = new Map(
    pressurePlankRanking?.map(({ playerId, survivalSeconds }) => [playerId, survivalSeconds])
  )
  const report = pressurePlankRanking?.map(({ playerId }) => playerId) ?? [
    completion?.authoritativeWinnerId,
    ...(completion?.authoritativeRankedIds ?? offline?.rankedIds ?? []),
  ]
  const field = new Set(players.map(({ id }) => id))
  const placed = new Map(
    [...new Set(report)]
      .filter((id): id is string => typeof id === 'string' && field.has(id))
      .map((id, index) => [id, index + 1])
  )
  return players.map(({ id, contestantId, isHuman, precomputedScore }) => {
    const raw =
      pressurePlankTimes.get(id) ??
      completion?.rawResults?.[id] ??
      offline?.rawResults?.[id] ??
      (run.prizeRulesVersion === 2 && game.key === 'riskWheel' && completion?.rawResults
        ? 0
        : undefined)
    const placement =
      placed.get(id) ?? (id === completion?.authoritativeLastPlaceId ? players.length : undefined)
    const placementPoints = placement === undefined ? undefined : players.length + 1 - placement
    const score =
      typeof raw === 'number' && Number.isFinite(raw)
        ? raw
        : ((game.potTarget === 'placement' ? placementPoints : undefined) ??
          (isHuman ? (human?.score ?? 0) : precomputedScore))
    const fraction =
      potTarget === 'placement'
        ? placementPoints === undefined
          ? score / 100
          : placementPoints / players.length
        : game.lowerScoreWins
          ? 1 - score / potTarget
          : (score + (completion ? (game.potOffset ?? 0) : 0)) /
            (game.potOffset && !completion ? 100 : potTarget)
    return {
      contestantId,
      score,
      rankScore: game.lowerScoreWins ? -score : undefined,
      tieBreak: isHuman ? human?.tieBreak : undefined,
      placement,
      potContribution: Math.max(0, Math.min(1, fraction)),
      forfeited: isHuman && !human,
    }
  })
}
