import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import { configureStore } from '@reduxjs/toolkit'
import { lazy, useContext, useRef, useState } from 'react'
import { Provider } from 'react-redux'
import { competitionAttemptSeed } from '../components/MinigameHost/competitionAttemptSeed'
import { MinigameReadyCountdown } from '../components/MinigameHost/MinigameReadyCountdown'
import { rankTiltLabyrinthResults } from '../components/TiltLabyrinthComp/tiltLabyrinthCollision'
import cwgo from '../features/cwgo/cwgoCompetitionSlice'
import famousFigures from '../features/famousFigures/famousFiguresSlice'
import glassBridge from '../features/glassBridge/glassBridgeSlice'
import houseOfCards from '../features/houseOfCards/houseOfCardsSlice'
import holdTheWall from '../features/holdTheWall/holdTheWallSlice'
import majorityRules from '../features/majorityRules/majorityRulesSlice'
import riskWheel from '../features/riskWheel/riskWheelSlice'
import tiltLabyrinth from '../features/tiltLabyrinth/tiltLabyrinthSlice'
import type { CompetitionResult, ReactMinigameCompletion } from '../minigames/competitionResult'
import { CompetitionResultContext, HostResultsContext } from '../minigames/competitionResultContext'
import reactComponents from '../minigames/reactComponents'
import { isSocialChallengeGameKey } from '../minigames/socialChallenges/shared'
import {
  flushDurablePersistence,
  removeDurableItem,
  setDurableItem,
} from '../store/durablePersistence'
import { BetrayalsRewardActions } from './BetrayalsRewardActions'
import { challengeRelationships } from './challengeRelationships'
import { BetrayalsChallengeAccessContext } from './challengeAccessContext'
import { betrayalsChallengeExperience } from './challengeExperience'
import { type ChallengeGame, challengePlayers, challengeSeed } from './challengeRotation'
import { cwgoPrizeEvidence, bridgePrizeEvidence } from './challengePrizeSimulations'
import {
  canReverseChallenge,
  challengeRewindKey,
  readChallengeRewind,
  type ChallengeRewind,
} from './challengeRewind'
import type { Run } from './run'

const QuickTap = lazy(() => import('../components/QuickTapRace/QuickTapRace'))
const QuickTapClassic = lazy(() => import('../minigames/quickTapRace/QuickTapRaceCanvasGame'))
const ColorMatch = lazy(() => import('../components/ColorMatchComp/ColorMatchComp'))
const MajorityRules = lazy(() => import('../components/MajorityRulesComp/MajorityRulesComp'))
const DeckOfLight = lazy(() => import('../components/HouseOfCardsComp/HouseOfCardsComp'))
const RiskWheel = lazy(() => import('../components/RiskWheelComp/RiskWheelComp'))
const DontGoOver = lazy(() => import('../components/ClosestWithoutGoingOverComp'))
const HoldTheWall = lazy(() => import('../components/HoldTheWallComp/HoldTheWallComp'))
const FamousFigures = lazy(() => import('../components/FamousFiguresComp/FamousFiguresComp'))
const PercentagePanic = lazy(() => import('../components/PercentagePanic/PercentagePanic'))
const TiltLabyrinth = lazy(() => import('../components/TiltLabyrinthComp/TiltLabyrinthComp'))
const VaultCracker = lazy(() => import('../minigames/vaultCracker/VaultCrackerCanvasGame'))
const CrystalPath = lazy(() => import('../components/GlassBridgeComp/GlassBridgeComp'))
const CrystalPathInfinity = lazy(
  () => import('../minigames/crystalPathShattered/CrystalPathShatteredGame')
)
const TrapAuction = lazy(() => import('../components/TrapAuction/TrapAuction'))
const ChainOfGreed = lazy(() => import('../components/ChainOfGreed/ChainOfGreed'))
const DeckOfDarkness = lazy(() => import('../components/HouseOfDarknessComp/HouseOfDarknessComp'))

type Props = {
  run: Run
  game: ChallengeGame
  premiumGames?: boolean
  previewRewardedAd?: boolean
  onFinish: (
    score?: number,
    tieBreak?: number,
    completion?: ReactMinigameCompletion
  ) => Promise<boolean>
}

export default function BetrayalsChallengeGame(props: Props) {
  const { run, game, onFinish } = props
  const { t } = useBetrayalsLanguage()
  const storageKey = challengeRewindKey(run, game)
  const [rewind, setRewind] = useState(() => readChallengeRewind(storageKey))
  const [replayStartedHere, setReplayStartedHere] = useState(false)
  const interrupted = rewind?.status === 'playing' && !replayStartedHere
  const attempt = replayStartedHere ? 1 : 0
  const activeAttempt = useRef<number | null>(rewind ? null : 0)

  async function saveResult(
    score?: number,
    tieBreak?: number,
    completion?: ReactMinigameCompletion
  ) {
    const saved = await onFinish(score, tieBreak, completion)
    if (saved && rewind) removeDurableItem(storageKey)
    return saved
  }

  const finish: Props['onFinish'] = (score, tieBreak, completion) => {
    if (activeAttempt.current !== attempt) return Promise.resolve(false)
    if (attempt === 0 && score !== undefined) {
      const result = { score, tieBreak, completion }
      if (canReverseChallenge(run, game, result)) {
        activeAttempt.current = null
        const checkpoint: ChallengeRewind = { status: 'offered', result }
        setDurableItem(storageKey, JSON.stringify(checkpoint))
        setRewind(checkpoint)
        return Promise.resolve(true)
      }
    }
    const receipt: ReactMinigameCompletion | undefined =
      attempt === 1 ? { ...completion, betrayalsChallengeAttempt: attempt } : completion
    return saveResult(score, tieBreak, receipt)
  }

  if (rewind && (rewind.status === 'offered' || interrupted)) {
    const { score, tieBreak, completion } = rewind.result
    return (
      <BetrayalsRewardActions
        rewindTarget="challenge"
        previewRewardedAd={props.previewRewardedAd}
        interrupted={interrupted}
        onClaim={async () => {
          const checkpoint: ChallengeRewind = { ...rewind, status: 'ready' }
          if (!setDurableItem(storageKey, JSON.stringify(checkpoint))) return false
          if (!(await flushDurablePersistence())) {
            setDurableItem(storageKey, JSON.stringify(rewind))
            return false
          }
          setRewind(checkpoint)
          return true
        }}
        onLeave={async () =>
          (await saveResult(score, tieBreak, completion))
            ? undefined
            : 'Could not save your challenge result. Please try again.'
        }
      />
    )
  }

  if (rewind?.status === 'ready') {
    return (
      <div className="betrayals-challenge-ready">
        <MinigameReadyCountdown
          title={t(game.title)}
          onComplete={async () => {
            const checkpoint: ChallengeRewind = { ...rewind, status: 'playing' }
            if (
              setDurableItem(storageKey, JSON.stringify(checkpoint)) &&
              (await flushDurablePersistence())
            ) {
              activeAttempt.current = 1
              setReplayStartedHere(true)
            }
            setRewind(checkpoint)
          }}
        />
      </div>
    )
  }

  return <ChallengeAttempt {...props} key={attempt} attempt={attempt} onFinish={finish} />
}

function ChallengeAttempt({
  run,
  game,
  premiumGames = false,
  attempt,
  onFinish,
}: Props & { attempt: number }) {
  const { t, castName } = useBetrayalsLanguage()
  const committedAccess = useContext(BetrayalsChallengeAccessContext)
  const [experience] = useState(() =>
    betrayalsChallengeExperience(game, committedAccess ?? premiumGames)
  )
  const [participants] = useState(() =>
    challengePlayers(run, game, (alias) => t('Guest {alias}', { alias }), attempt).map((player) => {
      if (game.reactComponentKey === 'GatesOfTheEye') return player
      const name = castName(player.id, player.name)
      return name === player.name ? player : { ...player, name, rankingName: player.name }
    })
  )
  const [savingResults, setSavingResults] = useState(false)
  const pendingResult = useRef<Promise<boolean> | null>(null)
  const [participantIds] = useState(() => participants.map(({ id }) => id))
  const [store] = useState(() => {
    const gameState = {
      players: participants.map(({ id, name, avatar, isHuman, competitionProfile }) => ({
        id,
        name,
        avatar,
        isUser: isHuman,
        competitionProfile,
      })),
    }
    return configureStore({
      reducer: {
        game: () => gameState,
        social: () => ({ relationships: {} }),
        cwgo,
        famousFigures,
        glassBridge,
        holdTheWall,
        houseOfCards,
        majorityRules,
        riskWheel,
        tiltLabyrinth,
      },
    })
  })
  const [seed] = useState(() => competitionAttemptSeed(challengeSeed(run), attempt))
  const field = { participantIds, participants, seed }
  const usesSocialChoices = isSocialChallengeGameKey(game.key) || game.key === 'riskWheelAbyss'
  const prizeType: 'LOH' | 'POS' = run.phase === 'safety' ? 'POS' : 'LOH'
  const competitionTitle =
    run.phase === 'safety'
      ? 'Night Shield'
      : run.phase === 'immunity'
        ? 'Immunity'
        : 'Final Challenge'

  function finishScore(score?: number, tieBreak?: number, completion?: ReactMinigameCompletion) {
    return onFinish(
      score,
      tieBreak,
      score !== undefined && (game.key === 'quickTap' || game.key === 'quickTapSeasons')
        ? {
            ...completion,
            betrayalsQuickTapVariant: experience.quickTapVariant,
            prizeEvidence: {
              ...completion?.prizeEvidence,
              vip: Boolean(experience.quickTapVariant),
            },
          }
        : completion
    )
  }

  function finishField(completion?: ReactMinigameCompletion, score?: number) {
    if (game.reactComponentKey === 'GlassBridge') {
      const { placements, progress, rowsCount } = store.getState().glassBridge
      completion = {
        ...completion,
        prizeEvidence: bridgePrizeEvidence(rowsCount, Object.values(progress)),
        authoritativeRankedIds: placements,
        rawResults: Object.fromEntries(
          placements.map((id) => [id, progress[id]?.furthestRowReached ?? 0])
        ),
      }
    } else if (game.reactComponentKey === 'ClosestWithoutGoingOver') {
      const { aliveIds, eliminationOrder } = store.getState().cwgo
      completion = {
        ...completion,
        prizeEvidence: cwgoPrizeEvidence(store.getState().cwgo.revealResults),
        authoritativeRankedIds: [...aliveIds, ...[...eliminationOrder].reverse()],
      }
    }
    return finishScore(
      completion?.rawResults?.[run.humanId] ?? completion?.rawValue ?? score ?? 0,
      completion?.tiebreakerMs,
      completion
    )
  }

  function collectSafetyResult(result: CompetitionResult) {
    if (!pendingResult.current) {
      setSavingResults(true)
      pendingResult.current = result.partial
        ? onFinish()
        : finishField(result.completion, result.rawValue)
    }
    return pendingResult.current
  }

  if (savingResults) return <p role="status">{t('Saving challenge results.')}</p>

  const hosted = {
    ...field,
    prizeType,
    onComplete: (completion?: ReactMinigameCompletion) => void finishField(completion),
  }
  let minigame
  switch (game.reactComponentKey) {
    case 'QuickTapRace':
      minigame = experience.quickTapVariant ? (
        <QuickTap {...field} autoStart vipQuickTap onFinish={finishScore} />
      ) : (
        <QuickTapClassic {...field} autoStart onFinish={finishScore} />
      )
      break
    case 'ColorMatch':
      minigame = <ColorMatch seed={seed} onFinish={onFinish} />
      break
    case 'MajorityRules':
      minigame = (
        <MajorityRules
          {...field}
          prizeType={prizeType}
          premiumPresentation={experience.premiumPresentation}
          betrayalsRules
          onComplete={hosted.onComplete}
        />
      )
      break
    case 'HouseOfCards':
      minigame = (
        <DeckOfLight
          {...field}
          prizeType={prizeType}
          premiumPresentation={experience.premiumPresentation}
          parallelBoards
          onComplete={hosted.onComplete}
        />
      )
      break
    case 'RiskWheel':
      minigame = <RiskWheel {...hosted} premiumPresentation={experience.premiumPresentation} />
      break
    case 'HoldTheWall':
      minigame = (
        <HoldTheWall
          {...hosted}
          competitionTitle={run.phase === 'immunity' ? 'Full Immunity' : competitionTitle}
        />
      )
      break
    case 'FamousFigures':
      minigame = <FamousFigures {...hosted} avoidRecentFigures={false} />
      break
    case 'PercentagePanic':
      minigame = <PercentagePanic {...hosted} />
      break
    case 'CodeBreaker':
      minigame = (
        <VaultCracker
          {...field}
          prizeType={prizeType}
          reportStandings
          aiDifficulty="castle"
          onFinish={onFinish}
        />
      )
      break
    case 'TiltLabyrinth':
      minigame = (
        <TiltLabyrinth
          {...hosted}
          onComplete={(result) => {
            const { finalScores, runDetails } = store.getState().tiltLabyrinth
            const ranked = rankTiltLabyrinthResults(
              Object.entries(finalScores).map(([id, adjustedTimeMs]) => ({
                id,
                adjustedTimeMs,
                rawTimeMs: runDetails[id]?.rawTimeMs ?? adjustedTimeMs,
                hazardHits: runDetails[id]?.hazardHits ?? 0,
              }))
            )
            void finishField({
              ...result,
              rawResults: finalScores,
              authoritativeRankedIds: ranked.map(({ id }) => id),
            })
          }}
        />
      )
      break
    case 'ClosestWithoutGoingOver':
      minigame = <DontGoOver {...hosted} competitionTitle={competitionTitle} />
      break
    case 'GlassBridge':
      minigame = <CrystalPath {...hosted} premium={experience.premiumPresentation} />
      break
    case 'CrystalPathShattered':
      minigame = (
        <CrystalPathInfinity
          {...hosted}
          premium={experience.premiumPresentation}
          competitionTitle={competitionTitle}
        />
      )
      break
    case 'TrapAuction':
      minigame = (
        <TrapAuction
          {...hosted}
          autoStart
          competitionTitle={competitionTitle}
          currency={{ singular: 'token', plural: 'tokens', symbol: '◆' }}
        />
      )
      break
    case 'ChainOfGreed':
      minigame = (
        <ChainOfGreed
          {...field}
          premiumPresentation={experience.premiumPresentation}
          soloRushOnly={run.phase !== 'final-challenge'}
          finaleTeamRound={run.phase === 'final-challenge'}
          onFinish={onFinish}
        />
      )
      break
    case 'HouseOfDarkness':
      minigame = (
        <DeckOfDarkness
          {...field}
          premiumPresentation={experience.premiumPresentation}
          aiDifficulty="competitive"
          reportLifespan
          onFinish={onFinish}
        />
      )
      break
    case 'Capitalization': {
      const Capitalization = reactComponents.Capitalization
      minigame = <Capitalization {...field} context="challenge" onFinish={onFinish} />
      break
    }
    default: {
      if (!game.reactComponentKey || !reactComponents[game.reactComponentKey]) {
        throw new Error(`Missing Betrayals minigame: ${game.key}`)
      }
      const Minigame = reactComponents[game.reactComponentKey]
      minigame = (
        <Minigame
          {...field}
          autoStart
          premiumPresentation={experience.premiumPresentation}
          vipQuickTap={Boolean(experience.quickTapVariant)}
          voteEffectsEnabled={false}
          betrayalsPrizeRulesVersion={run.prizeRulesVersion}
          relationships={
            usesSocialChoices ? challengeRelationships(run, participantIds) : undefined
          }
          challengeArtwork={usesSocialChoices ? 'betrayals' : undefined}
          onFinish={finishScore}
        />
      )
      break
    }
  }

  return (
    <Provider store={store}>
      {run.phase === 'safety' ? (
        <HostResultsContext.Provider value>
          <CompetitionResultContext.Provider value={collectSafetyResult}>
            {minigame}
          </CompetitionResultContext.Provider>
        </HostResultsContext.Provider>
      ) : (
        minigame
      )}
    </Provider>
  )
}
