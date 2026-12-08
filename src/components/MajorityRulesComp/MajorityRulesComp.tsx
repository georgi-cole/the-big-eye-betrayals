import { localizeMajorityRulesQuestion } from '../../features/majorityRules/localizeMajorityRulesQuestion'
import { majorityRulesMinorityLimit } from '../../features/majorityRules/majorityRulesRules'
import { useSeasonAiCapability } from '../../ai/competition/SeasonAiContext'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useCompetitionResultCheckpoint } from '../../minigames/competitionResultContext'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useAppDispatch, useAppSelector } from '../../store/hooks'
import type { RootState } from '../../store/store'
import type { AiGameIdentity } from '../../ai/aiGameIdentity'
import type { PlayerStatus } from '../../types'
import GameBackButton from '../ui/GameBackButton/GameBackButton'
import { isEmoji, resolveAvatarCandidates } from '../../utils/avatar'
import { resolvePresentationAvatarCandidates } from '../../utils/presentationAvatar'
import { preloadImages } from '../../utils/preloadImages'
import { cryptoSeed } from '../../features/riskWheel/cryptoSpin'
import {
  advanceIntro,
  advanceReveal,
  advanceWinner,
  initMajorityRules,
  lockRound,
  rollThreeWayDuel,
  rollFinalDuel,
  setThreeWayDuelPick,
  setFinalDuelPick,
  setHumanAnswer,
  setVipExperience,
  skipLegacyRevote,
  useHint as applyMajorityRulesHint,
  type MajorityRulesCompetitionType,
} from '../../features/majorityRules/majorityRulesSlice'
import { resolveMajorityRulesOutcome } from '../../features/majorityRules/thunks'
import type { MinigameParticipant, ReactMinigameCompletion } from '../MinigameHost/MinigameHost'
import majorityRulesVipStudio from '../../assets/majority-rules-vip/studio-navy.webp'
import {
  useBetrayalsLanguage,
  type BetrayalsLanguage,
} from '../../betrayals/localization/useBetrayalsLanguage'
import './MajorityRulesComp.css'
import './MajorityRulesVip.css'

const INTRO_DELAY_MS = 5000
const AI_LOCK_DELAY_MS = 950
const AI_DUEL_DELAY_MS = 1250
const SPECTATOR_REVEAL_ADVANCE_DELAY_MS = 3000
const FAST_FORWARD_STEP_MS = 25

type SpectatorMode = 'playing' | 'pending' | 'watching' | 'skipping'

const PHASE_MOTION = {
  initial: { opacity: 0, y: 18, scale: 0.985 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.32, ease: 'easeOut' as const },
  },
  exit: {
    opacity: 0,
    y: -12,
    scale: 0.985,
    transition: { duration: 0.2, ease: 'easeIn' as const },
  },
}

interface Props {
  participantIds: string[]
  participants?: MinigameParticipant[]
  prizeType: MajorityRulesCompetitionType
  /** Explicit seed for deterministic RNG. When omitted or set to 0, a fresh crypto-random seed is generated on mount. */
  seed?: number
  /** Selects the VIP-only presentation and content variant for this session. */
  premiumPresentation?: boolean
  simultaneousFinish?: boolean
  onComplete?: (completion?: ReactMinigameCompletion) => void
}

interface DisplayPlayer {
  id: string
  name: string
  avatar: string
  status: PlayerStatus
  isHuman: boolean
}

function formatPercent(value: number) {
  return `${Math.max(0, Math.round(value))}%`
}

function formatQuotedList(items: string[], language: BetrayalsLanguage) {
  const quoted = items.map((item) => (language === 'bg' ? `„${item}“` : `“${item}”`))
  return new Intl.ListFormat(language === 'bg' ? 'bg-BG' : 'en-US').format(quoted)
}

function getInitial(name: string) {
  return name.trim().charAt(0).toUpperCase() || '?'
}

function areAnimationsDisabled() {
  return typeof document !== 'undefined' && document.body.classList.contains('no-animations')
}

function getAvatarGridRows(ids: string[], dense = false): string[][] {
  const denseLayouts: Record<number, number[]> = {
    2: [2],
    3: [1, 2],
    4: [2, 2],
    5: [3, 2],
    6: [3, 3],
    7: [4, 3],
    8: [4, 4],
    9: [3, 3, 3],
    10: [4, 3, 3],
    11: [4, 4, 3],
    12: [4, 4, 4],
  }
  const exactLayouts: Record<number, number[]> = {
    2: [2],
    3: [1, 2],
    4: [2, 2],
    6: [3, 3],
    8: [4, 4],
    9: [3, 3, 3],
    12: [4, 4, 4],
  }

  const layout = (dense ? denseLayouts : exactLayouts)[ids.length]
  if (layout) {
    const rows: string[][] = []
    let cursor = 0
    for (const size of layout) {
      rows.push(ids.slice(cursor, cursor + size))
      cursor += size
    }
    return rows
  }

  const rows: string[][] = []
  const perRow = dense ? 4 : 3
  for (let idx = 0; idx < ids.length; idx += perRow) {
    rows.push(ids.slice(idx, idx + perRow))
  }
  return rows
}

function shouldUseRosterRail(ids: string[]) {
  return ids.length >= 8
}

function MajorityRulesPortrait({
  player,
  size = 'md',
}: {
  player: DisplayPlayer
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const candidates = useMemo(
    () =>
      resolveAvatarCandidates({ id: player.id, name: player.name, avatar: player.avatar }).flatMap(
        resolvePresentationAvatarCandidates
      ),
    [player.avatar, player.id, player.name]
  )
  return (
    <MajorityRulesPortraitInner
      key={`${player.id}:${player.avatar}:${player.name}`}
      player={player}
      size={size}
      candidates={candidates}
    />
  )
}

function MajorityRulesPortraitInner({
  player,
  size,
  candidates,
}: {
  player: DisplayPlayer
  size: 'sm' | 'md' | 'lg' | 'xl'
  candidates: string[]
}) {
  const [candidateIdx, setCandidateIdx] = useState(0)
  const [showFallback, setShowFallback] = useState(false)

  const src = candidates[candidateIdx] ?? ''

  if (showFallback || !src) {
    return (
      <div
        className={`majority-rules-portrait majority-rules-portrait--${size}`}
        aria-hidden="true"
      >
        <span className="majority-rules-portrait__fallback">
          {isEmoji(player.avatar) ? player.avatar : getInitial(player.name)}
        </span>
      </div>
    )
  }

  return (
    <div className={`majority-rules-portrait majority-rules-portrait--${size}`} aria-hidden="true">
      <img
        src={src}
        alt={player.name}
        className="majority-rules-portrait__img"
        data-testid={`mr-portrait-${player.id}`}
        onError={() => {
          if (candidateIdx < candidates.length - 1) {
            setCandidateIdx((idx) => idx + 1)
          } else {
            setShowFallback(true)
          }
        }}
      />
    </div>
  )
}

function PlayerRoster({
  ids,
  getPlayer,
  selectedId,
  eliminatedIds = [],
  onSelect,
  dense = false,
  compact = false,
  badgeMode = 'you',
  pulseId,
  variant,
  wrap = false,
  minimal = false,
}: {
  ids: string[]
  getPlayer: (id: string) => DisplayPlayer
  selectedId?: string | null
  eliminatedIds?: string[]
  onSelect?: (id: string) => void
  dense?: boolean
  compact?: boolean
  badgeMode?: 'you' | 'turn'
  pulseId?: string | null
  /**
   * Optional manual override used by call sites that want the rail placement
   * even before the automatic crowded-roster fallback would kick in.
   */
  variant?: 'cards' | 'rail'
  wrap?: boolean
  minimal?: boolean
}) {
  const { t } = useBetrayalsLanguage()
  const rows = getAvatarGridRows(ids, dense)
  const eliminatedSet = new Set(eliminatedIds)
  const reducedMotion = useReducedMotion()
  const motionEnabled = !areAnimationsDisabled() && !reducedMotion
  const rosterVariant = variant ?? (shouldUseRosterRail(ids) ? 'rail' : 'cards')

  if (rosterVariant === 'rail') {
    return (
      <div
        className={[
          'majority-rules-avatar-rail',
          wrap ? 'majority-rules-avatar-rail--wrapped' : '',
          minimal ? 'majority-rules-avatar-rail--minimal' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        data-testid="mr-avatar-rail"
      >
        {ids.map((id, idx) => {
          const player = getPlayer(id)
          const isSelected = selectedId === id
          const isEliminated = eliminatedSet.has(id)
          const isHuman = player.isHuman
          const badgeText =
            badgeMode === 'turn' && pulseId === id ? t('ROLL') : isHuman ? t('YOU') : null
          const className = [
            'majority-rules-avatar-chip',
            isSelected ? 'majority-rules-avatar-chip--selected' : '',
            isHuman ? 'majority-rules-avatar-chip--human' : '',
            isEliminated ? 'majority-rules-avatar-chip--eliminated' : '',
            pulseId === id ? 'majority-rules-avatar-chip--pulse' : '',
          ]
            .filter(Boolean)
            .join(' ')
          const content = (
            <>
              <div className="majority-rules-avatar-chip__portrait">
                <MajorityRulesPortrait player={player} size="sm" />
                {badgeText && (
                  <span className="majority-rules-avatar-chip__badge">{badgeText}</span>
                )}
              </div>
              {!minimal && <span className="majority-rules-avatar-chip__name">{player.name}</span>}
            </>
          )

          const sharedMotion = motionEnabled
            ? {
                initial: { opacity: 0, y: 8 },
                animate: { opacity: 1, y: 0, transition: { duration: 0.2, delay: idx * 0.02 } },
              }
            : {}

          return onSelect ? (
            <motion.button
              key={id}
              type="button"
              className={className}
              data-testid={`mr-avatar-rail-item-${id}`}
              onClick={() => onSelect(id)}
              whileTap={motionEnabled ? { scale: 0.96 } : undefined}
              {...sharedMotion}
            >
              {content}
            </motion.button>
          ) : (
            <motion.div
              key={id}
              className={className}
              data-testid={`mr-avatar-rail-item-${id}`}
              {...sharedMotion}
            >
              {content}
            </motion.div>
          )
        })}
      </div>
    )
  }

  return (
    <div className={`majority-rules-roster ${compact ? 'majority-rules-roster--compact' : ''}`}>
      {rows.map((row, rowIdx) => (
        <div key={`mr-row-${rowIdx}`} className="majority-rules-roster__row">
          {row.map((id, tileIdx) => {
            const player = getPlayer(id)
            const isSelected = selectedId === id
            const isEliminated = eliminatedSet.has(id)
            const isHuman = player.isHuman
            const badgeText =
              badgeMode === 'turn' && pulseId === id ? 'ROLLING' : isHuman ? t('YOU') : null
            const className = [
              'majority-rules-player-card',
              compact ? 'majority-rules-player-card--compact' : '',
              isSelected ? 'majority-rules-player-card--selected' : '',
              isHuman ? 'majority-rules-player-card--human' : '',
              isEliminated ? 'majority-rules-player-card--eliminated' : '',
              pulseId === id ? 'majority-rules-player-card--pulse' : '',
            ]
              .filter(Boolean)
              .join(' ')

            const content = (
              <>
                <MajorityRulesPortrait
                  player={player}
                  size={compact ? 'sm' : pulseId === id ? 'lg' : 'md'}
                />
                <div className="majority-rules-player-card__meta">
                  <strong className="majority-rules-player-card__name">{player.name}</strong>
                  <span className="majority-rules-player-card__subline">
                    {isEliminated ? t('Out') : isHuman ? t('You are in') : t('Still alive')}
                  </span>
                </div>
                {badgeText && (
                  <span className="majority-rules-player-card__badge">{badgeText}</span>
                )}
              </>
            )

            const sharedMotion = motionEnabled
              ? {
                  initial: { opacity: 0, y: 10, scale: 0.96 },
                  animate: {
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    transition: { duration: 0.26, delay: rowIdx * 0.08 + tileIdx * 0.04 },
                  },
                }
              : {}

            return onSelect ? (
              <motion.button
                key={id}
                type="button"
                className={className}
                onClick={() => onSelect(id)}
                whileTap={motionEnabled ? { scale: 0.97 } : undefined}
                {...sharedMotion}
              >
                {content}
              </motion.button>
            ) : (
              <motion.div key={id} className={className} {...sharedMotion}>
                {content}
              </motion.div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function EliminatedContestants({
  ids,
  getPlayer,
  animated,
}: {
  ids: string[]
  getPlayer: (id: string) => DisplayPlayer
  animated: boolean
}) {
  const { t } = useBetrayalsLanguage()
  return (
    <section
      className="majority-rules-reveal-casualties"
      data-animated={animated ? 'true' : 'false'}
      aria-label={t('Eliminated players')}
    >
      <span className="majority-rules-reveal-casualties__caption">
        {t('{count} eliminated', { count: ids.length })}
      </span>
      <div className="majority-rules-reveal-casualties__row">
        {ids.map((id, index) => {
          const player = getPlayer(id)
          return (
            <figure
              key={id}
              className="majority-rules-reveal-casualty"
              style={{ '--casualty-delay': `${index * 0.08}s` } as CSSProperties}
            >
              <MajorityRulesPortrait player={player} size="sm" />
              <figcaption>{player.name}</figcaption>
            </figure>
          )
        })}
      </div>
    </section>
  )
}

export default function MajorityRulesComp({
  participantIds,
  participants,
  prizeType,
  seed,
  premiumPresentation = false,
  simultaneousFinish = false,
  onComplete,
}: Props) {
  const aiCapability = useSeasonAiCapability()
  const { language, t } = useBetrayalsLanguage()
  const dispatch = useAppDispatch()
  const game = useAppSelector((state: RootState) => state.majorityRules)
  const question = useMemo(
    () => localizeMajorityRulesQuestion(game.currentQuestion, language),
    [game.currentQuestion, language]
  )
  const gamePlayers = useAppSelector((state: RootState) => state.game.players)
  const completedRef = useRef(false)
  const [spectatorMode, setSpectatorMode] = useState<SpectatorMode>('playing')
  const [isFinalRollSuspense, setIsFinalRollSuspense] = useState(false)
  const finalRollSuspenseTimerRef = useRef<number | null>(null)
  const [initialConfig] = useState<{
    participantIds: string[]
    competitionType: MajorityRulesCompetitionType
    seed: number
    humanPlayerId: string | null
    aiIdentities: Record<string, AiGameIdentity | undefined>
    vipExperience: boolean
    simultaneousFinish: boolean
  }>(() => ({
    participantIds: [...participantIds],
    competitionType: prizeType,
    // Only forward an explicit non-zero seed (e.g. dev/test pages).
    // When seed is absent or 0, generate a fresh crypto-random seed so each
    // new hosted game session draws questions in a unique, unpredictable order.
    seed: seed !== undefined && seed !== 0 ? seed : cryptoSeed(),
    humanPlayerId: participants?.find((participant) => participant.isHuman)?.id ?? null,
    vipExperience: premiumPresentation,
    simultaneousFinish,
    aiIdentities: Object.fromEntries(
      gamePlayers
        .filter((player) => participantIds.includes(player.id) && player.aiGameIdentity)
        .map((player) => [player.id, player.aiGameIdentity])
    ),
  }))
  const reducedMotion = useReducedMotion()
  const motionEnabled = !areAnimationsDisabled() && !reducedMotion

  const triggerFinalDuelRoll = useCallback(() => {
    if (!game.vipExperience || !motionEnabled || spectatorMode === 'skipping') {
      dispatch(rollFinalDuel())
      return
    }
    if (finalRollSuspenseTimerRef.current != null) return

    setIsFinalRollSuspense(true)
    finalRollSuspenseTimerRef.current = window.setTimeout(() => {
      finalRollSuspenseTimerRef.current = null
      setIsFinalRollSuspense(false)
      dispatch(rollFinalDuel())
    }, 950)
  }, [dispatch, game.vipExperience, motionEnabled, spectatorMode])

  useEffect(() => {
    if (game.vipExperience) preloadImages([majorityRulesVipStudio], 'high')
  }, [game.vipExperience])

  useEffect(
    () => () => {
      if (finalRollSuspenseTimerRef.current != null) {
        window.clearTimeout(finalRollSuspenseTimerRef.current)
        finalRollSuspenseTimerRef.current = null
      }
    },
    []
  )

  const playerMap = useMemo<Record<string, DisplayPlayer>>(() => {
    const livePlayers = Object.fromEntries(gamePlayers.map((player) => [player.id, player]))
    const merged: Record<string, DisplayPlayer> = {}

    for (const participant of participants ?? []) {
      const livePlayer = livePlayers[participant.id]
      merged[participant.id] = {
        id: participant.id,
        name: livePlayer?.name ?? participant.name,
        avatar: livePlayer?.avatar ?? '',
        status: livePlayer?.status ?? 'active',
        isHuman: participant.isHuman || livePlayer?.isUser === true,
      }
    }

    for (const participantId of participantIds) {
      if (merged[participantId]) continue
      const livePlayer = livePlayers[participantId]
      merged[participantId] = {
        id: participantId,
        name: livePlayer?.name ?? participantId,
        avatar: livePlayer?.avatar ?? '',
        status: livePlayer?.status ?? 'active',
        isHuman: livePlayer?.isUser === true,
      }
    }

    return merged
  }, [gamePlayers, participantIds, participants])

  const getPlayer = (id: string): DisplayPlayer =>
    playerMap[id] ?? {
      id,
      name: id,
      avatar: '',
      status: 'active',
      isHuman: false,
    }

  const getName = (id: string) => getPlayer(id).name
  const humanIsEliminated = Boolean(
    game.humanPlayerId && game.eliminatedIds.includes(game.humanPlayerId)
  )

  useEffect(() => {
    if (
      humanIsEliminated &&
      spectatorMode === 'playing' &&
      game.phase !== 'winner' &&
      game.phase !== 'complete'
    ) {
      // Give the VIP player time to see the elimination before the viewing prompt.
      if (game.vipExperience && game.phase === 'reveal' && motionEnabled) {
        const timer = window.setTimeout(() => setSpectatorMode('pending'), 2200)
        return () => window.clearTimeout(timer)
      }
      setSpectatorMode('pending')
    }
  }, [game.phase, game.vipExperience, humanIsEliminated, motionEnabled, spectatorMode])

  useEffect(() => {
    dispatch(initMajorityRules({ ...initialConfig, aiCapability }))
  }, [dispatch, initialConfig, aiCapability])

  useEffect(() => {
    if (game.phase !== 'intro' || game.vipExperience === premiumPresentation) return
    dispatch(setVipExperience(premiumPresentation))
  }, [dispatch, game.phase, game.vipExperience, premiumPresentation])

  useEffect(() => {
    if (game.phase === 'question' && game.revoteNumber > 0) {
      dispatch(skipLegacyRevote())
    }
  }, [dispatch, game.phase, game.revoteNumber])

  useEffect(() => {
    if (game.phase !== 'intro') return undefined
    const timeout = window.setTimeout(() => dispatch(advanceIntro()), INTRO_DELAY_MS)
    return () => window.clearTimeout(timeout)
  }, [dispatch, game.phase])

  useEffect(() => {
    const humanIsActive = game.humanPlayerId != null && game.activeIds.includes(game.humanPlayerId)
    if (game.phase !== 'question' || humanIsActive || spectatorMode === 'pending') return undefined
    const timeout = window.setTimeout(
      () => dispatch(lockRound()),
      spectatorMode === 'skipping' ? FAST_FORWARD_STEP_MS : AI_LOCK_DELAY_MS
    )
    return () => window.clearTimeout(timeout)
  }, [dispatch, game.activeIds, game.humanPlayerId, game.phase, spectatorMode])

  useEffect(() => {
    if (game.phase !== 'final_duel_roll' || !game.finalDuel || spectatorMode === 'pending')
      return undefined
    if (game.finalDuel.currentRollerId === game.humanPlayerId) return undefined
    const timeout = window.setTimeout(
      triggerFinalDuelRoll,
      spectatorMode === 'skipping' ? FAST_FORWARD_STEP_MS : AI_DUEL_DELAY_MS
    )
    return () => window.clearTimeout(timeout)
  }, [game.finalDuel, game.humanPlayerId, game.phase, spectatorMode, triggerFinalDuelRoll])

  useEffect(() => {
    if (game.phase !== 'three_way_duel_roll' || !game.threeWayDuel || spectatorMode === 'pending')
      return undefined
    if (game.threeWayDuel.currentRollerId === game.humanPlayerId) return undefined
    const timeout = window.setTimeout(
      () => dispatch(rollThreeWayDuel()),
      spectatorMode === 'skipping' ? FAST_FORWARD_STEP_MS : AI_DUEL_DELAY_MS
    )
    return () => window.clearTimeout(timeout)
  }, [dispatch, game.humanPlayerId, game.phase, game.threeWayDuel, spectatorMode])

  useEffect(() => {
    const humanIsStillActive =
      game.humanPlayerId != null && game.activeIds.includes(game.humanPlayerId)
    if (game.phase !== 'reveal' || humanIsStillActive || spectatorMode === 'pending')
      return undefined
    const timeout = window.setTimeout(
      () => dispatch(advanceReveal()),
      spectatorMode === 'skipping' ? FAST_FORWARD_STEP_MS : SPECTATOR_REVEAL_ADVANCE_DELAY_MS
    )
    return () => window.clearTimeout(timeout)
  }, [dispatch, game.activeIds, game.humanPlayerId, game.phase, spectatorMode])

  useEffect(() => {
    if (game.phase !== 'winner' || spectatorMode !== 'skipping') return undefined
    const timeout = window.setTimeout(() => dispatch(advanceWinner()), FAST_FORWARD_STEP_MS)
    return () => window.clearTimeout(timeout)
  }, [dispatch, game.phase, spectatorMode])

  useEffect(() => {
    if (game.phase !== 'complete' || completedRef.current) return
    completedRef.current = true
    if (onComplete) {
      const ranked = game.majorityPicks
        ? [...game.activeIds, ...[...game.eliminatedIds].reverse()]
        : undefined
      onComplete({
        authoritativeWinnerId: game.winnerId,
        authoritativeLastPlaceId: game.eliminatedIds[0] ?? null,
        lastPlaceType: 'survival',
        rawValue: 1,
        ...(ranked ? { authoritativeRankedIds: ranked, rawResults: game.majorityPicks } : {}),
      })
    } else {
      dispatch(resolveMajorityRulesOutcome())
    }
  }, [
    dispatch,
    game.activeIds,
    game.eliminatedIds,
    game.majorityPicks,
    game.phase,
    game.winnerId,
    onComplete,
  ])

  useCompetitionResultCheckpoint(
    (game.phase === 'winner' || game.phase === 'complete') && game.winnerId
      ? {
          rawValue: 1,
          partial: false,
          completion: {
            authoritativeWinnerId: game.winnerId,
            authoritativeLastPlaceId: game.eliminatedIds[0] ?? null,
            lastPlaceType: 'survival',
            ...(game.majorityPicks
              ? {
                  authoritativeRankedIds: [...game.activeIds, ...[...game.eliminatedIds].reverse()],
                  rawResults: game.majorityPicks,
                }
              : {}),
          },
        }
      : null,
    { waitForEnding: true }
  )

  const activeHumanId =
    game.humanPlayerId && game.activeIds.includes(game.humanPlayerId) ? game.humanPlayerId : null
  const humanHintInventory = activeHumanId ? game.hintInventories[activeHumanId] : null
  const remainingHints = humanHintInventory
    ? 3 -
      Number(humanHintInventory.pollHintUsed) -
      Number(humanHintInventory.peekTwoUsed) -
      Number(humanHintInventory.followPlayerUsed)
    : 0
  const threeWayFinalists: string[] = game.threeWayDuel?.finalists ?? []
  const finalists: string[] = game.finalDuel?.finalists ?? []
  const selectedHumanOption = activeHumanId ? game.draftAnswers[activeHumanId] : null
  const [dismissedHintKey, setDismissedHintKey] = useState<string | null>(null)
  const activeHintKey = game.roundHintType ? `${game.roundNumber}:${game.roundHintType}` : null
  const hintOverlayVisible = Boolean(activeHintKey && dismissedHintKey !== activeHintKey)

  const activateHint = (hintType: 'pollHint' | 'peekTwo' | 'followPlayer') => {
    if (!activeHumanId) return
    setDismissedHintKey(null)
    dispatch(
      applyMajorityRulesHint({
        playerId: activeHumanId,
        hintType,
        targetId:
          hintType === 'followPlayer'
            ? (game.roundHintTargetId ?? game.activeIds.find((id) => id !== activeHumanId) ?? null)
            : undefined,
      })
    )
  }

  const renderQuestion = () => (
    <>
      <motion.div
        key="question"
        className="majority-rules-card majority-rules-card--question"
        {...(motionEnabled ? PHASE_MOTION : {})}
      >
        <div className="majority-rules-glow majority-rules-glow--question" aria-hidden="true" />
        <div className="majority-rules-livebar">
          <div className="majority-rules-badge-row">
            <span className="majority-rules-badge">
              {t('Round {round}', { round: game.roundNumber })}
            </span>
            <span className="majority-rules-badge majority-rules-badge--cool">
              {t('{count} in', { count: game.activeIds.length })}
            </span>
            {game.revoteNumber > 0 && (
              <span className="majority-rules-badge majority-rules-badge--warn">
                {t('Re-vote {round}', { round: game.revoteNumber })}
              </span>
            )}
          </div>
          <PlayerRoster
            ids={game.activeIds}
            getPlayer={getPlayer}
            variant="rail"
            wrap={true}
            minimal={true}
          />
        </div>

        <div className="majority-rules-header-copy">
          <span className="majority-rules-kicker">
            {game.revoteNumber > 0 ? t('Re-vote — choose again') : t('Everyone is voting')}
          </span>
          <motion.h2
            className="majority-rules-question"
            {...(game.vipExperience && motionEnabled
              ? {
                  initial: { opacity: 0, y: 12, filter: 'blur(4px)' },
                  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
                  transition: { duration: 0.42, delay: 0.16, ease: 'easeOut' as const },
                }
              : {})}
          >
            {question?.prompt ?? t('Loading question…')}
          </motion.h2>
        </div>

        {game.revoteNumber > 0 && (
          <div className="majority-rules-revote-notice" role="status" aria-live="polite">
            <strong>{t('Pick a different answer.')}</strong>
            <span>
              {t(
                'Your previous choice is locked out. Any LIVE INTEL you already used stays spent.'
              )}
            </span>
          </div>
        )}

        <div className="majority-rules-options">
          {question?.options.map((option, idx) => {
            const selected = activeHumanId ? selectedHumanOption === option.id : false
            const blocked = !!activeHumanId && game.blockedAnswers[activeHumanId] === option.id
            return (
              <motion.button
                key={option.id}
                type="button"
                className={[
                  'majority-rules-option',
                  selected ? 'majority-rules-option--selected' : '',
                  blocked ? 'majority-rules-option--blocked' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() =>
                  activeHumanId &&
                  dispatch(setHumanAnswer({ playerId: activeHumanId, optionId: option.id }))
                }
                disabled={!activeHumanId || blocked || game.roundHintType === 'followPlayer'}
                whileTap={motionEnabled ? { scale: 0.985 } : undefined}
                {...(motionEnabled
                  ? {
                      initial: { opacity: 0, x: -16 },
                      animate: {
                        opacity: 1,
                        x: 0,
                        transition: { duration: 0.22, delay: 0.08 + idx * 0.05 },
                      },
                    }
                  : {})}
              >
                <span className="majority-rules-option-label">{option.label}</span>
                <strong className="majority-rules-option-title">{option.text}</strong>
                {blocked && game.revoteNumber > 0 && (
                  <span className="majority-rules-option-copy">
                    {t('Previous answer — unavailable')}
                  </span>
                )}
              </motion.button>
            )
          })}
        </div>

        {activeHumanId && (
          <div className="majority-rules-hints">
            <div className="majority-rules-section-title majority-rules-section-title--hints">
              <h3>{t('Read the room')}</h3>
              <span>{t('{count}/3 left', { count: remainingHints })}</span>
            </div>
            <div className="majority-rules-hint-actions">
              <button
                type="button"
                className={
                  game.roundHintType === 'pollHint'
                    ? 'majority-rules-pill majority-rules-pill--poll majority-rules-pill--active'
                    : 'majority-rules-pill majority-rules-pill--poll'
                }
                disabled={
                  (!!game.roundHintUsedBy && game.roundHintUsedBy !== activeHumanId) ||
                  !!humanHintInventory?.pollHintUsed
                }
                onClick={() => activateHint('pollHint')}
              >
                {t('📊 Poll')}
              </button>
              <button
                type="button"
                className={
                  game.roundHintType === 'peekTwo'
                    ? 'majority-rules-pill majority-rules-pill--peek majority-rules-pill--active'
                    : 'majority-rules-pill majority-rules-pill--peek'
                }
                disabled={
                  (!!game.roundHintUsedBy && game.roundHintUsedBy !== activeHumanId) ||
                  !!humanHintInventory?.peekTwoUsed
                }
                onClick={() => activateHint('peekTwo')}
              >
                {t('🕵️ Peek')}
              </button>
              <button
                type="button"
                className={
                  game.roundHintType === 'followPlayer'
                    ? 'majority-rules-pill majority-rules-pill--follow majority-rules-pill--active'
                    : 'majority-rules-pill majority-rules-pill--follow'
                }
                disabled={
                  (!!game.roundHintUsedBy && game.roundHintUsedBy !== activeHumanId) ||
                  !!humanHintInventory?.followPlayerUsed
                }
                onClick={() => activateHint('followPlayer')}
              >
                {t('🪞 Follow')}
              </button>
            </div>
          </div>
        )}

        <div className="majority-rules-footer">
          {(selectedHumanOption || game.roundHintType === 'followPlayer') && (
            <button
              type="button"
              className="majority-rules-primary"
              onClick={() => dispatch(lockRound())}
            >
              {t('Lock in answer')}
            </button>
          )}
        </div>
      </motion.div>

      {activeHumanId && hintOverlayVisible && game.roundHintType && (
        <div
          className={`majority-rules-intel-overlay majority-rules-intel-overlay--${game.roundHintType}`}
          role="dialog"
          aria-modal="true"
          aria-label={t('Majority Rules intel')}
        >
          <div className="majority-rules-intel-lights" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <section className="majority-rules-intel-card">
            <div className="majority-rules-intel-on-air" aria-hidden="true">
              <span /> {t('LIVE INTEL')}
            </div>
            <GameBackButton
              className="majority-rules-intel-back"
              label={t('Back to answer')}
              onClick={() => setDismissedHintKey(activeHintKey)}
            />
            {game.roundHintPollEstimate && (
              <>
                <div className="majority-rules-intel-heading">
                  <span className="majority-rules-kicker">{t('Audience signal')}</span>
                  <h3>{t('The crowd is leaning…')}</h3>
                </div>
                <div className="majority-rules-poll-stage">
                  {question?.options.map((option, index) => (
                    <div
                      key={option.id}
                      className="majority-rules-poll-row"
                      style={{ '--poll-order': index } as CSSProperties}
                    >
                      <span>{option.label}</span>
                      <div className="majority-rules-poll-bar">
                        <div
                          className="majority-rules-poll-fill"
                          style={{ width: `${game.roundHintPollEstimate?.[option.id] ?? 0}%` }}
                        />
                      </div>
                      <strong>{formatPercent(game.roundHintPollEstimate?.[option.id] ?? 0)}</strong>
                    </div>
                  ))}
                </div>
              </>
            )}
            {game.roundHintPeekedAnswers && (
              <>
                <div className="majority-rules-intel-heading">
                  <span className="majority-rules-kicker">{t('Camera leak')}</span>
                  <h3>{t('Two votes caught on camera')}</h3>
                </div>
                <div className="majority-rules-answer-grid">
                  {Object.entries(game.roundHintPeekedAnswers).map(([playerId, optionId]) => (
                    <div key={playerId} className="majority-rules-answer-card">
                      <MajorityRulesPortrait player={getPlayer(playerId)} size="sm" />
                      <span>{getName(playerId)}</span>
                      <strong>
                        {question?.options.find((option) => option.id === optionId)?.label ??
                          optionId}
                      </strong>
                    </div>
                  ))}
                </div>
              </>
            )}
            {game.roundHintType === 'followPlayer' && (
              <>
                <div className="majority-rules-intel-heading">
                  <span className="majority-rules-kicker">{t('Shadow play')}</span>
                  <h3>{t('Choose whose vote you will mirror')}</h3>
                </div>
                <PlayerRoster
                  ids={game.activeIds.filter((playerId) => playerId !== activeHumanId)}
                  getPlayer={getPlayer}
                  selectedId={game.roundHintTargetId}
                  variant="rail"
                  wrap={true}
                  onSelect={(playerId) => {
                    dispatch(
                      applyMajorityRulesHint({
                        playerId: activeHumanId,
                        hintType: 'followPlayer',
                        targetId: playerId,
                      })
                    )
                    setDismissedHintKey(activeHintKey)
                  }}
                />
              </>
            )}
          </section>
        </div>
      )}
    </>
  )

  const renderReveal = () => {
    const reveal = game.revealState
    const eliminated = reveal?.result.eliminatedIds ?? []
    const minorityLabel = question?.options.find(
      (option) => option.id === reveal?.result.minorityOptionId
    )?.text
    const tiedMinorityLabels =
      question?.options
        .filter((option) => reveal?.result.tiedOptionIds.includes(option.id))
        .map((option) => option.text) ?? []
    const distribution = reveal?.result.distribution ?? {}
    const totalVotes = Object.values(distribution).reduce((sum, count) => sum + count, 0)
    const populatedCounts = Object.values(distribution).filter((count) => count > 0)
    const highestCount = populatedCounts.length > 0 ? Math.max(...populatedCounts) : 0
    const lowestCount = populatedCounts.length > 0 ? Math.min(...populatedCounts) : 0
    const minorityLimit = majorityRulesMinorityLimit(game.activeIds.length)
    const oversizedMinority = Boolean(
      !simultaneousFinish && reveal?.result.minorityOptionId && lowestCount > minorityLimit
    )
    const noEliminationReason =
      reveal?.result.kind === 'unanimous'
        ? t('Everyone picked the same answer.')
        : tiedMinorityLabels.length > 0
          ? t('The answers with the fewest votes are tied.')
          : oversizedMinority
            ? t('The smallest group had {count}. The elimination limit was {limit}.', {
                count: lowestCount,
                limit: minorityLimit,
              })
            : t('The vote was too divided for an elimination.')

    if (game.vipExperience) {
      return (
        <motion.div
          key="reveal"
          className="majority-rules-card majority-rules-card--reveal"
          {...(motionEnabled ? PHASE_MOTION : {})}
        >
          <div className="majority-rules-phase-content">
            <div className="majority-rules-badge-row majority-rules-reveal-meta">
              <span className="majority-rules-badge">
                {t('Round {round} · Reveal', { round: game.roundNumber })}
              </span>
              {game.humanPlayerId && game.lastRoomReadCorrect !== null && (
                <span
                  className={`majority-rules-read-streak${game.lastRoomReadCorrect ? ' is-hit' : ''}`}
                  role="status"
                >
                  {game.lastRoomReadCorrect
                    ? t('✦ Room Reader ×{count}', { count: game.roomReaderStreak })
                    : t('Room read missed')}
                </span>
              )}
            </div>
            <div className="majority-rules-header-copy">
              <motion.h2
                className="majority-rules-question"
                {...(motionEnabled
                  ? { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } }
                  : {})}
              >
                {t(eliminated.length > 0 ? 'The minority drops.' : 'Everyone stays.')}
              </motion.h2>
              <p className="majority-rules-copy">
                {eliminated.length > 0
                  ? t('{out} out · {remaining} still in', {
                      out: eliminated.length,
                      remaining: game.activeIds.length - eliminated.length,
                    })
                  : noEliminationReason}
              </p>
            </div>
            {question && totalVotes > 0 && (
              <div className="majority-rules-aggregation" aria-label={t('Vote aggregation')}>
                {question.options.map((option, index) => {
                  const count = distribution[option.id] ?? 0
                  const percentage = Math.round((count / totalVotes) * 100)
                  const isOut =
                    eliminated.length > 0 &&
                    (reveal?.result.minorityOptionId === option.id ||
                      reveal?.result.tiedOptionIds.includes(option.id))
                  const isMajority = count === highestCount && highestCount !== lowestCount
                  const status = isOut
                    ? 'Minority'
                    : count === 0
                      ? 'No votes'
                      : highestCount === lowestCount
                        ? 'Tied'
                        : isMajority
                          ? 'Most votes'
                          : 'Still in'
                  return (
                    <div
                      key={option.id}
                      className={`majority-rules-aggregation__row${isOut ? ' is-minority' : isMajority ? ' is-majority' : ''}`}
                    >
                      <div className="majority-rules-aggregation__label">
                        <strong>
                          {option.label}. {option.text}
                        </strong>
                        <span>
                          <b>{t(status)}</b>
                          {count}/{totalVotes} · {percentage}%
                        </span>
                      </div>
                      <div className="majority-rules-aggregation__track" aria-hidden="true">
                        <motion.span
                          style={{ width: `${percentage}%` }}
                          {...(motionEnabled
                            ? {
                                initial: { width: '0%' },
                                animate: { width: `${percentage}%` },
                                transition: { duration: 0.6, delay: index * 0.1 },
                              }
                            : {})}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            {eliminated.length > 0 && (
              <EliminatedContestants
                key={`${game.roundNumber}:${eliminated.join(',')}`}
                ids={eliminated}
                getPlayer={getPlayer}
                animated={motionEnabled && spectatorMode !== 'skipping'}
              />
            )}
            {question?.revealFact && (
              <aside className="majority-rules-reveal-fact" aria-label={t('Sourced poll detail')}>
                <div className="majority-rules-reveal-fact__heading">
                  <span>{t('From a separate poll')}</span>
                  <a href={question.revealFact.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {question.revealFact.sourceLabel} ↗
                  </a>
                </div>
                <p>{question.revealFact.text}</p>
              </aside>
            )}
          </div>
          <div className="majority-rules-phase-actions">
            <button
              type="button"
              className="majority-rules-primary"
              onClick={() => dispatch(advanceReveal())}
            >
              {t('Continue')}
            </button>
          </div>
        </motion.div>
      )
    }

    return (
      <motion.div
        key="reveal"
        className="majority-rules-card majority-rules-card--reveal"
        {...(motionEnabled ? PHASE_MOTION : {})}
      >
        <div className="majority-rules-glow majority-rules-glow--reveal" aria-hidden="true" />
        <div className="majority-rules-badge-row">
          <span className="majority-rules-badge">{t('Reveal')}</span>
        </div>

        <div className="majority-rules-header-copy">
          <span className="majority-rules-kicker">{t('The room speaks.')}</span>
          <motion.h2
            className="majority-rules-question"
            {...(game.vipExperience && motionEnabled
              ? {
                  initial: { opacity: 0, y: 14, scale: 0.98, filter: 'blur(5px)' },
                  animate: { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' },
                  transition: { duration: 0.55, delay: 0.12, ease: 'easeOut' as const },
                }
              : {})}
          >
            {reveal?.result.kind === 'split' || reveal?.result.kind === 'revote'
              ? t('No clear minority. Nobody falls.')
              : reveal?.result.kind === 'unanimous'
                ? t('A full sweep. Nobody falls this time.')
                : tiedMinorityLabels.length > 0
                  ? t('Tie at the bottom. No one is eliminated.')
                  : t('The minority drops.')}
          </motion.h2>
          <p className="majority-rules-copy">
            {reveal?.result.kind === 'split' || reveal?.result.kind === 'revote'
              ? noEliminationReason
              : reveal?.result.kind === 'unanimous'
                ? t('No elimination this round. The next question starts fresh.')
                : tiedMinorityLabels.length > 0
                  ? t('The tied minority answers were {answers}.', {
                      answers: formatQuotedList(tiedMinorityLabels, language),
                    })
                  : minorityLabel
                    ? t('The minority answer was “{answer}”.', { answer: minorityLabel })
                    : t('The minority has been eliminated.')}
          </p>
        </div>

        {question && totalVotes > 0 && (
          <div className="majority-rules-aggregation" aria-label={t('Vote aggregation')}>
            {question.options.map((option, index) => {
              const count = distribution[option.id] ?? 0
              const percentage = Math.round((count / totalVotes) * 100)
              const tiedBallot = highestCount === lowestCount
              const status =
                count === 0
                  ? 'No votes'
                  : tiedBallot
                    ? 'Tied'
                    : count === highestCount
                      ? 'Majority'
                      : count === lowestCount
                        ? 'Minority'
                        : 'Middle'
              return (
                <div
                  key={option.id}
                  className={`majority-rules-aggregation__row is-${status.toLowerCase().replace(' ', '-')}`}
                >
                  <div className="majority-rules-aggregation__label">
                    <strong>
                      {option.label}. {option.text}
                    </strong>
                    <span>
                      {t(status)} · {count}/{totalVotes} ({percentage}%)
                    </span>
                  </div>
                  <div className="majority-rules-aggregation__track" aria-hidden="true">
                    <motion.span
                      style={{ width: `${percentage}%` }}
                      {...(game.vipExperience && motionEnabled
                        ? {
                            initial: { width: '0%' },
                            animate: { width: `${percentage}%` },
                            transition: {
                              duration: 0.72,
                              delay: 0.18 + index * 0.13,
                              ease: 'easeOut' as const,
                            },
                          }
                        : {})}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {eliminated.length > 0 && (
          <div className="majority-rules-casualties" aria-label={t('Eliminated players')}>
            <div className="majority-rules-section-title">
              <h3>{t('Minority out')}</h3>
              <span>{t('{count} eliminated', { count: eliminated.length })}</span>
            </div>
            <PlayerRoster
              ids={eliminated}
              getPlayer={getPlayer}
              variant="rail"
              wrap={true}
              minimal={true}
            />
          </div>
        )}

        <button
          type="button"
          className="majority-rules-primary"
          onClick={() => dispatch(advanceReveal())}
        >
          {t('Continue')}
        </button>
      </motion.div>
    )
  }

  const renderVipDuel = (threeWay: boolean) => {
    const duel = threeWay ? game.threeWayDuel : game.finalDuel
    const ids: string[] = duel?.finalists ?? []
    const picking = game.phase.endsWith('_pick')
    const suspense = !threeWay && isFinalRollSuspense
    const lastRoll = duel?.lastRoll
    const pressureId = threeWay ? null : game.finalDuel?.pressureHolderId
    const pips: Record<number, number[]> = {
      1: [4],
      2: [0, 8],
      3: [0, 4, 8],
      4: [0, 2, 6, 8],
      5: [0, 2, 4, 6, 8],
      6: [0, 2, 3, 5, 6, 8],
    }
    return (
      <motion.div
        key={game.phase}
        className="majority-rules-card majority-rules-card--duel majority-rules-card--vip-duel"
        {...(motionEnabled ? PHASE_MOTION : {})}
      >
        <div className="majority-rules-phase-content">
          <div className="majority-rules-badge-row">
            <span className="majority-rules-badge">
              {threeWay ? t('3-way tiebreak') : t('Final 2 · Dice duel')}
            </span>
            {!threeWay && game.finalDuel?.suddenDeath && (
              <span className="majority-rules-badge majority-rules-badge--warn">
                {t('Sudden death')}
              </span>
            )}
          </div>
          <div className="majority-rules-header-copy">
            <h2 className="majority-rules-question">
              {picking ? t('Choose your number.') : t('Hold your nerve.')}
            </h2>
            <p className="majority-rules-copy">
              {threeWay
                ? t('Hit your number to win. Two hits send the last pair to the final.')
                : t('Hit your number. Your rival must hit theirs on the next roll to stay in.')}
            </p>
          </div>
          <div className="majority-rules-duel-players" data-players={ids.length}>
            {ids.map((id) => (
              <div
                key={id}
                className={`majority-rules-duel-player${pressureId === id ? ' is-pressure' : ''}${!picking && duel?.currentRollerId === id ? ' is-rolling' : ''}`}
              >
                <MajorityRulesPortrait player={getPlayer(id)} size="md" />
                <strong>{getName(id)}</strong>
                <span
                  className="majority-rules-duel-player__target"
                  aria-label={t('Chosen number: {value}', {
                    value: duel?.chosenNumbers[id] ?? t('not chosen'),
                  })}
                >
                  {duel?.chosenNumbers[id] ?? '—'}
                </span>
                <small>
                  {picking
                    ? t('Target number')
                    : duel?.currentRollerId === id
                      ? t('Rolling next')
                      : pressureId === id
                        ? t('Under pressure')
                        : t('Standing by')}
                </small>
              </div>
            ))}
          </div>
          {!picking && (
            <div
              className={`majority-rules-duel-broadcast${suspense ? ' is-suspense' : ''}`}
              role="status"
              aria-live="polite"
            >
              <span className="majority-rules-kicker">
                {suspense
                  ? t('The room holds its breath…')
                  : lastRoll
                    ? t('{name} rolled', { name: getName(lastRoll.playerId) })
                    : t('First roll')}
              </span>
              <motion.div
                key={suspense ? 'rolling' : `${lastRoll?.playerId}:${lastRoll?.value}`}
                className="majority-rules-duel-die"
                role="img"
                aria-label={
                  suspense
                    ? t('Dice rolling')
                    : lastRoll
                      ? t('Die shows {value}', { value: lastRoll.value })
                      : t('Waiting for the first roll')
                }
                {...(motionEnabled && !suspense
                  ? { initial: { scale: 0.8, rotate: -12 }, animate: { scale: 1, rotate: 0 } }
                  : {})}
              >
                {suspense ? (
                  <span className="majority-rules-duel-die__pending">•••</span>
                ) : lastRoll ? (
                  pips[lastRoll.value]?.map((position) => (
                    <i
                      key={position}
                      style={{
                        gridArea: `${Math.floor(position / 3) + 1} / ${(position % 3) + 1}`,
                      }}
                    />
                  ))
                ) : (
                  <span className="majority-rules-duel-die__pending">?</span>
                )}
              </motion.div>
              <p>
                {suspense
                  ? t('One roll can change everything.')
                  : t('Next to roll: {name}', { name: getName(duel?.currentRollerId ?? '') })}
              </p>
              {!suspense && lastRoll && (
                <small>
                  {!threeWay && game.finalDuel?.lastRoll?.cancelled
                    ? t('Pressure cancelled')
                    : lastRoll.hitTarget
                      ? t('Target hit')
                      : t('Target missed')}
                </small>
              )}
            </div>
          )}
        </div>
        <div className="majority-rules-phase-actions">
          {picking && activeHumanId && ids.includes(activeHumanId) ? (
            <div className="majority-rules-number-picker" aria-label={t('Choose your dice number')}>
              {[1, 2, 3, 4, 5, 6].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`majority-rules-number-button${duel?.chosenNumbers[activeHumanId] === value ? ' majority-rules-number-button--active' : ''}`}
                  disabled={ids.some(
                    (id) => id !== activeHumanId && duel?.chosenNumbers[id] === value
                  )}
                  onClick={() =>
                    dispatch(
                      threeWay
                        ? setThreeWayDuelPick({ playerId: activeHumanId, value })
                        : setFinalDuelPick({ playerId: activeHumanId, value })
                    )
                  }
                >
                  {value}
                </button>
              ))}
            </div>
          ) : (
            !picking && (
              <button
                type="button"
                className="majority-rules-primary"
                onClick={() => (threeWay ? dispatch(rollThreeWayDuel()) : triggerFinalDuelRoll())}
                disabled={suspense || duel?.currentRollerId !== activeHumanId}
              >
                {suspense ? t('Rolling…') : t('Roll die')}
              </button>
            )
          )}
        </div>
      </motion.div>
    )
  }

  const renderFinalDuel = () => (
    <motion.div
      key={game.phase}
      className={`majority-rules-card majority-rules-card--duel${isFinalRollSuspense ? ' is-final-suspense' : ''}`}
      {...(motionEnabled ? PHASE_MOTION : {})}
    >
      <div className="majority-rules-glow majority-rules-glow--duel" aria-hidden="true" />
      <div className="majority-rules-badge-row">
        <span className="majority-rules-badge majority-rules-badge--danger">
          {t('Final 2 Dice Duel')}
        </span>
        {game.finalDuel?.suddenDeath && (
          <span className="majority-rules-badge majority-rules-badge--warn">
            {t('Sudden Death')}
          </span>
        )}
      </div>

      <div className="majority-rules-header-copy">
        <span className="majority-rules-kicker">{t('Different numbers. Shared pressure.')}</span>
        <h2 className="majority-rules-question">
          {t('Pick a number. Land it first. Survive the answer.')}
        </h2>
        <p className="majority-rules-copy">
          {t(
            'Roll your number to put the other player under pressure. If they miss on the next roll, you win.'
          )}
        </p>
      </div>

      <PlayerRoster
        ids={finalists}
        getPlayer={getPlayer}
        compact={false}
        selectedId={
          game.phase === 'final_duel_pick' ? activeHumanId : game.finalDuel?.pressureHolderId
        }
        pulseId={game.phase === 'final_duel_roll' ? game.finalDuel?.currentRollerId : null}
        badgeMode="turn"
      />

      <div className="majority-rules-finalists">
        {finalists.map((playerId) => (
          <div
            key={playerId}
            className={[
              'majority-rules-finalist',
              game.finalDuel?.pressureHolderId === playerId
                ? 'majority-rules-finalist--pressure'
                : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span>{getName(playerId)}</span>
            <strong>{game.finalDuel?.chosenNumbers[playerId] ?? '—'}</strong>
          </div>
        ))}
      </div>

      {game.phase === 'final_duel_pick' && activeHumanId && finalists.includes(activeHumanId) && (
        <div className="majority-rules-number-picker">
          {[1, 2, 3, 4, 5, 6].map((value) => {
            const takenByOther = finalists.some(
              (playerId) =>
                playerId !== activeHumanId && game.finalDuel?.chosenNumbers[playerId] === value
            )
            return (
              <button
                key={value}
                type="button"
                className={[
                  'majority-rules-number-button',
                  game.finalDuel?.chosenNumbers[activeHumanId] === value
                    ? 'majority-rules-number-button--active'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={takenByOther}
                onClick={() => dispatch(setFinalDuelPick({ playerId: activeHumanId, value }))}
              >
                {value}
              </button>
            )
          })}
        </div>
      )}

      {game.phase === 'final_duel_roll' && (
        <>
          {isFinalRollSuspense && game.vipExperience && (
            <motion.div
              className="majority-rules-final-suspense"
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <span className="majority-rules-final-suspense__pulse" aria-hidden="true" />
              {t('The room holds its breath…')}
            </motion.div>
          )}
          <p className="majority-rules-copy">
            {isFinalRollSuspense ? (
              t('One last moment before the dice decide it.')
            ) : (
              <>
                {t('{name} is rolling now.', {
                  name: getName(game.finalDuel?.currentRollerId ?? ''),
                })}
              </>
            )}
            {!isFinalRollSuspense &&
              game.finalDuel?.pressureHolderId &&
              ' ' + t('Pressure is on {name}.', { name: getName(game.finalDuel.pressureHolderId) })}
          </p>
          {game.finalDuel?.lastRoll && (
            <div className="majority-rules-hint-panel">
              <div className="majority-rules-peek-row">
                <span>{t('Last roll')}</span>
                <strong>
                  {t('{name} rolled {value}', {
                    name: getName(game.finalDuel.lastRoll.playerId),
                    value: game.finalDuel.lastRoll.value,
                  })}
                </strong>
              </div>
              <div className="majority-rules-peek-row">
                <span>{t('Status')}</span>
                <strong>
                  {game.finalDuel.lastRoll.winnerId
                    ? t('{name} wins', { name: getName(game.finalDuel.lastRoll.winnerId) })
                    : game.finalDuel.lastRoll.cancelled
                      ? t('Pressure cancelled')
                      : game.finalDuel.lastRoll.hitTarget
                        ? t('Pressure started')
                        : t('Still alive')}
                </strong>
              </div>
            </div>
          )}
          <button
            type="button"
            className="majority-rules-primary"
            onClick={triggerFinalDuelRoll}
            disabled={isFinalRollSuspense || game.finalDuel?.currentRollerId !== activeHumanId}
          >
            {isFinalRollSuspense ? t('The room is holding its breath…') : t('Roll die')}
          </button>
        </>
      )}
    </motion.div>
  )

  const renderThreeWayDuel = () => (
    <motion.div
      key={game.phase}
      className="majority-rules-card majority-rules-card--duel"
      {...(motionEnabled ? PHASE_MOTION : {})}
    >
      <div className="majority-rules-glow majority-rules-glow--duel" aria-hidden="true" />
      <div className="majority-rules-badge-row">
        <span className="majority-rules-badge majority-rules-badge--danger">
          {t('3-Way Dice Tiebreak')}
        </span>
        {game.threeWayDuel?.roundCount ? (
          <span className="majority-rules-badge majority-rules-badge--warn">
            {t('Round {round}', { round: game.threeWayDuel.roundCount + 1 })}
          </span>
        ) : null}
      </div>

      <div className="majority-rules-header-copy">
        <span className="majority-rules-kicker">{t('Three straight draws. Dice decide it.')}</span>
        <h2 className="majority-rules-question">
          {t('Pick a number and hit it. Ties drop the player who misses.')}
        </h2>
        <p className="majority-rules-copy">
          {t(
            'If one player lands their number, they win immediately. If two players land it, the third is eliminated and the last two go to the final duel.'
          )}
        </p>
      </div>

      <PlayerRoster
        ids={threeWayFinalists}
        getPlayer={getPlayer}
        compact={false}
        selectedId={
          game.phase === 'three_way_duel_pick' ? activeHumanId : game.threeWayDuel?.currentRollerId
        }
        pulseId={game.phase === 'three_way_duel_roll' ? game.threeWayDuel?.currentRollerId : null}
        badgeMode="turn"
      />

      <div className="majority-rules-finalists">
        {threeWayFinalists.map((playerId) => (
          <div key={playerId} className="majority-rules-finalist">
            <span>{getName(playerId)}</span>
            <strong>{game.threeWayDuel?.chosenNumbers[playerId] ?? '—'}</strong>
          </div>
        ))}
      </div>

      {game.phase === 'three_way_duel_pick' &&
        activeHumanId &&
        threeWayFinalists.includes(activeHumanId) && (
          <div className="majority-rules-number-picker">
            {[1, 2, 3, 4, 5, 6].map((value) => {
              const takenByOther = threeWayFinalists.some(
                (playerId) =>
                  playerId !== activeHumanId && game.threeWayDuel?.chosenNumbers[playerId] === value
              )
              return (
                <button
                  key={value}
                  type="button"
                  className={[
                    'majority-rules-number-button',
                    game.threeWayDuel?.chosenNumbers[activeHumanId] === value
                      ? 'majority-rules-number-button--active'
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  disabled={takenByOther}
                  onClick={() => dispatch(setThreeWayDuelPick({ playerId: activeHumanId, value }))}
                >
                  {value}
                </button>
              )
            })}
          </div>
        )}

      {game.phase === 'three_way_duel_roll' && (
        <>
          <p className="majority-rules-copy">
            {t('{name} is rolling now.', {
              name: getName(game.threeWayDuel?.currentRollerId ?? ''),
            })}
          </p>
          {game.threeWayDuel?.lastRoll && (
            <div className="majority-rules-hint-panel">
              <div className="majority-rules-peek-row">
                <span>{t('Last roll')}</span>
                <strong>
                  {t('{name} rolled {value}', {
                    name: getName(game.threeWayDuel.lastRoll.playerId),
                    value: game.threeWayDuel.lastRoll.value,
                  })}
                </strong>
              </div>
              <div className="majority-rules-peek-row">
                <span>{t('Status')}</span>
                <strong>
                  {game.threeWayDuel.lastRoll.hitTarget ? t('Hit their number') : t('Missed')}
                </strong>
              </div>
              {game.threeWayDuel.lastRoundResult && (
                <div className="majority-rules-peek-row">
                  <span>{t('Round result')}</span>
                  <strong>
                    {game.threeWayDuel.lastRoundResult.winnerId
                      ? t('{name} wins', {
                          name: getName(game.threeWayDuel.lastRoundResult.winnerId),
                        })
                      : game.threeWayDuel.lastRoundResult.eliminatedId
                        ? t('{name} is eliminated', {
                            name: getName(game.threeWayDuel.lastRoundResult.eliminatedId),
                          })
                        : t('No winner yet — roll again')}
                  </strong>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            className="majority-rules-primary"
            onClick={() => dispatch(rollThreeWayDuel())}
            disabled={game.threeWayDuel?.currentRollerId !== activeHumanId}
          >
            {t('Roll die')}
          </button>
        </>
      )}
    </motion.div>
  )

  const renderWinner = () => {
    const winner = getPlayer(game.winnerId ?? '')
    return (
      <motion.div
        key="winner"
        className="majority-rules-card majority-rules-card--center majority-rules-card--winner"
        {...(motionEnabled ? PHASE_MOTION : {})}
      >
        <div className="majority-rules-glow majority-rules-glow--winner" aria-hidden="true" />
        <div className="majority-rules-winner-eyebrow">
          <span aria-hidden="true" /> {t('Live result')}
        </div>
        <div className="majority-rules-winner-stage">
          <div className="majority-rules-winner-ring" aria-hidden="true" />
          <div className="majority-rules-winner-portrait">
            <MajorityRulesPortrait player={winner} size="xl" />
          </div>
          <div className="majority-rules-winner-floor" aria-hidden="true" />
        </div>
        <span className="majority-rules-kicker majority-rules-winner-kicker">
          {t('The final verdict')}
        </span>
        <h2 className="majority-rules-question">
          {t(
            simultaneousFinish
              ? '{name} wins Majority Rules.'
              : '{name} is the last player standing.',
            { name: winner.name || t('Someone') }
          )}
        </h2>
        <p className="majority-rules-copy">
          {simultaneousFinish
            ? t('They led the remaining players in majority picks.')
            : t(
                'They read the room, survived the minority, and held their nerve in the dice duel.'
              )}
        </p>
        <button
          type="button"
          className="majority-rules-primary"
          onClick={() => dispatch(advanceWinner())}
        >
          {t('Finish')}
        </button>
      </motion.div>
    )
  }

  return (
    <div
      className="majority-rules-shell"
      data-phase={game.phase}
      data-presentation={game.vipExperience ? 'vip' : 'standard'}
      data-final-suspense={isFinalRollSuspense ? 'true' : 'false'}
      style={
        game.vipExperience
          ? ({ '--majority-rules-vip-backdrop': `url(${majorityRulesVipStudio})` } as CSSProperties)
          : undefined
      }
    >
      <div className="majority-rules-ambient majority-rules-ambient--one" aria-hidden="true" />
      <div className="majority-rules-ambient majority-rules-ambient--two" aria-hidden="true" />
      <AnimatePresence mode="wait" initial={false}>
        {game.phase === 'intro' && (
          <motion.div
            key="intro"
            className="majority-rules-card majority-rules-card--center majority-rules-card--intro"
            {...(motionEnabled ? PHASE_MOTION : {})}
          >
            <div className="majority-rules-glow majority-rules-glow--intro" aria-hidden="true" />
            <span className="majority-rules-badge">{t('Majority Rules')}</span>
            <h2 className="majority-rules-question">
              {simultaneousFinish
                ? t('Read the room. Back the majority.')
                : t('Read the room. Avoid the minority. Survive to the duel.')}
            </h2>
            <p className="majority-rules-copy">
              {t('The safest answer is whatever most people believe everyone else will pick.')}
            </p>
            <PlayerRoster
              ids={game.activeIds}
              getPlayer={getPlayer}
              compact={true}
              dense={true}
              variant={shouldUseRosterRail(game.activeIds) ? 'rail' : 'cards'}
              wrap={shouldUseRosterRail(game.activeIds)}
              minimal={shouldUseRosterRail(game.activeIds)}
            />
          </motion.div>
        )}
        {game.phase === 'question' && renderQuestion()}
        {game.phase === 'reveal' && renderReveal()}
        {(game.phase === 'three_way_duel_pick' || game.phase === 'three_way_duel_roll') &&
          (game.vipExperience ? renderVipDuel(true) : renderThreeWayDuel())}
        {(game.phase === 'final_duel_pick' || game.phase === 'final_duel_roll') &&
          (game.vipExperience ? renderVipDuel(false) : renderFinalDuel())}
        {game.phase === 'winner' && renderWinner()}
        {game.phase === 'complete' && (
          <motion.div
            key="complete"
            className="majority-rules-card majority-rules-card--center"
            {...(motionEnabled ? PHASE_MOTION : {})}
          >
            <span className="majority-rules-badge">{t('Wrapping up…')}</span>
          </motion.div>
        )}
      </AnimatePresence>
      {spectatorMode === 'pending' && (
        <div
          className="majority-rules-spectator-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="majority-rules-spectator-title"
        >
          <div className="majority-rules-spectator-card">
            <span className="majority-rules-badge majority-rules-badge--danger">
              {t('Eliminated')}
            </span>
            <h2 id="majority-rules-spectator-title">{t('Stay for the rest of the vote?')}</h2>
            <p>
              {t(
                'You can watch at normal speed or fast-forward the same live game directly to its final result.'
              )}
            </p>
            <div className="majority-rules-spectator-actions">
              <button
                type="button"
                className="majority-rules-primary"
                onClick={() => setSpectatorMode('watching')}
              >
                {t('Continue watching')}
              </button>
              <button
                type="button"
                className="majority-rules-secondary"
                data-skip-button
                onClick={() => setSpectatorMode('skipping')}
              >
                {t('Skip to results')}
              </button>
            </div>
          </div>
        </div>
      )}
      {spectatorMode === 'skipping' && game.phase !== 'complete' && (
        <div className="majority-rules-fast-forward" role="status" aria-live="polite">
          {t('Fast-forwarding the live game…')}
        </div>
      )}
    </div>
  )
}
