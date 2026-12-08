import { useBetrayalsLanguage } from '../../betrayals/localization/useBetrayalsLanguage'
import { useSeasonAiCapability } from '../../ai/competition/SeasonAiContext'
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  CompetitionResultContext,
  useCompetitionResultCheckpoint,
} from '../../minigames/competitionResultContext'
import type { GenericMinigameProps } from '../../minigames/reactComponents'
import { isEmoji, resolveAvatarCandidates } from '../../utils/avatar'
import { resolvePresentationAvatar } from '../../utils/presentationAvatar'
import { cryptoSeed } from '../../features/riskWheel/cryptoSpin'
import { mulberry32 } from '../../store/rng'
import { store } from '../../store/store'
import { updateRelationship } from '../../social/socialSlice'
import GameBackButton from '../ui/GameBackButton/GameBackButton'
import {
  CHAMBER_ROUNDS,
  CHAMBER_FORBIDDEN_OPENINGS,
  chooseChamberAiAction,
  chooseChamberExecutionTarget,
  createChamberState,
  getChamberActionInfo,
  getChamberActionNeedsTarget,
  getChamberActionTitle,
  getChamberActor,
  getChamberTargetPlayers,
  getChamberRelationshipLabel,
  getChamberRound,
  getEffectiveChamberAction,
  isChamberFinished,
  resolveChamberAction,
  resolveChamberBoxTarget,
  skipEliminatedTurn,
  type ChamberAction,
  type ChamberPlayer,
  type ChamberState,
} from './chamberGame'
import './GridOfLuck.css'

function ChamberAvatar({ player }: { player: Pick<ChamberPlayer, 'id' | 'name' | 'avatar'> }) {
  const candidates = resolveAvatarCandidates({ ...player, avatar: player.avatar ?? '' }).map(
    resolvePresentationAvatar
  )
  const [candidateIdx, setCandidateIdx] = useState(0)
  const [showFallback, setShowFallback] = useState(false)

  if (showFallback) {
    return (
      <span className="grid-of-luck__avatar-fallback" aria-hidden="true">
        {isEmoji(player.avatar ?? '') ? player.avatar : player.name.charAt(0).toUpperCase()}
      </span>
    )
  }

  return (
    <img
      className="grid-of-luck__avatar"
      src={candidates[candidateIdx] ?? ''}
      alt={player.name}
      onError={() => {
        if (candidateIdx < candidates.length - 1) {
          setCandidateIdx((index) => index + 1)
          return
        }
        setShowFallback(true)
      }}
    />
  )
}
type ChamberView =
  | 'choice'
  | 'target'
  | 'confirm'
  | 'activation'
  | 'box-reveal'
  | 'box-target'
  | 'result'
  | 'round-break'
  | 'eliminated-choice'
  | 'finished'

const DEFAULT_CHAMBER_PARTICIPANTS = [
  { id: 'human', name: 'You', isHuman: true, avatar: '🜂' },
  { id: 'ai-1', name: 'Nyx', isHuman: false, avatar: '🌙' },
  { id: 'ai-2', name: 'Vex', isHuman: false, avatar: '⚡' },
  { id: 'ai-3', name: 'Mara', isHuman: false, avatar: '🕯️' },
  { id: 'ai-4', name: 'Orion', isHuman: false, avatar: '☄️' },
]

const AI_CHOICE_DELAY_MS = 450
const AI_AUTO_ADVANCE_DELAY_MS = 850
const AI_POWER_ACTIVATION_DELAY_MS = 650
const AI_MANUAL_CHOICE_DELAY_MS = 1600
const AI_MANUAL_ACTIVATION_DELAY_MS = 2400
const POWER_ACTIVATION_DELAY_MS = 1800
const BOX_OPENING_DELAY_MS = 2600
const BOX_REVEAL_DELAY_MS = 1800
const BOX_IMPACT_DELAY_MS = 1900

function getActionTargetPreview(
  action: ChamberAction,
  actor: ChamberPlayer,
  target: ChamberPlayer,
  state: ChamberState
): string {
  const effect = getEffectiveChamberAction(action, state)
  const prefix = action === 'echo' ? `Echo ${getChamberActionTitle(effect).toLowerCase()}: ` : ''
  if (effect === 'share')
    return prefix + `${actor.name} and ${target.name} each gain up to 60 Power.`
  if (effect === 'siphon') {
    if (target.immune) return prefix + `${target.name}'s immunity blocks the Siphon.`
    if (target.ward) return prefix + `${target.name}'s Ward blocks the Siphon and fades.`
    return prefix + `${target.name} loses up to 80 Power; ${actor.name} gains that amount.`
  }
  if (effect === 'ward') {
    return target.ward
      ? `${target.name}'s existing Ward becomes 70 Power.`
      : `${target.name} will block one hostile power effect.`
  }
  return prefix
}

function getBoxExchangePreview(actor: ChamberPlayer, target: ChamberPlayer): string {
  if (actor.power === target.power)
    return 'Your Power totals are equal, so the exchange changes nothing.'
  const higher = actor.power > target.power ? actor : target
  const lower = actor.power > target.power ? target : actor
  const amount = Math.min(120, Math.floor(Math.abs(actor.power - target.power) / 2))
  if (higher.immune) return `${higher.name}'s immunity blocks the exchange.`
  if (higher.ward) return `${higher.name}'s Ward blocks the exchange and fades.`
  return `${higher.name} loses ${amount} Power; ${lower.name} gains the same amount.`
}

export default function MysticChamber(props: GenericMinigameProps) {
  const { t } = useBetrayalsLanguage()
  const aiCapability = useSeasonAiCapability()
  const checkpoint = useContext(CompetitionResultContext)
  const [sessionSeed] = useState(() =>
    typeof props.seed === 'number' && props.seed !== 0 ? props.seed : cryptoSeed()
  )
  const rngRef = useRef<() => number>(mulberry32(sessionSeed >>> 0))
  const participants = useMemo(() => {
    if (props.participants?.length) {
      return props.participants.slice(0, 5).map((player) => ({
        id: player.id,
        name: player.name,
        isHuman: player.isHuman,
        avatar: player.avatar,
      }))
    }
    if (props.participantIds?.length) {
      return props.participantIds.slice(0, 5).map((id, index) => ({
        id,
        name: index === 0 ? 'You' : `Player ${index + 1}`,
        isHuman: index === 0,
        avatar: undefined,
      }))
    }
    return DEFAULT_CHAMBER_PARTICIPANTS
  }, [props.participantIds, props.participants])
  const [state, setState] = useState<ChamberState>(() =>
    createChamberState(participants, sessionSeed)
  )
  const [view, setView] = useState<ChamberView>('choice')
  const [autoplay, setAutoplay] = useState(true)
  const [selectedAction, setSelectedAction] = useState<ChamberAction | null>(null)
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<{
    action: ChamberAction
    targetId?: string
  } | null>(null)
  const [pendingBoxTargetId, setPendingBoxTargetId] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [completed, setCompleted] = useState(false)

  const actor = getChamberActor(state)
  const round = getChamberRound(state)
  const totalTurns = state.players.length * CHAMBER_ROUNDS
  const humanPlayer = state.players.find((player) => player.isHuman)
  const targetablePlayers = selectedAction ? getChamberTargetPlayers(state, selectedAction) : []
  const pendingBoxActor = state.pendingBox
    ? (state.players.find((player) => player.id === state.pendingBox?.actorId) ?? null)
    : null
  const boxTargetablePlayers = pendingBoxActor
    ? state.players.filter((player) => !player.eliminated && player.id !== pendingBoxActor.id)
    : []
  const selectedTarget =
    (view === 'box-target' ? boxTargetablePlayers : targetablePlayers).find(
      (player) => player.id === selectedTargetId
    ) ?? null
  const roundLabel =
    state.lastEvent && (view === 'result' || view === 'round-break' || view === 'finished')
      ? state.lastEvent.round
      : round

  const rankedPlayers = useMemo(() => {
    const finalRoundGain = new Map<string, number>()
    state.players.forEach((player) => finalRoundGain.set(player.id, 0))
    state.events
      .filter((event) => event.round === CHAMBER_ROUNDS)
      .forEach((event) => {
        event.changes.forEach((change) => {
          finalRoundGain.set(
            change.playerId,
            (finalRoundGain.get(change.playerId) ?? 0) + change.after - change.before
          )
        })
      })
    return [...state.players].sort((left, right) => {
      if (left.id === state.winnerId) return -1
      if (right.id === state.winnerId) return 1
      if (left.eliminated !== right.eliminated) return left.eliminated ? 1 : -1
      return (
        right.power - left.power ||
        (finalRoundGain.get(right.id) ?? 0) - (finalRoundGain.get(left.id) ?? 0)
      )
    })
  }, [state.events, state.players, state.winnerId])

  const startAction = useCallback(
    (action: ChamberAction, targetId?: string) => {
      if ((view !== 'choice' && view !== 'target' && view !== 'confirm') || actor.eliminated) return
      setPendingAction({ action, targetId })
      setPendingBoxTargetId(null)
      setView('activation')
    },
    [actor.eliminated, view]
  )

  useEffect(() => {
    if (view !== 'choice' || isChamberFinished(state)) return undefined
    if (actor.eliminated) {
      const timer = window.setTimeout(() => {
        const nextState = skipEliminatedTurn(state, rngRef.current)
        setState(nextState)
        if (isChamberFinished(nextState)) setView('finished')
        else if (nextState.completedTurns % nextState.players.length === 0) setView('round-break')
      }, 280)
      return () => window.clearTimeout(timer)
    }
    if (actor.isHuman) return undefined
    const timer = window.setTimeout(
      () => {
        const choice = chooseChamberAiAction(
          state,
          props.relationships,
          rngRef.current,
          props.alliances,
          aiCapability
        )
        startAction(choice.action, choice.targetId)
      },
      autoplay ? AI_CHOICE_DELAY_MS : AI_MANUAL_CHOICE_DELAY_MS
    )
    return () => window.clearTimeout(timer)
  }, [
    actor.eliminated,
    actor.isHuman,
    props.alliances,
    props.relationships,
    state,
    startAction,
    view,
    aiCapability,
    autoplay,
  ])

  useEffect(() => {
    if (view !== 'activation') return undefined
    const isBoxImpact = Boolean(state.pendingBox)
    const isOpeningBox = pendingAction?.action === 'forbidden' && !isBoxImpact
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const delay =
      reducedMotion && (actor.isHuman || autoplay)
        ? 80
        : isBoxImpact
          ? BOX_IMPACT_DELAY_MS
          : isOpeningBox
            ? BOX_OPENING_DELAY_MS
            : actor.isHuman
              ? POWER_ACTIVATION_DELAY_MS
              : autoplay
                ? AI_POWER_ACTIVATION_DELAY_MS
                : AI_MANUAL_ACTIVATION_DELAY_MS
    const timer = window.setTimeout(() => {
      if (isBoxImpact) {
        if (!pendingBoxTargetId) {
          setView('box-target')
          return
        }
        const nextState = resolveChamberBoxTarget(state, pendingBoxTargetId, rngRef.current)
        setState(nextState)
        setPendingBoxTargetId(null)
        setPendingAction(null)
        setSelectedAction(null)
        setSelectedTargetId(null)
        setView('result')
        return
      }
      if (!pendingAction) {
        setView('choice')
        return
      }

      const nextState = resolveChamberAction(
        state,
        pendingAction.action,
        pendingAction.targetId,
        rngRef.current
      )
      if (nextState.pendingBox) {
        setState(nextState)
        setPendingAction(null)
        setSelectedAction(null)
        setSelectedTargetId(null)
        if (actor.isHuman) {
          setView('box-target')
          return
        }
        const target = chooseChamberExecutionTarget(nextState, props.relationships, props.alliances)
        if (target) {
          setPendingBoxTargetId(target.id)
          setView('box-reveal')
          return
        }
      }
      setState(nextState)
      setPendingAction(null)
      setSelectedAction(null)
      setSelectedTargetId(null)
      setView('result')
    }, delay)
    return () => window.clearTimeout(timer)
  }, [
    actor.isHuman,
    autoplay,
    pendingAction,
    pendingBoxTargetId,
    props.alliances,
    props.relationships,
    state,
    view,
  ])

  useEffect(() => {
    if (view !== 'box-reveal') return undefined
    const timer = window.setTimeout(() => setView('activation'), BOX_REVEAL_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [view])

  const advanceAfterResult = useCallback(() => {
    if (view !== 'result') return
    if (isChamberFinished(state)) {
      setHistoryOpen(false)
      setView('finished')
    } else if (humanPlayer?.eliminated) {
      setView('eliminated-choice')
    } else if (state.completedTurns % state.players.length === 0) {
      setView('round-break')
    } else {
      setView('choice')
    }
    setSelectedAction(null)
    setSelectedTargetId(null)
  }, [humanPlayer?.eliminated, state, view])

  const continueAsSpectator = useCallback(() => {
    if (isChamberFinished(state)) {
      setHistoryOpen(false)
      setView('finished')
    } else if (state.completedTurns % state.players.length === 0) setView('round-break')
    else setView('choice')
  }, [state])

  const skipToResults = useCallback(() => {
    let simulatedState = state
    let safety = simulatedState.players.length * CHAMBER_ROUNDS + 2
    while (!isChamberFinished(simulatedState) && safety > 0) {
      safety -= 1
      const currentActor = getChamberActor(simulatedState)
      if (currentActor.eliminated) {
        simulatedState = skipEliminatedTurn(simulatedState, rngRef.current)
        continue
      }
      const choice = chooseChamberAiAction(
        simulatedState,
        props.relationships,
        rngRef.current,
        props.alliances,
        aiCapability
      )
      simulatedState = resolveChamberAction(
        simulatedState,
        choice.action,
        choice.targetId,
        rngRef.current
      )
      if (simulatedState.pendingBox) {
        const target = chooseChamberExecutionTarget(
          simulatedState,
          props.relationships,
          props.alliances
        )
        if (target)
          simulatedState = resolveChamberBoxTarget(simulatedState, target.id, rngRef.current)
      }
    }
    setState(simulatedState)
    setSelectedAction(null)
    setSelectedTargetId(null)
    setHistoryOpen(false)
    setView('finished')
  }, [aiCapability, props.alliances, props.relationships, state])

  useEffect(() => {
    if (!autoplay || view !== 'result' || state.lastEvent?.actorId === humanPlayer?.id)
      return undefined
    const timer = window.setTimeout(advanceAfterResult, AI_AUTO_ADVANCE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [advanceAfterResult, autoplay, humanPlayer?.id, state.lastEvent?.actorId, view])

  const buildFinalCompletion = useCallback(() => {
    const relationshipEffects: Array<{ source: string; target: string; delta: number }> = []
    const latestHumanSocialChoice = new Map<string, 'positive' | 'negative'>()
    state.events.forEach((event) => {
      const choice = event.action === 'echo' ? event.copiedAction : event.action
      if (
        event.actorId === humanPlayer?.id &&
        event.targetId &&
        event.targetId !== humanPlayer?.id &&
        (choice === 'share' ||
          choice === 'ward' ||
          choice === 'siphon' ||
          choice === 'drain' ||
          event.action === 'forbidden')
      ) {
        latestHumanSocialChoice.set(
          event.targetId,
          choice === 'siphon' || choice === 'drain' || event.action === 'forbidden'
            ? 'negative'
            : 'positive'
        )
      }
    })
    const seasonPlayerIds = new Set(store.getState().game.players.map((player) => player.id))
    latestHumanSocialChoice.forEach((action, targetId) => {
      if (!humanPlayer || !seasonPlayerIds.has(humanPlayer.id) || !seasonPlayerIds.has(targetId))
        return
      if (action === 'negative') {
        relationshipEffects.push({ source: targetId, target: humanPlayer.id, delta: -4 })
      } else {
        relationshipEffects.push(
          { source: humanPlayer.id, target: targetId, delta: 3 },
          { source: targetId, target: humanPlayer.id, delta: 2 }
        )
      }
    })
    const winnerId = state.winnerId ?? rankedPlayers[0].id
    const rankedIds = [
      winnerId,
      ...rankedPlayers.map((player) => player.id).filter((id) => id !== winnerId),
    ]
    return {
      authoritativeWinnerId: winnerId,
      authoritativeLastPlaceId: rankedPlayers[rankedPlayers.length - 1]?.id ?? null,
      authoritativeRankedIds: rankedIds,
      rawValue: rankedPlayers[0].power,
      rawResults: Object.fromEntries(state.players.map((player) => [player.id, player.power])),
      mysticChamberRelationships: relationshipEffects,
    }
  }, [humanPlayer, rankedPlayers, state])

  useCompetitionResultCheckpoint(
    view === 'finished' && rankedPlayers[0]
      ? {
          rawValue: rankedPlayers[0].power,
          partial: false,
          completion: buildFinalCompletion(),
        }
      : null
  )

  const finishMinigame = () => {
    if (!props.onFinish || completed || !rankedPlayers[0]) return
    setCompleted(true)
    const completion = buildFinalCompletion()
    if (!checkpoint) {
      completion.mysticChamberRelationships?.forEach((effect) =>
        store.dispatch(
          updateRelationship({
            ...effect,
            actionSource: 'system',
            realityMeaningful: true,
          })
        )
      )
    }
    props.onFinish(rankedPlayers[0].power, undefined, completion)
  }

  const relationshipLabel = (player: ChamberPlayer) =>
    getChamberRelationshipLabel(props.relationships, humanPlayer?.id, player.id)
  const resultActorId = view === 'result' ? state.lastEvent?.actorId : actor.id
  const phase = roundLabel <= 2 ? 'opening' : roundLabel <= 4 ? 'midgame' : 'finale'
  const winner = state.players.find((player) => player.id === state.winnerId) ?? rankedPlayers[0]
  const lastEventMagnitude =
    state.lastEvent?.changes.reduce(
      (largest, change) => Math.max(largest, Math.abs(change.after - change.before)),
      0
    ) ?? 0
  const dramaticResult =
    view === 'result' &&
    Boolean(
      state.lastEvent &&
      (state.lastEvent.eliminatedPlayerId ||
        state.lastEvent.boxOutcome === 'execution' ||
        state.lastEvent.boxOutcome === 'backfire' ||
        state.lastEvent.boxOutcome === 'wipe' ||
        lastEventMagnitude >= 180)
    )
  const stageClass =
    view === 'activation'
      ? state.pendingBox
        ? 'is-box-impact'
        : pendingAction?.action === 'forbidden'
          ? 'is-box-opening'
          : 'is-power-casting'
      : view === 'box-target' || view === 'box-reveal'
        ? 'is-box-reveal'
        : view === 'result'
          ? `is-power-impact${dramaticResult ? ' is-dramatic-impact' : ''}`
          : ''
  const winnerReason =
    state.tieBreak?.method === 'round-gain'
      ? `The final Power score was tied, so Round ${CHAMBER_ROUNDS} gains decided it.`
      : state.tieBreak?.method === 'sigil'
        ? 'Power and final-round gains were tied, so the chamber drew unique sigils.'
        : 'The highest final Power score wins.'
  const chamberHistory = (
    <details
      className="mystic-chamber__history"
      open={historyOpen}
      onToggle={(event) => setHistoryOpen(event.currentTarget.open)}
    >
      <summary>
        {t('Chamber history')}{' '}
        <span>
          {state.events.length} {' ' + t('of') + ' '} {totalTurns} {' ' + t('actions')}
        </span>
      </summary>
      {state.events.length === 0 ? (
        <p className="mystic-chamber__empty-history">
          {t('The history will record every choice and score change.')}
        </p>
      ) : (
        <ol>
          {state.events.map((event, index) => {
            const name =
              state.players.find((player) => player.id === event.actorId)?.name ?? 'Player'
            const changes = event.changes.map((change) => {
              const player = state.players.find((entry) => entry.id === change.playerId)
              return `${player?.name ?? 'Player'} ${change.after - change.before > 0 ? '+' : ''}${change.after - change.before}`
            })
            return (
              <li key={`${event.round}-${event.actorId}-${index}`}>
                <span>R{event.round}</span>
                <span>
                  {name}: {t(event.message)}
                </span>
                <small>{changes.join(' · ') || t('No score change')}</small>
              </li>
            )
          })}
        </ol>
      )}
    </details>
  )

  return (
    <main
      className={`mystic-chamber is-${phase} ${stageClass}`}
      data-phase={phase}
      data-box-effect={state.pendingBox?.effect ?? ''}
      data-box-outcome={
        view === 'result' && state.lastEvent?.action === 'forbidden'
          ? (state.lastEvent.boxOutcome ?? '')
          : ''
      }
      data-testid="mystic-chamber"
    >
      <header className="mystic-chamber__header">
        <div>
          <p className="mystic-chamber__eyebrow">{t('A social strategy game')}</p>
          <h1>{t('Mystic Chamber')}</h1>
        </div>
        <div className="mystic-chamber__header-tools">
          <label className="mystic-chamber__autoplay">
            <input
              type="checkbox"
              checked={autoplay}
              onChange={(event) => setAutoplay(event.target.checked)}
            />
            {t('Auto-advance other turns')}
          </label>
          <span className="mystic-chamber__round">
            {t('Round') + ' '} {roundLabel} {' ' + t('of') + ' '} {CHAMBER_ROUNDS}
          </span>
        </div>
      </header>

      <section className="mystic-chamber__roster" aria-label={t('Players and Power standings')}>
        {state.players.map((player) => {
          const active = player.id === resultActorId && view !== 'finished' && !player.eliminated
          const scoreChange =
            view === 'result'
              ? state.lastEvent?.changes.find((change) => change.playerId === player.id)
              : undefined
          const scoreDelta = scoreChange ? scoreChange.after - scoreChange.before : 0
          const resolvedAction =
            state.lastEvent?.action === 'echo'
              ? state.lastEvent.copiedAction
              : state.lastEvent?.action
          const protectedByWard =
            view === 'result' &&
            state.lastEvent?.targetId === player.id &&
            resolvedAction === 'ward'
          const activatedStatus =
            view === 'result' &&
            state.lastEvent?.actorId === player.id &&
            (resolvedAction === 'double' || resolvedAction === 'immunity')
          const canChooseTarget =
            (view === 'target' && targetablePlayers.some((entry) => entry.id === player.id)) ||
            (view === 'box-target' && boxTargetablePlayers.some((entry) => entry.id === player.id))
          const relation = relationshipLabel(player)
          const effects = [
            player.ward ? 'Ward' : '',
            player.immune ? 'Veil' : '',
            player.doubleGain ? 'Primed' : '',
            player.doubleLoss ? 'Hexed' : '',
            player.eliminated ? 'Out' : '',
          ].filter(Boolean)
          return (
            <button
              className={`mystic-chamber__player${active ? ' is-active' : ''}${canChooseTarget ? ' is-targetable' : ''}${selectedTargetId === player.id ? ' is-selected' : ''}${scoreDelta > 0 ? ' is-power-gain' : scoreDelta < 0 ? ' is-power-loss' : ''}${view === 'result' && state.lastEvent?.targetId === player.id && !protectedByWard ? ' is-power-target' : ''}${protectedByWard ? ' is-power-protected' : ''}${activatedStatus ? ' is-power-activation' : ''}`}
              key={player.id}
              type="button"
              disabled={!canChooseTarget}
              onClick={() => setSelectedTargetId(player.id)}
              aria-label={`${player.name}, ${player.power} Power${player.ward ? ', Ward ready' : ''}${relation ? `, ${relation}` : ''}${active ? ', current turn' : ''}`}
            >
              <span className="mystic-chamber__avatar">
                <ChamberAvatar player={player} />
              </span>
              <span className="mystic-chamber__player-info">
                <strong>
                  {player.name === 'You'
                    ? t('You')
                    : `${player.name}${player.isHuman ? ' · You' : ''}`}
                </strong>
                <span>
                  {player.power} {' ' + t('Power')}
                </span>
                {relation && <small className={`is-${relation.toLowerCase()}`}>{relation}</small>}
                {effects.length > 0 && (
                  <small className="mystic-chamber__effects">{effects.join(' · ')}</small>
                )}
              </span>
              {player.ward && (
                <span
                  className="mystic-chamber__ward"
                  title={t('Ward blocks one hostile power effect')}
                >
                  {t('Ward')}
                </span>
              )}
              {active && <span className="mystic-chamber__active-mark">{t('Up')}</span>}
              {scoreChange && scoreDelta !== 0 && (
                <span
                  className={`mystic-chamber__power-float ${scoreDelta > 0 ? 'is-gain' : 'is-loss'}`}
                  aria-hidden="true"
                >
                  {scoreDelta > 0 ? '+' : ''}
                  {scoreDelta}
                </span>
              )}
            </button>
          )
        })}
      </section>

      <section className="mystic-chamber__play-area" aria-live="polite">
        {view === 'choice' && actor.isHuman && !actor.eliminated && (
          <div className="mystic-chamber__decision">
            <p className="mystic-chamber__eyebrow">
              {t('Your turn · Round') + ' '} {round}
            </p>
            <h2>{t('Choose a power')}</h2>
            <div className="mystic-chamber__offers">
              {state.offers.map((action) => {
                const offer = getChamberActionInfo(action, state)
                const openingsLeft = CHAMBER_FORBIDDEN_OPENINGS - state.forbiddenOpeningsUsed
                const used = action === 'forbidden' && openingsLeft <= 0
                return (
                  <button
                    className={`mystic-chamber__offer${action === 'forbidden' ? ' is-forbidden' : ''}${action === 'gamble' ? ' is-gamble' : ''}${used ? ' is-spent' : ''}`}
                    key={action}
                    type="button"
                    disabled={used}
                    onClick={() => {
                      setSelectedAction(action)
                      setView(getChamberActionNeedsTarget(action, state) ? 'target' : 'confirm')
                    }}
                  >
                    <span className="mystic-chamber__offer-symbol" aria-hidden="true">
                      {offer.symbol}
                    </span>
                    <span className="mystic-chamber__offer-copy">
                      <strong>{used ? t('Forbidden Box · opened') : t(offer.title)}</strong>
                      <span>{used ? t('Spent') : t(offer.description)}</span>
                    </span>
                    {action === 'forbidden' && (
                      <small className="mystic-chamber__offer-tag">
                        {used
                          ? t('No openings left')
                          : t('{p1} of {p2} openings left', {
                              p1: openingsLeft,
                              p2: CHAMBER_FORBIDDEN_OPENINGS,
                            })}
                      </small>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {view === 'choice' && !actor.isHuman && (
          <div className="mystic-chamber__status-card">
            <p className="mystic-chamber__eyebrow">
              {t('Round') + ' '} {round} {' ' + t('· Another contestant’s turn')}
            </p>
            <h2>
              {actor.name} {' ' + t('is weighing the offers…')}
            </h2>
            <p>{t('Their choice will appear here before the next turn.')}</p>
          </div>
        )}

        {view === 'target' && selectedAction && (
          <div className="mystic-chamber__decision">
            <p className="mystic-chamber__eyebrow">
              {t('Your turn · Round') + ' '} {round}
            </p>
            <h2>{t('Choose who receives the effect')}</h2>
            <p>
              {t(getChamberActionInfo(selectedAction, state).title)}:{' '}
              {t(getChamberActionInfo(selectedAction, state).description)}
            </p>
            <p className="mystic-chamber__hint">
              {t(
                'Select a player above to preview the result. You can change your choice before confirming.'
              )}
            </p>
            {selectedTarget && (
              <div className="mystic-chamber__preview">
                <strong>
                  {t('Preview for') + ' '} {selectedTarget.name}
                </strong>
                <span>{getActionTargetPreview(selectedAction, actor, selectedTarget, state)}</span>
              </div>
            )}
            <div className="mystic-chamber__actions">
              <GameBackButton
                label={t('Back to powers')}
                showLabel
                onClick={() => {
                  setSelectedAction(null)
                  setSelectedTargetId(null)
                  setView('choice')
                }}
              />
              <button
                type="button"
                disabled={!selectedTarget}
                onClick={() => selectedTarget && startAction(selectedAction, selectedTarget.id)}
              >
                {t('Confirm choice')}
              </button>
            </div>
          </div>
        )}

        {view === 'confirm' && selectedAction && (
          <div className="mystic-chamber__decision">
            <p className="mystic-chamber__eyebrow">
              {t('Your turn · Round') + ' '} {round}
            </p>
            <h2>
              {t('Confirm') + ' '}{' '}
              {t(getChamberActionInfo(selectedAction, state).title).toLowerCase()}?
            </h2>
            <p>{t(getChamberActionInfo(selectedAction, state).description)}</p>
            <p className="mystic-chamber__hint">
              {selectedAction === 'forbidden'
                ? t('Once opened, the box cannot be closed.')
                : t('The chamber answers as soon as you confirm.')}
            </p>
            <div className="mystic-chamber__actions">
              <button
                type="button"
                className="is-secondary"
                onClick={() => {
                  setSelectedAction(null)
                  setView('choice')
                }}
              >
                {t('Change power')}
              </button>
              <button type="button" onClick={() => startAction(selectedAction)}>
                {t('Confirm power')}
              </button>
            </div>
          </div>
        )}

        {view === 'activation' && (
          <div
            className={`mystic-chamber__activation${stageClass === 'is-box-opening' || stageClass === 'is-box-reveal' ? ' is-box' : ''}${stageClass === 'is-box-impact' ? ' is-impact' : ''}`}
            role="status"
            aria-live="assertive"
          >
            <span className="mystic-chamber__activation-orbit" aria-hidden="true">
              ✦
            </span>
            <p className="mystic-chamber__eyebrow">
              {stageClass === 'is-box-opening' || stageClass === 'is-box-impact'
                ? t('The Forbidden Box stirs')
                : t('Power awakening · {p1}', {
                    p1: pendingAction
                      ? t(getChamberActionInfo(pendingAction.action, state).title)
                      : 'Chamber power',
                  })}
            </p>
            <h2>
              {stageClass === 'is-box-impact'
                ? t('The chamber strikes')
                : stageClass === 'is-box-opening'
                  ? t('The seal is breaking')
                  : t('{p1} calls on the chamber', { p1: actor.name })}
            </h2>
            <p>
              {stageClass === 'is-box-impact'
                ? t('A force surges toward its target…')
                : stageClass === 'is-box-opening'
                  ? t('Light gathers behind the seal…')
                  : pendingAction?.targetId
                    ? t('Target: {p1}', {
                        p1:
                          state.players.find((player) => player.id === pendingAction.targetId)
                            ?.name ?? 'chosen player',
                      })
                    : t('The chamber gathers its energy…')}
            </p>
          </div>
        )}

        {view === 'box-reveal' && state.pendingBox && pendingBoxActor && (
          <div className="mystic-chamber__activation is-box" role="status" aria-live="assertive">
            <span className="mystic-chamber__activation-orbit" aria-hidden="true">
              ✦
            </span>
            <p className="mystic-chamber__eyebrow">{t('Forbidden Box · Revealed')}</p>
            <h2>
              {state.pendingBox.effect === 'execution'
                ? t('An execution seal')
                : state.pendingBox.effect === 'steal'
                  ? t('A power theft')
                  : state.pendingBox.effect === 'hex'
                    ? t('A rival hex')
                    : t('A power exchange')}
            </h2>
            <p>
              {pendingBoxActor.name} {' ' + t('sets the revealed force on')}{' '}
              {state.players.find((player) => player.id === pendingBoxTargetId)?.name ??
                t('a rival')}
              …
            </p>
          </div>
        )}

        {view === 'box-target' && state.pendingBox && pendingBoxActor && (
          <div className="mystic-chamber__decision">
            <p className="mystic-chamber__eyebrow">{t('Forbidden Box · Choose a rival')}</p>
            <h2>
              {state.pendingBox.effect === 'execution'
                ? t('The box revealed an execution')
                : state.pendingBox.effect === 'steal'
                  ? t('The box revealed a theft')
                  : state.pendingBox.effect === 'hex'
                    ? t('The box revealed a rival hex')
                    : t('The box revealed a Power exchange')}
            </h2>
            <p>{t('Choose a rival to receive the revealed effect.')}</p>
            {selectedTarget && (
              <div className="mystic-chamber__preview">
                <strong>
                  {t('Preview for') + ' '} {selectedTarget.name}
                </strong>
                <span>
                  {state.pendingBox.effect === 'execution'
                    ? selectedTarget.ward || selectedTarget.immune
                      ? t('{p1} is protected and will survive.', { p1: selectedTarget.name })
                      : t('{p1} will be eliminated.', { p1: selectedTarget.name })
                    : state.pendingBox.effect === 'steal'
                      ? selectedTarget.ward || selectedTarget.immune
                        ? t("{p1}'s protection will stop the theft.", { p1: selectedTarget.name })
                        : t('{p1} loses up to 140 Power; you gain the same amount.', {
                            p1: selectedTarget.name,
                          })
                      : state.pendingBox.effect === 'hex'
                        ? selectedTarget.immune
                          ? t("{p1}'s immunity repels the curse.", { p1: selectedTarget.name })
                          : selectedTarget.ward
                            ? t("{p1}'s Ward absorbs the curse and fades.", {
                                p1: selectedTarget.name,
                              })
                            : t('Hex {p1}; their next Power loss will be doubled.', {
                                p1: selectedTarget.name,
                              })
                        : getBoxExchangePreview(pendingBoxActor, selectedTarget)}
                </span>
              </div>
            )}
            <div className="mystic-chamber__actions">
              <button
                type="button"
                disabled={!selectedTarget}
                onClick={() => {
                  if (!selectedTarget) return
                  setPendingBoxTargetId(selectedTarget.id)
                  setView('activation')
                }}
              >
                {t('Release power')}
              </button>
            </div>
          </div>
        )}

        {view === 'result' && state.lastEvent && (
          <div className="mystic-chamber__result">
            <p className="mystic-chamber__eyebrow">
              {t('Round') + ' '} {state.lastEvent.round} ·{' '}
              {state.players.find((player) => player.id === state.lastEvent?.actorId)?.name}
              {t("'s action")}
            </p>
            <h2>
              {t(getChamberActionTitle(state.lastEvent.action, state.lastEvent.copiedAction))}
            </h2>
            <p className="mystic-chamber__result-message">{t(state.lastEvent.message)}</p>
            {state.lastEvent.changes.length > 0 && (
              <ul className="mystic-chamber__changes">
                {state.lastEvent.changes.map((change) => {
                  const player = state.players.find((entry) => entry.id === change.playerId)
                  const difference = change.after - change.before
                  return (
                    <li key={change.playerId}>
                      <strong>{player?.name}</strong>
                      <span>
                        {change.before} → {change.after} {' ' + t('Power')}
                      </span>
                      <b className={difference >= 0 ? 'is-gain' : 'is-loss'}>
                        {difference > 0 ? '+' : ''}
                        {difference}
                      </b>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="mystic-chamber__next-turn">
              {state.completedTurns < totalTurns
                ? t('Next up: {p1}', { p1: getChamberActor(state).name })
                : t('All six rounds are complete.')}
            </p>
            <button type="button" onClick={advanceAfterResult}>
              {state.completedTurns < totalTurns ? t('Continue') : t('Show final standings')}
            </button>
            {autoplay && state.lastEvent.actorId !== humanPlayer?.id && (
              <p className="mystic-chamber__autoplay-hint">
                {t('Other contestants’ turns advance automatically. Pause or continue now.')}
              </p>
            )}
          </div>
        )}

        {view === 'round-break' && (
          <div className="mystic-chamber__result">
            <p className="mystic-chamber__eyebrow">
              {t('Round') + ' '} {state.completedTurns / state.players.length} {' ' + t('complete')}
            </p>
            <h2>{t('The chamber shifts')}</h2>
            <p>{t('Check the Power standings, then continue when you’re ready.')}</p>
            <button type="button" onClick={() => setView('choice')}>
              {t('Start round') + ' '} {state.completedTurns / state.players.length + 1}
            </button>
          </div>
        )}

        {view === 'eliminated-choice' && (
          <div className="mystic-chamber__result">
            <p className="mystic-chamber__eyebrow">{t('You were eliminated')}</p>
            <h2>{t('Stay for the final rounds?')}</h2>
            <p>
              {t(
                'Your Power is now zero. You can watch the chamber finish or skip to the final standings.'
              )}
            </p>
            <div className="mystic-chamber__actions">
              <button type="button" onClick={continueAsSpectator}>
                {t('Watch the rest')}
              </button>
              <button
                type="button"
                className="is-secondary"
                data-skip-button
                onClick={skipToResults}
              >
                {t('Skip to results')}
              </button>
            </div>
          </div>
        )}

        {view === 'finished' && (
          <div className="mystic-chamber__result mystic-chamber__final">
            <p className="mystic-chamber__eyebrow">{t('Six rounds complete')}</p>
            <h2>
              {winner?.name ?? rankedPlayers[0]?.name} {' ' + t('wins the chamber')}
            </h2>
            <p>
              {winner?.power ?? 0} {' ' + t('Power ·') + ' '} {winnerReason}
            </p>
            {state.tieBreak?.method === 'sigil' && state.tieBreak.sigils && (
              <p className="mystic-chamber__sigils">
                {t('Final sigils:')}{' '}
                {state.tieBreak.sigils
                  .map(
                    (sigil) =>
                      `${state.players.find((player) => player.id === sigil.playerId)?.name} ${sigil.value}`
                  )
                  .join(' · ')}
              </p>
            )}
            <ol className="mystic-chamber__standings">
              {rankedPlayers.map((player, index) => (
                <li key={player.id}>
                  <span>{index + 1}</span>
                  <strong>
                    {player.name}
                    {player.id === state.winnerId
                      ? t(' · Winner')
                      : player.eliminated
                        ? t(' · Eliminated')
                        : ''}
                  </strong>
                  <b>
                    {player.power} {' ' + t('Power')}
                  </b>
                </li>
              ))}
            </ol>
            <button type="button" onClick={finishMinigame}>
              {t('Continue to results')}
            </button>
            {chamberHistory}
          </div>
        )}
      </section>

      {view !== 'finished' && chamberHistory}
    </main>
  )
}
