import GameButton from '../components/GameButton/GameButton'
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  BetrayalsCastNamesContext,
  useBetrayalsLanguage,
} from './localization/useBetrayalsLanguage'
import { betrayalsCastNames } from './localization/castNamesBg'
import type { ReactNode } from 'react'
import type { QaAdvance } from './castleQa'
import { canUseAdultServices } from '../safety/playerSafety'
import { IS_BETRAYALS_LIVE_HOSTED, IS_BETRAYALS_LIVE_LOCAL, IS_BETRAYALS_QA_BUILD } from './qaBuild'
import { useBetrayalsCommerce } from './commerce/useBetrayalsCommerce'
import type { BetrayalsStoreProps, BetrayalsStoreSection } from './BetrayalsStore'
import { betrayalsStoreSectionForProduct, type BetrayalsStoreFocus } from './betrayalsNavigation'
import {
  canUseBetrayalsAction,
  canUseBetrayalsTableSway,
  investigationProductFor,
  isPremiumCastleChoice,
} from './premiumAccess'
import {
  betrayalsRewardEvents,
  recordBetrayalsEconomy,
  paidNightShieldOffer,
  preparePaidNightShieldPurchase,
  pendingPaidNightShieldPurchase,
  confirmPaidNightShieldPurchase,
  cancelPendingPaidNightShieldPurchase,
  PAID_NIGHT_SHIELD_PRICE,
} from './economy'
import { getBetrayalsAdBreakAfter } from './adBreakPolicy'
import { useBetrayalsAdBreak } from './useBetrayalsAdBreak'
import { BetrayalsAdBreak } from './BetrayalsAdBreak'
import './betrayals-premium.css'
import {
  flushDurablePersistence,
  getDurableItem,
  removeDurableItem,
  setDurableItem,
} from '../store/durablePersistence'
import {
  beginDayOne,
  canRecordFinalePosition,
  finaleMemory,
  openDayFlow,
  recordFinalePosition,
} from './dayFlow'
import { describeCastleRoleIntel } from './roleAi'
import { daySocialContext } from './dayFlowView'
import { castleGlance } from './castleLife'
import { CASTLE_CHOICES } from './castleLifeBank'
import { waitingShieldWitnesses } from './investigationRecords'
import { usePresentationReducedMotion } from '../services/presentation/usePresentationReducedMotion'
import PortraitOrientationGuard from '../components/layout/PortraitOrientationGuard'
import useGameMode from '../hooks/useGameMode'
import { preloadImage } from '../utils/preload'
import { BETRAYALS_SOCIAL_RECHARGE_PLACEMENT } from '../services/ads/adsService'
import { getAdAvailabilityMessage } from '../services/ads/adAvailability'
import { useRewardedAd } from '../services/ads/useRewardedAd'
import { BetrayalsBroadcast, type BroadcastNotice } from './BetrayalsBroadcast'
import { SoundManager } from '../services/sound/SoundManager'
import BetrayalsFirstSeasonOpening from './BetrayalsFirstSeasonOpening'
import {
  advanceOpening,
  awaitsOpeningFilm,
  firstSeasonOpening,
  isOpeningCinematic,
  openingInProgress,
  syncOpeningProgress,
  type OpeningAction,
} from './firstSeasonOpening'
import { welcomeCopy } from './firstSeasonOpeningCopy'
import { welcomeHallShots } from './firstSeasonOpeningArt'
import {
  completedWelcomeOpening,
  getBetrayalsRunAccess,
  prepareWelcomeSeason,
  recordWelcomeOpeningStarted,
  reserveSeason,
  WELCOME_REALITY_PRESET,
  type WelcomeReservation,
} from './commerce/welcomeSeason'
import { getCurrentPlayerAccount } from '../services/backend/playerSignIn'
import { isPlayerSignInConfigured, isPlayerSignInPreview } from '../services/backend/config'
import { usePlayerSafety } from '../safety/usePlayerSafety'
import { trackBackendProductEvent } from '../services/liveOps/productTelemetry'
import { runStorageKey } from './persistence'
import BetrayalsSeasonOpening from './BetrayalsSeasonOpening'
import { RoleCinematicGate } from './RoleCinematicGate'
import { roleCinematicsAfter } from './roleCinematicEvents'
import {
  prepareSeasonOpeningAudio,
  shouldUseCompactSeasonOpening,
  type SeasonOpeningAudio,
} from './seasonOpeningAudio'
import { BetrayalsSeasonOutro } from './BetrayalsSeasonOutro'
import { prepareBetrayalsCredits } from './betrayalsOutroMedia'
import {
  CastleRoleCard,
  CastleRoleDialog,
  CastleRoleResult,
  CastleRoleShortcut,
} from './BetrayalsCastleRole'
import {
  dayCastleRole,
  politicianOrder,
  resolveDayCastleRole,
  resolveDeparturePower,
  resolvePolitician,
  roleTableOpen,
} from './castleRoleEvents'
import {
  CASTLE_ROLE_CATALOG,
  ILLUSIONIST_GROUP_SIZE,
  columbusGroupSize,
  castleRoleFor,
  eligibleCastleRole,
  introvertDay,
  type CastleRoleId,
} from './castleRoles'
import {
  askSpecialRole,
  canAskSpecialRole,
  revealableCastleRole,
  revealCastleRole,
} from './roleDisclosure'
import { applyRoleCoordinationMove, privateRoleIntel, roleFollowUpFor } from './roleCoordination'
import { BetrayalsChallengeStage, SpectatorChallengeRules } from './BetrayalsChallengeStage'
import { BetrayalsConclave, ConclaveDiscussion } from './BetrayalsConclave'
import { BetrayalsDock, type BetrayalsDockProps } from './BetrayalsDock'
import { BetrayalsHome, type CastleRolesPreview } from './BetrayalsHome'
import { BetrayalsTutorial } from './BetrayalsTutorial'
import type { BetrayalsTutorialLesson } from './betrayalsTutorialLessons'
import { useBetrayalsTutorialProgress } from './betrayalsTutorialProgress'
import { BetrayalsLeaveDialog } from './BetrayalsLeaveDialog'
import { BetrayalsRewardActions } from './BetrayalsRewardActions'
import { BetrayalsPulse, type PulseLocation } from './BetrayalsPulse'
import { gameLogFor, recordGameActivity } from './gameLog'
import { recordSeasonCheckpoints, rewindOffer, rewindSeason } from './seasonRewards'
import {
  BetrayalsIncomingInteractions,
  BetrayalsLiveIncomingNotice,
} from './BetrayalsIncomingInteractions'
import {
  forgetBetrayalsLiveHistorySince,
  rememberBetrayalsLiveOpener,
  type BetrayalsLiveRoom,
} from './betrayalsLiveClient'
import { BetrayalsSocialPanel } from './BetrayalsSocialPanel'
import { BetrayalsLiveChat, type LiveRecharge } from './BetrayalsLiveChat'
import {
  buildBetrayalsLivePrivateRoom,
  chargeBetrayalsLiveReply,
  recordBetrayalsLiveConnection,
} from './betrayalsLivePrivate'
import {
  buildBetrayalsLiveAllianceRoom,
  buildBetrayalsLiveConclaveRoom,
  buildBetrayalsLiveTableRoom,
} from './betrayalsLiveGroup'
import { liveAllianceAction, livePrivateAction } from './betrayalsLiveActions'
import { canManageCastleAlliance, activeCastleAlliances } from './allianceRecords'
import { allianceActionCards } from './allianceActionCards'
import {
  applyCastleAllianceChange,
  applyGeneralSocialMove,
  generalSocialOpen,
} from './generalSocial'
import { BetrayalsUtilityPanel, type BetrayalsProfileControls } from './BetrayalsUtilities'
import { getBetrayalsPortrait, useBetrayalsUtilities } from './betrayalsPreferences'
import type { CommandToken, Run, Phase, PresentationCue, RealityPreset, SocialEntry } from './run'
import { commandToken, eligibleBanishmentTargets, startRun, viewFor } from './run'
import { BETRAYALS_AI_POOL } from './cast'
import { castleExteriorAngles, clearMoonSky } from './castleNightfallArt'
import {
  bankChallengePrize,
  canRevealSafetyWinners,
  challengeContestantIds,
  chooseFatiguedSafety,
  resolveChallenge,
  revealSafetyWinners,
  safetyResultsFor,
} from './challenges'
import {
  challengeGame,
  eligibleChallengeGames,
  scoreField,
  collectChallengePrizeEvidence,
  simulateSharedChainBank,
} from './challengeRotation'
import { getGame } from '../minigames/registryBase'
import { ChallengePrizeAmount, ChallengePrizeResult } from './ChallengePrizeDisplay'
import { getChallengePrizeRule } from './challengePrizes'
import { challengeRewindKey, readChallengeRewind } from './challengeRewind'
import type { ReactMinigameCompletion } from '../minigames/competitionResult'
import { BriefRosterExit, CinematicScene, type CinematicCompletion } from './CinematicScene'
import {
  canDiscussIncomingInLive,
  getIncomingInteractions,
  type IncomingAction,
  type IncomingInteraction,
  resolveIncomingVoteCounter,
  respondToIncomingInteraction,
} from './incoming'
import {
  conclaveGuests,
  rememberHumanConclave,
  describeConclaveVerdict,
  getConclaveView,
  nightCastleRoleFor,
  resolveConclave,
  resolveNightCastleRole,
  revealDawn,
} from './night'
import {
  castleWeather,
  castleNightShot,
  cinematicFor,
  dawnBroadcast,
  departurePowerBroadcasts,
  nightBroadcast,
  presentationAfter,
} from './presentation'
import { DawnWeather } from './DawnWeather'
import { banishmentOpinion } from './banishmentOpinion'
import { advanceDayBeat } from './daySocial'
import { advanceDayAftermath } from './dayAftermath'
import {
  answerRecruitment,
  recruitmentClaimFor,
  recruitmentDeclineLabel,
  recruitmentFor,
  shareRecruitmentClaim,
} from './recruitment'
import { askWitness, leadForPlayer } from './intel'
import {
  applyInvestigationAction,
  investigationActionReason,
  investigationOpen,
  observationsRemaining,
} from './investigation'
import type { InvestigationAction } from './investigation'
import { profileForGuest, pulseView } from './pulseView'
import { WitnessLeadCard } from './WitnessLeadCard'
import {
  advanceTableRound,
  buildTableBallots,
  mayorChoiceFor,
  listenToTable,
  recordLiveTableReaction,
  recordTableExchange,
  recordTableSway,
  resolveMayorChoice,
  resolveTable,
  sleepRoundTable,
  revealTable,
  startTableDiscussionClock,
  tableDiscussionOpen,
  tableTargets,
} from './table'
import { RoundTableDiscussion } from './RoundTableDiscussion'
import { RoundTableFeed } from './RoundTableFeed'
import { SafetyResults } from './SafetyResults'
import { BetrayalsFinaleSequence } from './BetrayalsFinaleSequence'
import { ForestCinema } from './ForestCinema'
import { finaleFilmRequest, useFinaleFilm } from './finaleFilmMedia'
import {
  betrayalsRoleRevealCue,
  resolveBetrayalsSoundtrackScene,
  useBetrayalsSoundtrack,
} from './betrayalsSoundtrack'
import { fireBallots, resolveEndVote } from './settlement'
import {
  fireInstructions,
  fireRulesFor,
  fireVerdictCopy,
  fireVoterIds,
  requiresOpeningBlindBallot,
} from './fireRules'
import { BetrayalsRecruitmentOffer } from './BetrayalsRecruitmentOffer'
import { applySocialMove, betrayerSocialContacts, getSocialView, socialMoveKinds } from './social'
import {
  canRechargeSocialEnergy,
  rechargeLiveSocialEnergy,
  rechargeSocialEnergy,
  socialWalletFor,
} from './socialResources'
import { hasPersonalAlliance } from './perception'
import { abandonRun, restoreRun, saveRun } from './persistence'
import { Roster } from './Roster'
import { BetrayalsCastProfile } from './BetrayalsCastProfile'
import { getCastleCharacter } from './characterPersonality'
import { NIGHT_SHIELD_COUNT, phaseGroupLabel, phaseLabel, phaseSubphaseLabel } from './seasonPhases'
import './season.css'
import './ceremonyActions.css'

const ChallengeGame = lazy(() => import('./BetrayalsChallengeGame'))
const CastleQaDialog =
  import.meta.env.DEV || import.meta.env.MODE === 'betrayals-qa'
    ? lazy(() =>
        import('./BetrayalsQaDialog').then(({ BetrayalsQaDialog }) => ({
          default: BetrayalsQaDialog,
        }))
      )
    : null
const legacySave = 'edition-local'
const legacyClaim = 'big-eye:betrayals:season:legacy-claimed'
const artBase = import.meta.env.BASE_URL + 'assets/betrayals/'
const castleExterior = artBase + 'castle-exterior.jpg'
const finaleOutro: PresentationCue[] = ['credits', 'promo']
const saveStorage = {
  getItem: getDurableItem,
  setItem(key: string, value: string) {
    if (!setDurableItem(key, value)) throw new Error('Betrayals save was unavailable.')
  },
}
const castlePhaseLabels: Partial<Record<Phase, [group: string, title: string]>> = {
  dawn: ['Morning', 'Breakfast'],
  immunity: ['Morning', 'Immunity Challenge'],
  'after-immunity': ['Midday', 'Lunch'],
  social: ['Afternoon', 'Around the Castle'],
  safety: ['Dusk', 'Safety Challenge'],
  'shield-deals': ['Evening', 'Before the Table'],
}

function titleFor(run: Run) {
  return (run.dayFlow?.castleDay && castlePhaseLabels[run.phase]?.[1]) || phaseLabel[run.phase]
}

function begin(
  name: string,
  realityMode: RealityPreset,
  portrait?: string,
  dramaMode = false,
  castleRolesPreview: CastleRolesPreview = 'off',
  reservation: WelcomeReservation = reserveSeason(),
  welcome = false
): Run {
  const grant =
    reservation.granted && reservation.accountId
      ? { accountId: reservation.accountId, seasonId: reservation.id }
      : undefined
  const rolePreview =
    (IS_BETRAYALS_QA_BUILD || (import.meta.env.DEV && !dramaMode)) && castleRolesPreview !== 'off'
  const castleRoles =
    castleRolesPreview === 'standard' && rolePreview ? false : dramaMode || rolePreview
  const previewCastleRole =
    rolePreview && castleRolesPreview !== 'standard' && castleRolesPreview !== 'random'
      ? castleRolesPreview
      : undefined
  return openDayFlow(
    startRun(
      { id: 'human', name: name.trim() || 'You', portrait },
      BETRAYALS_AI_POOL,
      { realityMode, ...(castleRoles ? { castleRoles: true } : {}) },
      {
        id: reservation.id,
        roleSeed: reservation.roleSeed,
        publicSeed: reservation.publicSeed,
        previewCastleRole,
        ruleset: 'balanced-v2',
        ...(welcome && { opening: firstSeasonOpening(grant) }),
      }
    )
  )
}

function restore(saveId: string): Run | null {
  const snapshot = restoreRun(saveStorage, saveId)
  if (snapshot.status !== 'ready') return null
  const run = snapshot.run
  // Offers saved before the cinematic was added still open at the knock.
  if (!run.presentation && run.private.recruitment?.pending?.targetId === run.humanId)
    return { ...run, presentation: ['recruitment-offer'] }
  return run
}

type InboxReads = { runId: string; ids: readonly string[] }

export type BetrayalsPlaytestSetup = {
  challengeKey?: string
  panel?: 'social' | 'inbox'
  guestId?: string
  allianceId?: string
  rechargeAd?: ReturnType<typeof useRewardedAd>
}

function restoreInboxReads(key: string): InboxReads | undefined {
  try {
    const saved = JSON.parse(getDurableItem(key) ?? 'null')
    if (
      typeof saved?.runId === 'string' &&
      Array.isArray(saved.ids) &&
      saved.ids.every((id: unknown) => typeof id === 'string')
    )
      return saved
  } catch {
    // A missing or invalid read receipt should never prevent opening the inbox.
  }
}

export default function BetrayalsScreen({
  profiles,
  playtestRun,
  playtestSetup,
}: {
  profiles?: BetrayalsProfileControls
  playtestRun?: Run
  playtestSetup?: BetrayalsPlaytestSetup
}) {
  const player = profiles?.player
  const consentProfileId = player
    ? JSON.stringify([player.id, player.accountId ?? null])
    : undefined
  const saveId = playtestRun?.id ?? (player ? 'profile-' + player.id : legacySave)
  const tutorialProgress = useBetrayalsTutorialProgress(saveId)
  const [run, setRun] = useState<Run | null>(() => restore(saveId) ?? playtestRun ?? null)
  const opening = run?.firstSeasonOpening
  const openingGuideScope = opening && run ? saveId + ':opening:' + run.id : undefined
  const openingGuideProgress = useBetrayalsTutorialProgress(openingGuideScope ?? saveId)
  const seats = run?.seats
  const humanId = run?.humanId
  const castNames = useMemo(
    () => (seats && humanId ? betrayalsCastNames(seats, humanId) : undefined),
    [seats, humanId]
  )
  const { t, castName, language } = useBetrayalsLanguage(castNames)
  const current = useRef(run)
  const [name, setName] = useState(() =>
    run?.phase === 'settled' ? (seats?.find(({ id }) => id === humanId)?.name ?? '') : ''
  )
  const [selected, setSelected] = useState<string>()
  const [castProfile, setCastProfile] = useState<{ runId: string; guestId: string }>()
  const [invitationBallot, setInvitationBallot] = useState<string>()
  const [spectatorSkipNotice, setSpectatorSkipNotice] = useState<string>()
  const [socialOpen, setSocialOpen] = useState(playtestSetup?.panel === 'social')
  const [socialEntry, setSocialEntry] = useState<
    | {
        guestId?: string
        action?: SocialEntry['kind']
        counterInteractionId?: string
        openingPact?: true
      }
    | undefined
  >(() => (playtestSetup?.guestId ? { guestId: playtestSetup.guestId } : undefined))
  const liveRechargeAd = useRewardedAd()
  const rechargeAd = playtestSetup?.rechargeAd ?? liveRechargeAd
  const recharging = useRef(false)
  const [rechargeNotice, setRechargeNotice] = useState<string>()
  const [incomingOpen, setIncomingOpen] = useState(playtestSetup?.panel === 'inbox')
  const [initialLiveIncoming, setInitialLiveIncoming] = useState<string>()
  const [replyNotice, setReplyNotice] = useState<{
    key: string
    interaction: IncomingInteraction
    room: BetrayalsLiveRoom
  }>()
  const [pulse, setPulse] = useState<PulseLocation>()
  const [homeOpen, setHomeOpen] = useState(false)
  const [seasonIntro, setSeasonIntro] = useState<{ id: string; audio?: SeasonOpeningAudio }>()
  const [finishedWelcomeFilm, setFinishedWelcomeFilm] = useState<string>()
  const [rolePrefetch, setRolePrefetch] = useState<{ runId: string; roleId: CastleRoleId }>()
  const [roleFilms, setRoleFilms] = useState<
    { runId: string; revision: number; roleId: CastleRoleId }[]
  >([])
  useEffect(() => () => seasonIntro?.audio?.pause(), [seasonIntro])
  const [revealedFinaleId, setRevealedFinaleId] = useState<string>()
  const [departureWalkId, setDepartureWalkId] = useState<string>()
  const [departureBetrayalId, setDepartureBetrayalId] = useState<string>()
  const pendingRoleReveal = useRef(
    run?.phase === 'role-reveal' && run.firstSeasonOpening ? run.id : undefined
  )
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [castleRolesPreview, setCastleRolesPreview] = useState<CastleRolesPreview>('off')
  const [castleRoleOpen, setCastleRoleOpen] = useState(false)
  const [qaOpen, setQaOpen] = useState(false)
  const [qaGame, setQaGame] = useState<{ challenge: string; key: string } | undefined>(() =>
    playtestRun && playtestSetup?.challengeKey
      ? {
          challenge: `${playtestRun.id}:${playtestRun.day}:${playtestRun.phase}`,
          key: playtestSetup.challengeKey,
        }
      : undefined
  )
  const [armedNightPower, setArmedNightPower] = useState<string>()
  const [directedVoter, setDirectedVoter] = useState<{ key: string; voterId: string }>()
  const [columbusPick, setColumbusPick] = useState<{ key: string; ids: string[] }>()
  const [playing, setPlaying] = useState(false)
  const [fireOpen, setFireOpen] = useState(false)
  const [broadcastAttempt, setBroadcastAttempt] = useState(0)
  const [countReady, setCountReady] = useState<string>()
  const [voteActionsTarget, setVoteActionsTarget] = useState<HTMLDivElement | null>(null)
  const [closedDiscussion, setClosedDiscussion] = useState<string>()
  const [conclaveProgress, setConclaveProgress] = useState<{ key: string; step: number }>()
  const [seenSealedIntro, setSeenSealedIntro] = useState<string>()
  const [saveIssue, setSaveIssue] = useState(false)
  const [openingBusy, setOpeningBusy] = useState(false)
  const [welcomeStart, setWelcomeStart] = useState<'checking' | 'unavailable'>()
  const [welcomeSignedIn, setWelcomeSignedIn] = useState<boolean>()
  const seasonStarting = useRef(false)
  const normalProfile = !!player && !playtestRun && !IS_BETRAYALS_QA_BUILD
  const canPlayWelcomeOpening =
    normalProfile &&
    !run &&
    !completedWelcomeOpening(saveId) &&
    !getDurableItem(runStorageKey(saveId)) &&
    castleRolesPreview === 'off'
  const playerSafety = usePlayerSafety()
  const canOfferWelcome =
    canPlayWelcomeOpening &&
    !profiles?.continueWithoutWelcomeOffer &&
    isPlayerSignInConfigured() &&
    !isPlayerSignInPreview() &&
    (!playerSafety || playerSafety.ageBand === 'adult')
  useEffect(() => {
    if (!canOfferWelcome) return
    let active = true
    void getCurrentPlayerAccount().then(
      (account) => {
        if (active) setWelcomeSignedIn(!!account)
      },
      () => {
        if (active) setWelcomeSignedIn(false)
      }
    )
    return () => {
      active = false
    }
  }, [canOfferWelcome])
  const [storeFocus, setStoreFocus] = useState<BetrayalsStoreFocus>()
  const [storeSection, setStoreSection] = useState<BetrayalsStoreSection>('home')
  const [shieldIssue, setShieldIssue] = useState<string>()
  const financialBusy = useRef(false)
  const mounted = useRef(true)
  const adInFlight = useRef<string | undefined>(undefined)
  const commerce = useBetrayalsCommerce()
  const access = getBetrayalsRunAccess(commerce, run)
  const introducing = openingInProgress(opening)
  const waitingForWelcomeFilm = awaitsOpeningFilm(opening?.beat)
  const showingWelcomeCinematic =
    !homeOpen && isOpeningCinematic(opening?.beat) && !waitingForWelcomeFilm
  const adBreak = useBetrayalsAdBreak({
    runId: run?.id,
    noAds: !commerce.ready || commerce.noAds,
    enabled: !homeOpen,
  })
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const rosterSection = useRef<HTMLElement>(null)
  const inboxReadsKey = 'big-eye:betrayals:inbox:' + saveId
  const [inboxReads, setInboxReads] = useState(() => restoreInboxReads(inboxReadsKey))
  const runId = run?.id
  const markIncomingRead = useCallback(
    (id: string) => {
      if (!runId) return
      setInboxReads((previous) => {
        const ids = previous?.runId === runId ? previous.ids : []
        return ids.includes(id) ? previous : { runId, ids: [...ids, id] }
      })
    },
    [runId]
  )
  useEffect(() => {
    if (inboxReads) setDurableItem(inboxReadsKey, JSON.stringify(inboxReads))
  }, [inboxReads, inboxReadsKey])

  const [banking, setBanking] = useState<{
    runId: string
    prize: NonNullable<Run['pendingChallengePrize']>
  }>()
  const bankedPrize = banking && banking.runId === run?.id ? banking.prize : undefined
  const queuedCue = run?.presentation?.[0]
  const showingChallengeResult =
    queuedCue === 'shield' ||
    queuedCue === 'safety-results' ||
    queuedCue === 'final-five' ||
    queuedCue === 'shared-chain-results'
  const prize = showingChallengeResult ? undefined : (run?.pendingChallengePrize ?? bankedPrize)
  const prizeBanked = Boolean(bankedPrize && !run?.pendingChallengePrize)
  const firstCue = prize ? undefined : queuedCue
  const playingOutro = !homeOpen && (firstCue === 'credits' || firstCue === 'promo')
  const revealingInitialRole = !homeOpen && run?.phase === 'role-reveal'
  const playingIntro =
    revealingInitialRole && (waitingForWelcomeFilm || (!opening && run.id === seasonIntro?.id))
  const utilities = useBetrayalsUtilities(
    homeOpen ? undefined : (prize?.phase ?? run?.phase),
    playing || playingOutro || revealingInitialRole || firstCue === 'departure',
    run?.options,
    player?.id
  )
  const liveChatEnabled =
    IS_BETRAYALS_LIVE_LOCAL || (IS_BETRAYALS_LIVE_HOSTED && canUseAdultServices())
  const systemReducedMotion = usePresentationReducedMotion()
  const playNightFilm = !utilities.preferences.reducedMotion && !systemReducedMotion
  useEffect(() => {
    if (!prizeBanked) return
    const timer = window.setTimeout(() => setBanking(undefined), playNightFilm ? 650 : 0)
    return () => window.clearTimeout(timer)
  }, [prizeBanked, playNightFilm])
  const roleFilmsEnabled =
    playNightFilm &&
    utilities.preferences.roleCinematics &&
    Boolean(run?.options.castleRoles) &&
    (access.dramaMode ||
      IS_BETRAYALS_QA_BUILD ||
      (import.meta.env.DEV && castleRolesPreview !== 'off'))
  const openingRole = roleFilmsEnabled && run ? castleRoleFor(run, run.humanId)?.roleId : undefined
  const playingHallVerdict = firstCue === 'great-hall-verdict'
  const playingRolePrefetch =
    roleFilmsEnabled &&
    revealingInitialRole &&
    !playingHallVerdict &&
    rolePrefetch?.runId === run.id
  const pendingRoleFilm = roleFilms[0]
  const playingRoleFilm =
    roleFilmsEnabled &&
    !homeOpen &&
    !firstCue &&
    !prize &&
    !adBreak.active &&
    !run?.pendingAdBreak &&
    pendingRoleFilm?.runId === run?.id &&
    pendingRoleFilm
  const finishSeasonIntro = useCallback(() => {
    setSeasonIntro(undefined)
    if (openingRole && runId) setRolePrefetch({ runId, roleId: openingRole })
  }, [openingRole, runId])
  const finishOriginalFilm = useCallback(() => {
    if (waitingForWelcomeFilm && runId) setFinishedWelcomeFilm(runId)
    else finishSeasonIntro()
  }, [waitingForWelcomeFilm, runId, finishSeasonIntro])
  const closeRolePrefetch = useCallback(() => setRolePrefetch(undefined), [])
  const prepareNightfall =
    playNightFilm && (run?.phase === 'table-reveal' || run?.phase === 'cocktail')
  const upcomingExterior = prepareNightfall && run ? castleNightShot(run, run.day) : undefined
  useEffect(() => {
    if (!upcomingExterior) return
    const { lit, unlit } = castleExteriorAngles[upcomingExterior]
    void preloadImage(lit)
    void preloadImage(unlit)
    if (upcomingExterior === 'courtyard') void preloadImage(clearMoonSky)
  }, [upcomingExterior])
  const motion = utilities.preferences.reducedMotion ? 'reduced' : undefined
  const portrait = profiles ? player?.portrait : getBetrayalsPortrait(utilities.preferences.lookId)
  const needsLook = Boolean(profiles && !portrait)
  const completedSeason = run?.phase === 'settled' && !firstCue
  const showHome = !run || homeOpen || needsLook || completedSeason
  useEffect(() => {
    if (!showHome || needsLook || shouldUseCompactSeasonOpening(!playNightFilm)) return
    // Warm the player and its first shots while the start screen is idle.
    const timer = window.setTimeout(() => {
      const base = import.meta.env.BASE_URL + 'assets/betrayals/season-intro/'
      void import('./BetrayalsSeasonOpeningFilm').catch(() => undefined)
      void preloadImage(base + 'approach.webp')
      void preloadImage(base + 'passage.webp')
    }, 750)
    return () => window.clearTimeout(timer)
  }, [showHome, needsLook, playNightFilm])
  useEffect(() => {
    if (!playingIntro || !waitingForWelcomeFilm) return
    const { cast, invitation, nova, ivy } = welcomeHallShots
    for (const picture of [cast, invitation, nova, ivy]) void preloadImage(picture)
  }, [playingIntro, waitingForWelcomeFilm])
  useGameMode(!showHome)
  useEffect(() => {
    if (
      !CastleQaDialog ||
      needsLook ||
      (showHome && !completedSeason) ||
      playing ||
      playingOutro ||
      run?.pendingChallengePrize ||
      prize
    )
      return
    function openQa(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === 'KeyD') {
        event.preventDefault()
        setQaOpen(true)
      }
    }
    window.addEventListener('keydown', openQa)
    return () => window.removeEventListener('keydown', openQa)
  }, [
    showHome,
    completedSeason,
    needsLook,
    playing,
    playingOutro,
    run?.pendingChallengePrize,
    prize,
  ])
  const bypassHotel =
    firstCue === 'death-letter' && !playNightFilm && run?.presentation?.includes('awakening')
  const presentationId = run && `${run.id}:${run.day}:${run.revision}:${firstCue}`
  const forestDecisionOpen = fireOpen || (playNightFilm && run?.lastTable?.blind === true)
  const forestRequest =
    !showHome && !prize && run ? finaleFilmRequest(run, forestDecisionOpen, portrait) : null
  const forestState = useFinaleFilm(forestRequest, !playNightFilm)
  const forestBroadcast =
    forestRequest && forestRequest.kind !== 'result' && forestState?.kind === 'broadcast'
  const votingOnCastleTV = forestBroadcast && forestRequest.kind === 'decision'
  const forestOverlay = forestRequest && !forestBroadcast
  const forestBallot = forestRequest?.kind === 'ballot' && forestState?.kind === 'ready'
  const soundtrackScene = resolveBetrayalsSoundtrackScene(
    run && prize ? { ...run, phase: prize.phase } : run,
    showHome,
    bypassHotel ? 'awakening' : firstCue,
    {
      finaleRevealed: firstCue === 'finale' && revealedFinaleId === presentationId,
      challengePlaying: playing,
      departureBetrayerRevealed:
        playNightFilm && firstCue === 'departure' && departureBetrayalId === presentationId,
      departureWalking:
        firstCue === 'departure' &&
        playNightFilm &&
        (departureWalkId === presentationId ||
          (forestRequest?.kind === 'exile' && forestState?.kind === 'ready')),
    }
  )
  const showingFinale = !showHome && firstCue === 'finale'
  useEffect(() => {
    if (showingFinale) prepareBetrayalsCredits()
  }, [showingFinale])

  const silenceSoundtrack = useBetrayalsSoundtrack(
    playingIntro || (revealingInitialRole && !showingWelcomeCinematic) || playingOutro
      ? null
      : soundtrackScene,
    !showHome && firstCue === 'departure' && playNightFilm,
    playingOutro && firstCue === 'credits'
  )
  const loyalRevealCue = betrayalsRoleRevealCue('loyal')
  const inRoleReveal = revealingInitialRole || (!showHome && firstCue === 'departure')
  useEffect(() => {
    if (inRoleReveal) return () => SoundManager.stop(loyalRevealCue)
  }, [inRoleReveal, loyalRevealCue, runId])

  function playCeremonyEffect(key: string, volume?: number) {
    if (key === loyalRevealCue && utilities.preferences.soundOn) silenceSoundtrack()
    if (key === betrayalsRoleRevealCue('betrayer')) SoundManager.stop(loyalRevealCue)
    utilities.playEffect(key, volume)
  }

  const playInitialRole = useEffectEvent((season: Run) => {
    const role = castleRoleFor(season, season.humanId) ? null : viewFor(season, season.humanId).role
    utilities.playEffect(betrayalsRoleRevealCue(role), 0.82)
  })
  useEffect(() => {
    if (
      showHome ||
      playingIntro ||
      showingWelcomeCinematic ||
      playingHallVerdict ||
      playingRolePrefetch ||
      run.phase !== 'role-reveal' ||
      pendingRoleReveal.current !== run.id
    )
      return
    pendingRoleReveal.current = undefined
    playInitialRole(run)
  }, [
    run,
    showHome,
    playingIntro,
    playingRolePrefetch,
    playingHallVerdict,
    showingWelcomeCinematic,
  ])

  function openIncoming(liveInteractionId?: string) {
    if (run?.phase === 'round-table') return
    utilities.playEffect('ui:navigate', 0.45)
    setSocialOpen(false)
    setPulse(undefined)
    setInitialLiveIncoming(liveInteractionId)
    setIncomingOpen(true)
  }

  function openSocial(
    guestId?: string,
    options?: { action?: SocialEntry['kind']; counterInteractionId?: string; openingPact?: true }
  ) {
    if (run?.phase === 'round-table') return
    utilities.playEffect('ui:navigate', 0.45)
    setIncomingOpen(false)
    setPulse(undefined)
    setSocialEntry({ guestId, ...options })
    setSocialOpen(true)
  }

  function openStore(section: BetrayalsStoreSection = 'home', product?: BetrayalsStoreFocus) {
    setStoreFocus(product)
    setStoreSection(section)
    setSocialOpen(false)
    setIncomingOpen(false)
    setPulse(undefined)
    if (run) setClosedDiscussion(run.id + ':' + run.day)
    utilities.openPanel('store')
  }

  function openUpgrade(product: BetrayalsStoreFocus) {
    openStore(betrayalsStoreSectionForProduct(product), product)
  }

  async function commit(
    updated: Run,
    claimLegacy = false,
    rewinding = false,
    expected?: Run | null
  ) {
    const before = current.current
    if (!mounted.current || before !== (expected === undefined ? run : expected)) return false
    // The Hall handoff only clears a visual cue. Ivy's exit is saved before it starts.
    const clearingHallVerdict =
      before?.presentation?.[0] === 'great-hall-verdict' &&
      before.revision === updated.revision &&
      !updated.presentation?.length
    const strict =
      !clearingHallVerdict &&
      (openingInProgress(before?.firstSeasonOpening) ||
        (!before && openingInProgress(updated.firstSeasonOpening)))
    const previousSave = strict ? getDurableItem(runStorageKey(saveId)) : null
    if (before && !rewinding) updated = syncOpeningProgress(before, updated)
    if (strict) setOpeningBusy(true)
    if (
      !rewinding &&
      before?.phase !== updated.phase &&
      (updated.phase === 'dawn' || updated.phase === 'final-challenge')
    ) {
      updated = openDayFlow(updated)
    }
    const cues = before && !rewinding ? presentationAfter(before, updated, playNightFilm) : []
    const presented = cues.length ? { ...updated, presentation: cues } : updated
    let next = rewinding
      ? presented
      : recordSeasonCheckpoints(
          before,
          recordBetrayalsEconomy(before, recordGameActivity(before, presented))
        )
    const ad = before && !rewinding ? getBetrayalsAdBreakAfter(before, next) : undefined
    if (ad) next = { ...next, pendingAdBreak: ad }
    current.current = next
    let saved = false
    try {
      saveRun(saveStorage, saveId, next)
      if (claimLegacy) saveStorage.setItem(legacyClaim, saveId)
      // A reload must resume a beat as soon as it is visible.
      saved = await flushDurablePersistence()
    } catch {
      // The current visit can continue when device storage is unavailable.
    }
    if (!mounted.current || current.current !== next) return saved
    if (strict) {
      setOpeningBusy(false)
      if (!saved) {
        current.current = before
        if (previousSave === null) removeDurableItem(runStorageKey(saveId))
        else setDurableItem(runStorageKey(saveId), previousSave)
        setSaveIssue(true)
        return false
      }
    }
    if (liveChatEnabled && rewinding) forgetBetrayalsLiveHistorySince(next.id, next.day)
    const beforeOpening = before?.firstSeasonOpening
    const nextOpening = next.firstSeasonOpening
    if (saved && normalProfile && nextOpening && before?.id !== next.id)
      recordWelcomeOpeningStarted(saveId, next.id)
    if (saved && beforeOpening && nextOpening && !rewinding) {
      const lessons: BetrayalsTutorialLesson[] = []
      if (
        beforeOpening.beat === 'role' &&
        (nextOpening.beat === 'breakfast' || nextOpening.beat === 'immunity')
      ) {
        lessons.push(next.private.betrayers.includes(next.humanId) ? 'betrayer' : 'loyal')
      }
      if (!beforeOpening.breakfastReply && nextOpening.breakfastReply)
        lessons.push('inbox', 'inbox-reply')
      if (beforeOpening.beat === 'breakfast' && nextOpening.beat === 'immunity')
        lessons.push('breakfast')
      if (beforeOpening.beat === 'immunity' && nextOpening.beat === 'lunch')
        lessons.push('immunity')
      if (nextOpening.beat === 'complete' && beforeOpening.beat === 'lunch') lessons.push('lunch')
      if (lessons.length) tutorialProgress.acknowledge(...lessons)
    }
    if (
      saved &&
      normalProfile &&
      !import.meta.env.DEV &&
      !rewinding &&
      nextOpening &&
      beforeOpening?.beat !== nextOpening.beat
    ) {
      trackBackendProductEvent(
        'betrayals_opening_milestone',
        {
          milestone: nextOpening.beat,
          opening_version: nextOpening.version,
          game_id: 'betrayals',
        },
        player.id
      )
    }
    if (!claimLegacy && !rewinding && next.phase === 'role-reveal' && before?.id !== next.id) {
      pendingRoleReveal.current = next.id
    }
    if (rewinding || before?.id !== next.id) {
      setRoleFilms([])
      setRolePrefetch(undefined)
    } else if (roleFilmsEnabled && before) {
      const films = roleCinematicsAfter(before, next)
      if (films.length) {
        setRoleFilms((queue) => [
          ...queue,
          ...films.map((roleId) => ({ runId: next.id, revision: next.revision, roleId })),
        ])
      }
    }
    setRun(next)
    const bankedPrize = before?.pendingChallengePrize
    if (
      !rewinding &&
      before?.id === next.id &&
      bankedPrize &&
      bankedPrize.amount > 0 &&
      !next.pendingChallengePrize &&
      next.pot === before.pot + bankedPrize.amount
    ) {
      utilities.playEffect('ui:risk_wheel_stop_and_bank', 0.72)
    }
    if (before?.id !== next.id) setHomeOpen(false)
    setSaveIssue(!saved)
    const phaseChanged = before?.phase !== next.phase || next.id !== before?.id
    if (
      phaseChanged ||
      before?.runoffIds !== next.runoffIds ||
      before?.private.recruitment?.ultimatumAnswer !== next.private.recruitment?.ultimatumAnswer ||
      before?.private.conclaveVote !== next.private.conclaveVote
    )
      setSelected(undefined)
    if (phaseChanged) {
      setCastleRoleOpen(false)
      if (
        next.phase !== 'settled' &&
        (before?.phase === 'table-reveal' || before?.phase === 'night-resolved')
      ) {
        utilities.playEffect('tv:ceremony_reveal', 0.72)
      } else if (next.phase === 'table-reveal' || next.phase === 'night-resolved') {
        if (!cues.includes('conclave-seal') && !cues.includes('recruitment-answer'))
          utilities.playEffect('tv:ceremony_impact', 0.57)
      }
      setSocialOpen(false)
      setIncomingOpen(false)
    }
    if (
      before?.phase !== next.phase ||
      nextOpening?.beat !== 'skipped' ||
      beforeOpening?.beat === 'skipped'
    )
      setPlaying(false)
    return saved
  }

  function prepareNewSeason(name: string, realityMode: RealityPreset, standard = false) {
    const active = current.current
    const saved = active ? undefined : restoreRun(saveStorage, saveId)
    const lastSeasonNumber = active
      ? (active.seasonNumber ?? 1)
      : saved?.status === 'empty'
        ? (saved.lastSeasonNumber ?? 0)
        : 0
    const seasonNumber = lastSeasonNumber + 1
    const playScore = utilities.preferences.musicOn && utilities.preferences.musicVolume > 0
    const welcome = canPlayWelcomeOpening && saved?.status === 'empty'
    const claimWelcome = welcome && canOfferWelcome && !standard
    const audio = playScore
      ? prepareSeasonOpeningAudio(seasonNumber, !playNightFilm, welcome)
      : undefined
    const reservation = reserveSeason()
    return async () => {
      if (
        seasonStarting.current ||
        active !== run ||
        active !== current.current ||
        financialBusy.current ||
        (active && pendingPaidNightShieldPurchase(active))
      )
        return
      seasonStarting.current = true
      try {
        let openingReservation = reservation
        if (claimWelcome) {
          setWelcomeStart('checking')
          try {
            openingReservation = await prepareWelcomeSeason(saveId, reservation)
          } catch {
            if (mounted.current) setWelcomeStart('unavailable')
            return
          }
        }
        if (!mounted.current || active !== current.current) return
        const granted = openingReservation.granted === true
        const next = {
          ...begin(
            name,
            granted ? WELCOME_REALITY_PRESET : realityMode,
            portrait,
            granted || (commerce.dramaMode && utilities.seasonOptions.castleRoles === true),
            castleRolesPreview,
            openingReservation,
            welcome
          ),
          seasonNumber,
        }
        setSeasonIntro({ id: next.id, audio })
        const saved = await commit(next)
        if (mounted.current) setWelcomeStart(!saved && claimWelcome ? 'unavailable' : undefined)
      } finally {
        seasonStarting.current = false
      }
    }
  }

  async function playOpeningAction(action: OpeningAction) {
    const active = current.current
    if (!active || active !== run) return
    const next = advanceOpening(active, commandToken(active), action)
    if (next === active || !(await commit(next))) return
    if (active.phase === 'role-reveal' && !isOpeningCinematic(next.firstSeasonOpening?.beat))
      finishSeasonIntro()
    const pactGuest = active.firstSeasonOpening?.pactGuest
    if (
      action.kind === 'pact' &&
      action.value === 'accept' &&
      pactGuest &&
      hasPersonalAlliance(next.social, next.humanId, pactGuest)
    ) {
      openSocial(pactGuest, { openingPact: true })
    }
  }

  const enterGreatHall = useEffectEvent(() => {
    void playOpeningAction({ kind: 'continue' })
  })
  useEffect(() => {
    if (playingIntro && waitingForWelcomeFilm && runId && finishedWelcomeFilm === runId)
      enterGreatHall()
  }, [playingIntro, waitingForWelcomeFilm, runId, finishedWelcomeFilm])

  async function leaveSeason(abandon: boolean, declineRewind = false) {
    const active = current.current
    if (!active || active !== run || financialBusy.current || recharging.current)
      return 'Wait for the current action to finish, then try again.'
    if (abandon && pendingPaidNightShieldPurchase(active))
      return 'Finish the pending Night Shield purchase in the Store first.'

    // Block delayed gameplay commands while the save or abandonment becomes durable.
    current.current = null
    const next = abandon
      ? null
      : declineRewind
        ? { ...active, seasonRewards: { ...active.seasonRewards, rewindDeclined: true } }
        : active
    let abandoned = false
    try {
      if (!next) {
        const rewards = betrayalsRewardEvents(active)
        if (rewards.length && profiles?.wallet && !(await profiles.wallet.claimRewards(rewards)))
          throw new Error('Wallet rewards could not be saved.')
        abandonRun(saveStorage, saveId, active)
        abandoned = true
      } else {
        saveRun(saveStorage, saveId, next)
      }
      if (!(await flushDurablePersistence())) throw new Error('Save was unavailable.')
    } catch {
      current.current = active
      // Replace an abandonment queued behind a failed storage write.
      if (abandoned) {
        try {
          saveRun(saveStorage, saveId, active)
        } catch {
          setSaveIssue(true)
        }
      }
      return abandon
        ? 'The castle could not end this season. Please try again.'
        : 'Your season could not be saved. Please try again.'
    }

    current.current = next
    if (mounted.current) {
      setRun(next)
      setSelected(undefined)
      setSocialOpen(false)
      setIncomingOpen(false)
      setPulse(undefined)
      setLeaveOpen(false)
      setSaveIssue(false)
      setHomeOpen(true)
    }
  }

  async function completeShieldPurchase(active: Run) {
    const pending = pendingPaidNightShieldPurchase(active)
    const wallet = profiles?.wallet
    if (!pending || !wallet || !mounted.current || current.current !== active) return
    // The pending run is the recovery record. Never debit unless it is durable.
    saveRun(saveStorage, saveId, active)
    if (!(await flushDurablePersistence()))
      throw new Error('Could not save this purchase. Please retry.')
    if (!mounted.current || current.current !== active) return
    const paid = await wallet.spend(pending.transactionId, PAID_NIGHT_SHIELD_PRICE, 'Night Shield')
    if (!mounted.current || current.current !== active) return
    if (paid === 'unavailable')
      throw new Error('Your Night Shield purchase is waiting for a saved wallet. Please retry.')
    const next =
      paid === 'paid'
        ? confirmPaidNightShieldPurchase(active, pending.transactionId)
        : cancelPendingPaidNightShieldPurchase(active, pending.transactionId)
    const saved = await commit(next, false, false, active)
    if (!saved)
      throw new Error(
        'Could not save the Night Shield. Your purchase will recover when you return.'
      )
    if (paid === 'insufficient') throw new Error('You need 3,000 Eyeros for a Night Shield.')
    setShieldIssue(undefined)
  }

  async function buyShield() {
    const active = current.current
    if (
      !active ||
      !profiles?.wallet ||
      active.pendingChallengePrize ||
      prize ||
      financialBusy.current ||
      active.presentation?.length ||
      active.pendingAdBreak
    )
      return
    const prepared = preparePaidNightShieldPurchase(
      active,
      commandToken(active),
      profiles.wallet.balance
    )
    if (prepared === active) return
    financialBusy.current = true
    try {
      if (!(await commit(prepared, false, false, active)))
        throw new Error('Could not save this purchase. No Eyeros have been charged.')
      const staged = current.current
      if (staged?.id === active.id) await completeShieldPurchase(staged)
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Your purchase could not be completed. Please retry.'
      if (mounted.current) setShieldIssue(message)
      throw error
    } finally {
      financialBusy.current = false
    }
  }

  async function reconcileWallet() {
    const active = current.current
    if (!mounted.current || !active || !profiles?.wallet || financialBusy.current) return
    financialBusy.current = true
    try {
      if (pendingPaidNightShieldPurchase(active)) await completeShieldPurchase(active)
      else if (betrayalsRewardEvents(active).length) {
        saveRun(saveStorage, saveId, active)
        const saved = await flushDurablePersistence()
        if (saved) {
          const credited = await profiles.wallet.claimRewards(betrayalsRewardEvents(active))
          if (mounted.current) setSaveIssue(!credited)
        }
      }
    } catch (error) {
      if (mounted.current) {
        setSaveIssue(true)
        if (pendingPaidNightShieldPurchase(active))
          setShieldIssue(
            error instanceof Error ? error.message : 'Please retry your Night Shield purchase.'
          )
      }
    } finally {
      financialBusy.current = false
      if (mounted.current && current.current !== active) void reconcileWallet()
    }
  }
  const reconcileWalletEffect = useEffectEvent(reconcileWallet)
  useEffect(() => {
    void reconcileWalletEffect()
  }, [run])

  const finishAdBreak = useEffectEvent(async () => {
    const active = current.current
    const event = active?.pendingAdBreak
    if (
      !active ||
      !event ||
      active.presentation?.length ||
      active.pendingChallengePrize ||
      prize ||
      homeOpen ||
      playing ||
      adInFlight.current
    )
      return
    adInFlight.current = event.runId + ':' + event.id
    try {
      const resume = await adBreak.requestBreak(event)
      const latest = current.current
      if (resume && latest?.id === event.runId && latest.pendingAdBreak?.id === event.id) {
        await commit({ ...latest, pendingAdBreak: undefined }, false, false, latest)
      }
    } finally {
      adInFlight.current = undefined
    }
  })
  useEffect(() => {
    void finishAdBreak()
  }, [run, homeOpen, playing, prize])

  const shieldOffer = paidNightShieldOffer(run, profiles?.wallet?.balance ?? 0)
  const market: BetrayalsStoreProps = {
    profileId: player?.id,
    profileName: player?.name,
    balance: profiles?.wallet?.balance ?? 0,
    transactions: profiles?.wallet?.transactions,
    onOpenProfile: profiles
      ? () => {
          utilities.closePanel()
          if (profiles.openWalletProfile) profiles.openWalletProfile()
          else profiles.openProfile()
        }
      : undefined,
    onOpenLooks: profiles
      ? () => {
          utilities.closePanel()
          profiles.openDressingRoom()
        }
      : undefined,
    onOpenLegal: profiles?.openAdvertisingPrivacy,
    shield: profiles?.wallet
      ? shieldOffer
      : { ...shieldOffer, available: false, reason: 'Select a profile to use Eyeros.' },
    onBuyShield: buyShield,
    focusProduct: storeFocus,
    section: storeSection,
    onSectionChange: (section) => {
      setStoreFocus(undefined)
      setStoreSection(section)
    },
  }

  async function claimSeasonRewind() {
    const active = current.current
    if (
      !active ||
      active !== run ||
      active.presentation?.length ||
      active.pendingAdBreak ||
      pendingPaidNightShieldPurchase(active)
    )
      return false

    const offer = rewindOffer(active)
    const restored = rewindSeason(active)
    if (!offer || !restored) return false
    setBroadcastAttempt((attempt) => attempt + 1)
    setSelected(undefined)
    setPulse(undefined)
    setClosedDiscussion(undefined)
    setCountReady(undefined)
    setConclaveProgress(undefined)
    setInboxReads((receipts) => {
      if (!receipts || receipts.runId !== active.id) return receipts
      return {
        ...receipts,
        ids: receipts.ids.filter((id) => {
          const [day, phase] = id.split(':')
          return (
            Number(day) < restored.day ||
            (offer.type === 'table' && Number(day) === restored.day && phase === 'social')
          )
        }),
      }
    })
    await commit(restored, false, true)
    return true
  }

  const omitNightFilm =
    !playNightFilm &&
    (firstCue === 'nightfall' ||
      firstCue === 'castle-wakes' ||
      firstCue === 'conclave-arrival' ||
      firstCue === 'conclave-shadow' ||
      firstCue === 'conclave-seal')
  const dismissNightFilm = useEffectEvent(() => {
    if (!run?.presentation || current.current !== run) return
    const rest = run.presentation.slice(1)
    void commit({ ...run, presentation: rest.length ? rest : undefined })
  })
  useEffect(() => {
    if (omitNightFilm) dismissNightFilm()
  }, [omitNightFilm, firstCue])

  if (showHome) {
    const saved =
      player?.portrait && !run && !getDurableItem(legacyClaim)
        ? restoreRun(saveStorage, saveId)
        : undefined
    const previous =
      saved?.status === 'empty' && !saved.lastSeasonNumber ? restore(legacySave) : null
    const resumeLegacy =
      previous && player && previous.phase !== 'settled'
        ? () =>
            void commit(
              {
                ...previous,
                seats: previous.seats.map((seat) =>
                  seat.id === previous.humanId
                    ? { ...seat, name: player.name, portrait: player.portrait }
                    : seat
                ),
              },
              true
            )
        : undefined

    const exitDay = run?.seats.find(({ id }) => id === run.humanId)?.exit?.day

    return (
      <>
        <BetrayalsHome
          utilities={utilities}
          profiles={profiles}
          market={market}
          onOpenStore={() => openStore()}
          onUpgrade={openUpgrade}
          name={name}
          onNameChange={setName}
          castleRolesPreview={
            IS_BETRAYALS_QA_BUILD ||
            (import.meta.env.DEV && !(commerce.dramaMode && utilities.seasonOptions.castleRoles))
              ? { value: castleRolesPreview, onChange: setCastleRolesPreview }
              : undefined
          }
          milestones={
            run
              ? {
                  runId: run.id,
                  dayReached: exitDay ?? run.day,
                  won: !!run.result && Object.hasOwn(run.result.payouts, run.humanId),
                  rewards: betrayalsRewardEvents(run),
                }
              : undefined
          }
          seasonState={run ? (run.phase === 'settled' ? 'settled' : 'active') : undefined}
          onReplayTutorial={() => {
            tutorialProgress.replay()
            if (openingGuideScope) openingGuideProgress.replay()
            utilities.updatePreferences({ tutorialOn: true })
            utilities.closePanel()
          }}
          firstSeasonOffer={
            canOfferWelcome
              ? {
                  signedIn: welcomeSignedIn,
                  status: welcomeStart,
                  onDismiss: () => setWelcomeStart(undefined),
                  prepareStandardSeason: () =>
                    prepareNewSeason(
                      player?.name ?? name,
                      commerce.realityMode ? utilities.seasonOptions.realityMode : 'off',
                      true
                    ),
                }
              : undefined
          }
          prepareNewSeason={() =>
            prepareNewSeason(
              player?.name ?? name,
              commerce.realityMode ? utilities.seasonOptions.realityMode : 'off'
            )
          }
          onReturnToSeason={() => setHomeOpen(false)}
          onResumeLegacy={resumeLegacy}
        />
        {CastleQaDialog && run && completedSeason && !needsLook && qaOpen && (
          <Suspense fallback={null}>
            <CastleQaDialog run={run} onClose={() => setQaOpen(false)} onSimulate={simulateQa} />
          </Suspense>
        )}
      </>
    )
  }

  function presentGuest<T extends { id: string; name: string }>(guest: T): T {
    const name = castName(guest.id, guest.name)
    return name === guest.name ? guest : { ...guest, name }
  }

  if (showingWelcomeCinematic) {
    return (
      <BetrayalsCastNamesContext value={castNames}>
        <BetrayalsFirstSeasonOpening
          run={run}
          motion={playNightFilm}
          busy={openingBusy}
          playEffect={utilities.playEffect}
          onAction={(action) => {
            if (
              opening?.beat !== 'blackout' &&
              opening?.beat !== 'answer' &&
              opening?.beat !== 'incident'
            )
              utilities.playEffect('ui:navigate', 0.3)
            void playOpeningAction(action)
          }}
          saveRetry={
            saveIssue && <p role="status">{t('This device could not save your progress.')}</p>
          }
        />
        <PortraitOrientationGuard />
      </BetrayalsCastNamesContext>
    )
  }

  if (playingIntro) {
    return (
      <>
        <BetrayalsSeasonOpening
          key={run.id}
          cast={run.seats.map(presentGuest)}
          seasonNumber={run.seasonNumber ?? 1}
          short={waitingForWelcomeFilm}
          reducedMotion={!playNightFilm}
          volume={utilities.preferences.musicOn ? utilities.preferences.musicVolume : 0}
          preparedAudio={seasonIntro?.audio}
          onComplete={finishOriginalFilm}
        />
        {waitingForWelcomeFilm && finishedWelcomeFilm === run.id && saveIssue && (
          <div className="betrayals-welcome-save" role="status">
            <p>{t('This device could not save your progress.')}</p>
            <button
              type="button"
              className="betrayals-ceremony-action--compact"
              disabled={openingBusy}
              onClick={() => void playOpeningAction({ kind: 'continue' })}
            >
              {t(welcomeCopy.retrySave)}
            </button>
          </div>
        )}
        <PortraitOrientationGuard />
      </>
    )
  }

  if (playingRolePrefetch && rolePrefetch) {
    return (
      <>
        <RoleCinematicGate roleId={rolePrefetch.roleId} prefetch onContinue={closeRolePrefetch} />
        <PortraitOrientationGuard />
      </>
    )
  }

  if (playingRoleFilm) {
    return (
      <>
        <RoleCinematicGate
          key={playingRoleFilm.revision + ':' + playingRoleFilm.roleId}
          roleId={playingRoleFilm.roleId}
          onContinue={() =>
            setRoleFilms((queue) => (queue[0] === playingRoleFilm ? queue.slice(1) : queue))
          }
        />
        <PortraitOrientationGuard />
      </>
    )
  }

  if (firstCue === 'credits' || firstCue === 'promo') {
    const finishOutro = () => {
      if (current.current !== run) return
      const rest = run.presentation?.slice(1)
      void commit({ ...run, presentation: rest?.length ? rest : undefined })
      if (!rest?.length) {
        setName(run.seats.find(({ id }) => id === run.humanId)?.name ?? '')
        utilities.closePanel()
        setHomeOpen(true)
      }
    }
    return (
      <>
        <BetrayalsSeasonOutro
          key={firstCue}
          clip={firstCue}
          volume={utilities.preferences.musicOn ? utilities.preferences.musicVolume : 0}
          onComplete={finishOutro}
        />
        <PortraitOrientationGuard />
      </>
    )
  }

  const token = commandToken(run)
  const human = run.seats.find(({ id }) => id === run.humanId)
  const participating = Boolean(human && !human.exit)
  const viewerId = participating ? run.humanId : null
  const castView = viewFor(run, viewerId)
  const view = { ...castView, seats: castView.seats.map(presentGuest) }
  const labels = new Map(view.seats.map(({ id, name }) => [id, name]))
  const label = (id: string) => labels.get(id) ?? 'Contestant'
  const pulseIntel = pulse && access.myPulse ? pulseView(run) : undefined
  const stage = prize?.phase ?? run.phase
  const showSpectatorSkip =
    human?.exit?.cause === 'ultimatum' &&
    !firstCue &&
    !run.pendingAdBreak &&
    !run.private.departurePower &&
    !['final-challenge', 'end-vote', 'final-banishment', 'settled'].includes(stage)
  const fireRules = fireRulesFor(run)
  const directLoyalReveal = run.ruleset === 'balanced-v2' && fireRules === 'loyal-sweep'
  const canChooseFire =
    !directLoyalReveal && participating && fireVoterIds(run).includes(run.humanId)
  const cue = firstCue
  const humanRole = human && (run.private.betrayers.includes(human.id) ? 'betrayer' : 'loyal')
  const castleRole = castleRoleFor(run, viewerId ?? run.private.departurePower?.guestId ?? null)
  const ownCastleRole = castleRoleFor(run, human?.id ?? null)
  const roleCard = ownCastleRole && {
    role: ownCastleRole,
    eligible: eligibleCastleRole(run, ownCastleRole.guestId, ownCastleRole.roleId),
    label,
    day: run.day,
  }
  const nightRole = !cue && viewerId ? nightCastleRoleFor(run, viewerId) : undefined
  const doctorChoice = nightRole?.roleId === 'doctor' || nightRole?.roleId === 'dark-angel'
  const nightPower = nightRole && !nightRole.targetIds ? nightRole.roleId : undefined
  const nightPowerKey = `${run.id}:${run.day}:${nightPower}`
  const nightPowerArmed = Boolean(nightPower && armedNightPower === nightPowerKey)
  const columbusChoice = nightRole?.roleId === 'columbus'
  const illusionistChoice = nightRole?.roleId === 'illusionist' && Boolean(nightRole.targetIds)
  const groupChoice = columbusChoice || illusionistChoice
  const groupSize = illusionistChoice ? ILLUSIONIST_GROUP_SIZE : columbusGroupSize(run)
  const columbusKey = `${run.id}:${run.day}`
  const columbusIds = columbusPick?.key === columbusKey ? columbusPick.ids : []
  const mayorChoice = !cue && viewerId ? mayorChoiceFor(run, viewerId) : false
  const castleDay = run.dayFlow?.castleDay
  const glance = castleGlance(run, t)
  const stageTitle = prize ? (getGame(prize.gameKey)?.title ?? 'Challenge prize') : titleFor(run)
  const stageGroup = (castleDay && castlePhaseLabels[stage]?.[0]) || phaseGroupLabel[stage]
  const atRoundTable = stage === 'round-table'
  const votePhase = atRoundTable || stage === 'final-banishment'
  const discussion = tableDiscussionOpen(run)
  const counting = Boolean(run.tableCount)
  const dayPower = !cue && viewerId ? dayCastleRole(run, viewerId) : undefined
  const tablePower =
    !cue &&
    viewerId &&
    !discussion &&
    roleTableOpen(run) &&
    (eligibleCastleRole(run, viewerId, 'politician')
      ? 'politician'
      : eligibleCastleRole(run, viewerId, 'bad-witch')
        ? 'bad-witch'
        : undefined)
  const sleepyTable = Boolean(
    viewerId && !cue && roleTableOpen(run) && eligibleCastleRole(run, viewerId, 'bad-witch')
  )
  const departure = run.private.departurePower
  const quietDay = Boolean(viewerId && introvertDay(run, viewerId))
  const roleActionKey = `${run.id}:${run.day}:${stage}:${dayPower?.roleId ?? tablePower}`
  const actionArmed = armedNightPower === roleActionKey
  const voterId = directedVoter?.key === roleActionKey ? directedVoter.voterId : undefined
  const conclave = getConclaveView(run, viewerId, selected, t, castName)
  const recruitment = recruitmentFor(run, viewerId)
  const recruitmentClaim = recruitmentClaimFor(run)
  const recruitmentOffer = !cue && recruitment?.kind === 'offer' ? recruitment : undefined
  const recruitmentChoice = recruitment?.kind === 'choose' ? recruitment : undefined
  const invitationAvailable = recruitmentChoice?.offerKind === 'invitation'
  const selectingInvitation = invitationAvailable && invitationBallot === run.id + ':' + run.day
  const recruitmentTargets =
    recruitmentChoice && (recruitmentChoice.offerKind === 'ultimatum' || selectingInvitation)
      ? recruitmentChoice.targetIds
      : undefined
  const conclaveChoice = Boolean(conclave || recruitmentTargets)
  const conclaveLines = conclave?.discussion ?? []
  const conclaveKey = `${run.id}:${run.day}`
  const conclaveStep = conclaveProgress?.key === conclaveKey ? conclaveProgress.step : 0
  const conclaveLine = selectingInvitation ? undefined : conclaveLines[conclaveStep]
  const invitationControl = invitationAvailable && !conclaveLine && (
    <button
      type="button"
      className="betrayals-ceremony-action--compact"
      aria-pressed={selectingInvitation}
      onClick={() => {
        setSelected(undefined)
        setInvitationBallot(selectingInvitation ? undefined : conclaveKey)
      }}
    >
      {selectingInvitation ? 'Return to murder ballot' : 'Invite a Loyal'}
    </button>
  )
  let subphase = prize ? 'Challenge prize' : phaseSubphaseLabel[stage]
  if (stage === 'night') {
    if (nightPower === 'good-witch') subphase = 'The Lullaby'
    else if (nightPower === 'illusionist') subphase = 'The False Letter'
    else if (groupChoice) subphase = illusionistChoice ? 'The Decoy' : 'The Circle'
    else if (nightRole) subphase = doctorChoice ? 'The Ward' : 'Beyond the Veil'
    else if (recruitmentOffer || recruitmentTargets) subphase = 'A Quiet Knock'
    else if (conclave)
      subphase = conclave.sealed
        ? 'The Sealed Ballot'
        : conclave.runoff
          ? 'The Last Name'
          : 'Ink & Ash'
  }
  const moveConclave = (step: number) => setConclaveProgress({ key: conclaveKey, step })
  const targets =
    (departure ? run.seats.filter(({ exit }) => !exit).map(({ id }) => id) : undefined) ??
    (actionArmed && dayPower?.targets.length ? dayPower.targets : undefined) ??
    (tablePower === 'politician' && actionArmed
      ? voterId
        ? eligibleBanishmentTargets(run, voterId)
        : run.seats
            .filter(
              ({ id, exit }) =>
                !exit && id !== run.humanId && eligibleBanishmentTargets(run, id).length
            )
            .map(({ id }) => id)
      : undefined) ??
    nightRole?.targetIds ??
    (votePhase && !discussion && !counting
      ? tableTargets(run, run.humanId)
      : conclaveLine
        ? []
        : (recruitmentTargets ?? conclave?.targetIds ?? []))
  const field = challengeContestantIds(run)
  const canPlay = field.includes(run.humanId)
  const qaChallenge = `${run.id}:${run.day}:${stage}`
  const qaGameKey = CastleQaDialog && qaGame?.challenge === qaChallenge ? qaGame.key : undefined
  const game = challengeGame(run, qaGameKey)
  const challengeName = game?.title ?? 'Challenge'
  const activeCast = view.seats.filter(({ exit }) => !exit)
  const countKey = [run.id, run.day, stage, activeCast.length, run.tableCount?.round].join(':')
  const selectedSeat = view.seats.find(({ id }) => id === selected)
  const isTarget = !!selected && targets.includes(selected)
  const canInspectCast = !cue && !departure
  const browsingCast =
    canInspectCast &&
    !actionArmed &&
    !targets.length &&
    [
      'dawn',
      'social',
      'immunity',
      'after-immunity',
      'safety',
      'shield-deals',
      'cocktail',
      'settled',
    ].includes(stage)
  const profileGuest =
    canInspectCast && castProfile?.runId === run.id
      ? view.seats.find(({ id }) => castProfile.guestId === id)
      : undefined
  const profileCharacter = profileGuest && getCastleCharacter(profileGuest.id)
  const profileConfidence =
    profileGuest &&
    run.castleMoments?.some(
      ({ contactId, response }) => contactId === profileGuest.id && response?.confidence
    )
      ? profileCharacter?.confidence.en
      : undefined
  const investigate = (action: InvestigationAction) => {
    const product = investigationProductFor(action)
    if (!commerce[product]) return openUpgrade(product)
    void apply((active) => applyInvestigationAction(active, token, action))
  }
  const investigation = {
    open: investigationOpen(run),
    remaining: observationsRemaining(run),
    profile: (id: string) => profileForGuest(run, id),
    reason: (action: InvestigationAction) => investigationActionReason(run, action),
    act: investigate,
    openPulse: (guestId?: string) => {
      if (guestId && !access.myPulse) return openUpgrade('myPulse')
      utilities.playEffect('ui:navigate', 0.45)
      setSocialOpen(false)
      setIncomingOpen(false)
      setPulse({ tab: guestId ? 'Intel' : 'Today', guestId })
    },
  }
  const conversation = participating ? getSocialView(run, run.humanId) : []
  const lead = leadForPlayer(run)
  const recent = conversation
    .filter((entry) => entry.day === run.day && entry.actorId === run.humanId)
    .at(-1)
  const ordinaryMoves = socialMoveKinds(run)
  const betrayerContacts = betrayerSocialContacts(run)
  const roleQuestionGuests = activeCast
    .filter(({ id }) => canAskSpecialRole(run, id, access.dramaMode))
    .map(({ id }) => id)
  const moveKinds =
    access.dramaMode && revealableCastleRole(run)
      ? [...ordinaryMoves, 'reveal-castle-role' as const]
      : [...ordinaryMoves]
  if (roleQuestionGuests.length) moveKinds.push('ask-special-role')
  const canSocialize = participating && !quietDay && moveKinds.length > 0
  const socialResources = socialWalletFor(run, run.humanId)
  const liveActionGuests = activeCast
    .filter(({ id }) => id !== run.humanId)
    .map(({ id, name }) => ({ id, name, displayName: castName(id, name) }))
  const incoming = getIncomingInteractions(run, t)
  function respondInInbox(id: string, answer: IncomingAction) {
    const choice = CASTLE_CHOICES.find((choice) => choice === answer)
    if (
      choice &&
      incoming.some((entry) => entry.id === id && entry.kind === 'castle-moment') &&
      !access.realityMode &&
      isPremiumCastleChoice(choice)
    )
      return openUpgrade('realityMode')
    return apply((active) => respondToIncomingInteraction(active, token, id, answer))
  }
  const inboxCanRecharge =
    participating &&
    incoming.some(
      ({ response, castleMoment }) =>
        !response && castleMoment?.options.some(({ cost }) => cost.energy > 0)
    )
  const pendingIncoming = incoming.filter(({ response }) => !response)
  const requiredReply = pendingIncoming.some(({ required }) => required)
  const readIncoming = new Set(inboxReads?.runId === run.id ? inboxReads.ids : [])
  const unreadIncoming = pendingIncoming.filter(({ id }) => !readIncoming.has(id))

  const liveRoomForIncoming = (interaction: IncomingInteraction) => {
    if (!liveChatEnabled || !canSocialize || cue || !canDiscussIncomingInLive(interaction))
      return null
    const room = buildBetrayalsLivePrivateRoom(run, interaction.speaker.id, language)
    return (
      room && {
        ...room,
        consentProfileId,
        revision: run.revision,
        context:
          'You started this conversation with the following message to the player: ' +
          t(interaction.text) +
          ' ' +
          room.context,
      }
    )
  }

  const liveIncomingWindow = 'live-window:' + run.day + ':' + stage
  const liveIncomingKey = run.id + ':' + liveIncomingWindow
  const pinnedNotice = replyNotice?.key === liveIncomingKey ? replyNotice : undefined
  const liveIncomingNotice =
    liveChatEnabled &&
    canSocialize &&
    !introducing &&
    !cue &&
    !socialOpen &&
    !incomingOpen &&
    !prize &&
    !qaOpen &&
    !pulse &&
    !leaveOpen &&
    !castleRoleOpen &&
    !utilities.panel &&
    !adBreak.active &&
    !pendingPaidNightShieldPurchase(run) &&
    (pinnedNotice || !readIncoming.has(liveIncomingWindow))
      ? pinnedNotice
        ? {
            room: pinnedNotice.room,
            interaction: incoming.find(({ id }) => id === pinnedNotice.interaction.id) ?? {
              ...pinnedNotice.interaction,
              response: run.incomingResponses?.[pinnedNotice.interaction.id],
            },
          }
        : [...unreadIncoming]
            .sort((a, b) => Number(Boolean(b.required)) - Number(Boolean(a.required)))
            .map((interaction) => ({ interaction, room: liveRoomForIncoming(interaction) }))
            .find(({ room }) => room)
      : undefined
  const availableRewind = rewindOffer(run)
  const rewindTarget =
    prize ||
    qaOpen ||
    cue ||
    run.pendingAdBreak ||
    adBreak.active ||
    departure ||
    (stage === 'night-resolved' &&
      run.private.pendingNight?.targetId === run.humanId &&
      !run.private.pendingNight.blocked &&
      castleRole &&
      (castleRole.roleId === 'last-will' || castleRole.roleId === 'kamikaze') &&
      eligibleCastleRole(run, castleRole.guestId, castleRole.roleId))
      ? undefined
      : availableRewind?.checkpoint.phase === 'final-challenge'
        ? 'final-challenge'
        : availableRewind?.type
  const showSealedBallot = Boolean(
    conclave?.sealed &&
    !cue &&
    !requiredReply &&
    !run.pendingAdBreak &&
    !adBreak.active &&
    !pendingPaidNightShieldPurchase(run)
  )
  const sealedIntro = showSealedBallot && playNightFilm && seenSealedIntro !== conclaveKey
  const sealedVerdict =
    cue === 'conclave-seal' && run.private.pendingNight?.sealedBallot?.voterId === viewerId
  const openingConclave = sealedIntro
    ? 'sealed'
    : cue === 'conclave-arrival' && conclaveChoice
      ? !run.private.humanConclaveGuestIds?.length
        ? 'first'
        : 'return'
      : undefined
  const conclaveVerdict =
    cue === 'conclave-seal' ? describeConclaveVerdict(run, viewerId, t, castName) : undefined
  const visibleConclaveGuests =
    (conclaveChoice || conclaveVerdict) && !showSealedBallot && !sealedVerdict
      ? conclaveGuests(run, viewerId).map(presentGuest)
      : []
  const conclaveRoom =
    liveChatEnabled &&
    participating &&
    !cue &&
    !nightRole &&
    !requiredReply &&
    !run.pendingAdBreak &&
    !adBreak.active &&
    !pendingPaidNightShieldPurchase(run) &&
    !recruitmentTargets &&
    conclaveLine
      ? buildBetrayalsLiveConclaveRoom(run, conclave, visibleConclaveGuests, language, castName)
      : undefined
  const conclaveLiveRoom = conclaveRoom && { ...conclaveRoom, consentProfileId }
  const showConclaveDialog =
    !prize &&
    !qaOpen &&
    !departure &&
    Boolean(
      showSealedBallot ||
      (recruitmentTargets && !cue) ||
      conclaveLiveRoom ||
      (playNightFilm &&
        ((conclaveChoice && !conclave?.sealed && (!cue || openingConclave)) || conclaveVerdict))
    )
  const shownCue = bypassHotel ? 'awakening' : cue
  const discussionKey = run.id + ':' + run.day
  const discussionVisible =
    !prize && discussion && !cue && !qaOpen && closedDiscussion !== discussionKey
  const tableRoom =
    liveChatEnabled && participating && discussionVisible
      ? buildBetrayalsLiveTableRoom(run, language, t, castName)
      : undefined
  const tableLiveRoom = tableRoom && { ...tableRoom, consentProfileId }
  const cinematicSource =
    shownCue &&
    !forestOverlay &&
    !forestBroadcast &&
    !showConclaveDialog &&
    !omitNightFilm &&
    shownCue !== 'fire-verdict' &&
    shownCue !== 'safety-results' &&
    shownCue !== 'sunrise'
      ? cinematicFor(run, shownCue, viewerId, castleExterior, t, castName)
      : undefined
  const cinematic = cinematicSource && {
    ...cinematicSource,
    cast: cinematicSource.cast?.map(presentGuest),
    subject: cinematicSource.subject && presentGuest(cinematicSource.subject),
    winners: cinematicSource.winners?.map(presentGuest),
    revealedBetrayers: cinematicSource.revealedBetrayers?.map(presentGuest),
    recruitment: cinematicSource.recruitment && {
      ...cinematicSource.recruitment,
      recruiter:
        cinematicSource.recruitment.recruiter &&
        presentGuest(cinematicSource.recruitment.recruiter),
    },
  }
  const compactExit =
    cinematic &&
    (utilities.preferences.reducedMotion ||
      (!playNightFilm && shownCue === 'death-letter' && castleDay)) &&
    (shownCue === 'departure' || shownCue === 'death-letter' || shownCue === 'elimination')
  const pendingNight = run.private.pendingNight
  const nightEffect = pendingNight?.castleEffect?.kind
  const cursedArrival =
    viewerId &&
    stage === 'dawn' &&
    run.private.castleRoles?.find(
      ({ guestId, used }) =>
        used?.roleId === 'cursed' &&
        used.day === run.day - 1 &&
        (guestId === viewerId || view.teammateIds.includes(guestId))
    )
  const mourning =
    (stage === 'dawn' || stage === 'final-challenge') &&
    run.lastDawn?.day === run.day &&
    !!run.lastDawn.eliminatedId
  const openWeather = shownCue === 'sunrise' || (stage === 'night-resolved' && !cue && !castleDay)
  const announcedNightId =
    stage === 'night-resolved' &&
    pendingNight &&
    !pendingNight.blocked &&
    (pendingNight.filmPlayed || pendingNight.targetId === run.humanId)
      ? (pendingNight.targetId ?? undefined)
      : undefined

  function getRosterSeat(id: string) {
    return (
      Array.from(rosterSection.current?.querySelectorAll<HTMLElement>('[data-seat-id]') ?? []).find(
        (seat) => seat.dataset.seatId === id
      ) ?? null
    )
  }

  function finishCue(completion?: CinematicCompletion) {
    const active = current.current
    if (!active?.presentation || active.presentation !== run?.presentation) return
    const playedHotel = cue === 'death-letter' && !bypassHotel && completion === 'played'
    const showedNightOutcome =
      cue === 'death-letter' &&
      active.phase === 'night-resolved' &&
      (playedHotel || active.dayFlow?.castleDay)
    const queued = active.presentation.slice(1)
    const keepMorningReactions = queued.includes('final-five')
    const rest =
      !keepMorningReactions && (bypassHotel || playedHotel)
        ? queued.filter((beat) => beat !== 'awakening')
        : queued
    const presented =
      cue === 'conclave-arrival' && playNightFilm ? rememberHumanConclave(active) : active
    const night = presented.private.pendingNight
    const privateState =
      showedNightOutcome && night
        ? { ...presented.private, pendingNight: { ...night, filmPlayed: true } }
        : presented.private
    void commit({
      ...presented,
      private: privateState,
      fireVotes: cue === 'fire-verdict' ? undefined : active.fireVotes,
      presentation: cue === 'finale' ? finaleOutro : rest.length ? rest : undefined,
    })
  }

  async function claimSafetyWinners() {
    const active = current.current
    if (!active || active !== run) return false
    const revealed = revealSafetyWinners(active, token)
    if (revealed === active) return false
    await commit(revealed)
    return true
  }

  function apply(transform: (active: Run) => Run, during?: 'recruitment-offer') {
    const active = current.current
    if (
      !active ||
      active.pendingChallengePrize ||
      prize ||
      (active.presentation?.length &&
        !(active.presentation.length === 1 && active.presentation[0] === during)) ||
      active.pendingAdBreak ||
      pendingPaidNightShieldPurchase(active) ||
      active.id !== token.runId ||
      active.revision !== token.revision
    ) {
      return
    }
    const next = transform(active)
    if (next !== active) return commit(next)
  }

  function applyAtTable(transform: (active: Run, command: CommandToken) => Run) {
    const active = current.current
    if (
      !active ||
      active.id !== token.runId ||
      active.day !== run?.day ||
      (run.tableDeadline !== undefined && active.tableDeadline !== run.tableDeadline) ||
      !tableDiscussionOpen(active) ||
      active.presentation?.length ||
      active.pendingAdBreak ||
      active.pendingChallengePrize ||
      pendingPaidNightShieldPurchase(active) ||
      prize
    )
      return
    // The clock or a Live reply may have been saved since the table controls rendered.
    const updated = transform(active, commandToken(active))
    if (updated !== active) return commit(updated, false, false, active)
  }

  function skipSeasonChallenge(active: Run): Run {
    const simulatedGame = challengeGame(active)
    if (!simulatedGame) return active
    const field = scoreField(active, simulatedGame, undefined, commerce.premiumGames)
    const result = resolveChallenge(
      active,
      commandToken(active),
      field,
      simulatedGame.key,
      simulatedGame.publicResults,
      active.phase === 'final-challenge' && simulatedGame.key === 'chainOfGreed'
        ? simulateSharedChainBank(active, simulatedGame)
        : undefined,
      false,
      active.prizeRulesVersion === 2
        ? collectChallengePrizeEvidence(active, simulatedGame, undefined, commerce.premiumGames)
        : undefined
    )
    return bankChallengePrize(result, commandToken(result))
  }

  async function simulateQa(advance: QaAdvance | 'replay-ending') {
    const active = current.current
    if (!CastleQaDialog || !active || active !== run || financialBusy.current || recharging.current)
      return 'Wait for the current action to finish, then try again.'
    if (pendingPaidNightShieldPurchase(active))
      return 'Finish the pending Night Shield purchase first.'
    try {
      if (advance === 'replay-ending') {
        if (!active.result) return 'Finish the season to replay the ending.'
        setQaOpen(false)
        await commit(
          {
            ...active,
            revision: active.revision + 1,
            presentation: ['finale', 'credits', 'promo'],
          },
          false,
          true,
          active
        )
        setHomeOpen(false)
        return ''
      }
      const { simulateCastleQa } = await import('./castleQa')
      if (current.current !== active || financialBusy.current || recharging.current)
        return 'The season changed. Try again.'
      const next = simulateCastleQa(
        active,
        advance,
        (before, after) => presentationAfter(before, after, playNightFilm),
        skipSeasonChallenge
      )
      if (!next) return 'This season could not reach the selected point. Your save is unchanged.'
      const saved = await commit(next, false, true, active)
      setArmedNightPower(undefined)
      setDirectedVoter(undefined)
      return saved ? 'Simulation saved.' : 'Simulation finished. The save could not be confirmed.'
    } catch {
      return 'Simulation could not finish.'
    }
  }

  async function followFinale() {
    const { simulateCastleQa } = await import('./castleQa')
    const active = current.current
    if (!active || active !== run) return
    const next = simulateCastleQa(
      active,
      'final-challenge',
      (before, after) => presentationAfter(before, after, playNightFilm),
      skipSeasonChallenge
    )
    if (next && (await commit(next, false, true, active))) return
    setSpectatorSkipNotice(active.id)
  }

  async function watchEnergyRecharge(
    source: 'social' | 'inbox' | 'live',
    verification?: { customData: string }
  ): Promise<boolean> {
    const offered = current.current
    if (
      recharging.current ||
      !offered ||
      offered !== run ||
      !(source === 'inbox' ? inboxCanRecharge : source === 'live' || canSocialize) ||
      !canRechargeSocialEnergy(offered, !verification) ||
      pendingPaidNightShieldPurchase(offered)
    )
      return false

    recharging.current = true
    setRechargeNotice(undefined)
    try {
      const earned = verification
        ? await rechargeAd.request(BETRAYALS_SOCIAL_RECHARGE_PLACEMENT, verification)
        : await rechargeAd.request(BETRAYALS_SOCIAL_RECHARGE_PLACEMENT)
      const active = current.current
      if (
        !mounted.current ||
        !active ||
        active.id !== offered.id ||
        active.day !== offered.day ||
        pendingPaidNightShieldPurchase(active)
      )
        return false
      if (!earned) {
        setRechargeNotice(getAdAvailabilityMessage() ?? 'The ad did not finish. Please try again.')
        return false
      }
      const next =
        source === 'live'
          ? rechargeLiveSocialEnergy(active, !!verification)
          : rechargeSocialEnergy(active, source)
      if (next === active) return false
      await commit(next, false, false, active)
      return true
    } catch {
      if (mounted.current) setRechargeNotice('The ad reward could not be completed.')
      return false
    } finally {
      recharging.current = false
    }
  }

  function energyRechargeOffer(source: 'social' | 'inbox') {
    return {
      watch: () => watchEnergyRecharge(source),
      pending: rechargeAd.pending,
      dailyLimit: rechargeAd.dailyLimitReached(BETRAYALS_SOCIAL_RECHARGE_PLACEMENT),
      notice: rechargeNotice,
    }
  }

  const inboxRecharge =
    inboxCanRecharge && canRechargeSocialEnergy(run) ? energyRechargeOffer('inbox') : undefined
  const liveRecharge: LiveRecharge = {
    watch: (verification) => watchEnergyRecharge('live', verification),
    pending: rechargeAd.pending,
    dailyLimit: rechargeAd.dailyLimitReached(BETRAYALS_SOCIAL_RECHARGE_PLACEMENT),
    available: rechargeAd.available(BETRAYALS_SOCIAL_RECHARGE_PLACEMENT),
  }

  function confirmNightRole() {
    void apply((active) => {
      if (nightPowerArmed) return resolveNightCastleRole(active, token, true)
      if (groupChoice && columbusIds.length)
        return resolveNightCastleRole(active, token, columbusIds)
      const targetId = isTarget ? selected : undefined
      const answered = resolveNightCastleRole(active, token, targetId)
      if (answered === active || (targetId && !doctorChoice)) return answered
      return resolveConclave(answered, commandToken(answered))
    })
    if (nightPowerArmed) setArmedNightPower(undefined)
    if (groupChoice) setColumbusPick(undefined)
    setSelected(undefined)
  }

  function advanceConclave(doubleVote = false) {
    if (conclaveLine) {
      moveConclave(conclaveStep + 1)
      return
    }
    const locked = apply((active) => {
      const attended = conclave?.sealed ? active : rememberHumanConclave(active)
      const next = resolveConclave(attended, token, selected, doubleVote, selectingInvitation)
      return next === attended ? active : next
    })
    if (selectingInvitation && locked)
      void locked.then(() => {
        setSelected(undefined)
        setInvitationBallot(undefined)
      })
  }

  function end(continueVoting: boolean) {
    const locked = apply((active) =>
      resolveEndVote(active, token, fireBallots(active, continueVoting ? 'banish' : 'end'))
    )
    if (locked) void locked.then(() => setFireOpen(false))
  }

  async function finishChallenge(
    score?: number,
    tieBreak?: number,
    completion?: ReactMinigameCompletion,
    voluntaryForfeit = false
  ) {
    if (!game) return false
    return (
      (await apply((active) =>
        resolveChallenge(
          active,
          token,
          scoreField(
            active,
            game,
            score === undefined ? undefined : { score, tieBreak, completion },
            completion?.prizeEvidence?.vip ?? commerce.premiumGames
          ),
          game.key,
          game.publicResults,
          active.phase === 'final-challenge' && game.key === 'chainOfGreed'
            ? (score ??
                (active.prizeRulesVersion === 2 ? simulateSharedChainBank(active, game) : 0))
            : undefined,
          voluntaryForfeit,
          active.prizeRulesVersion === 2
            ? collectChallengePrizeEvidence(active, game, completion, commerce.premiumGames)
            : undefined
        )
      )) ?? false
    )
  }

  function bankPrize() {
    const active = current.current
    if (
      !active?.pendingChallengePrize ||
      active !== run ||
      active.pendingChallengePrize.id !== prize?.id
    )
      return
    const next = bankChallengePrize(active, token)
    if (next === active) return
    const receipt = active.pendingChallengePrize
    const animate = () => {
      if (playNightFilm && receipt.amount > 0) setBanking({ runId: active.id, prize: receipt })
    }
    if (introducing)
      void commit(next).then((saved) => {
        if (saved) animate()
      })
    else {
      animate()
      void commit(next)
    }
  }

  function saveEnergyForSafety() {
    if (!game) return
    apply((active) => {
      const prepared = chooseFatiguedSafety(active)
      if (prepared === active) return active
      return resolveChallenge(
        prepared,
        commandToken(prepared),
        scoreField(prepared, game, undefined, commerce.premiumGames),
        game.key,
        game.publicResults,
        undefined,
        false,
        prepared.prizeRulesVersion === 2
          ? collectChallengePrizeEvidence(prepared, game, undefined, commerce.premiumGames)
          : undefined
      )
    })
  }

  const tutorialAvailable =
    !prize &&
    utilities.preferences.tutorialOn &&
    participating &&
    !playtestRun &&
    !utilities.panel &&
    !pulse &&
    !leaveOpen &&
    !castleRoleOpen &&
    !qaOpen &&
    !rewindTarget &&
    !adBreak.active &&
    !run.pendingAdBreak &&
    !pendingPaidNightShieldPurchase(run)

  function showTutorial(guided: boolean, lessons: (BetrayalsTutorialLesson | undefined)[]) {
    if (!tutorialAvailable || (!guided && introducing)) return null
    const progress = guided && introducing ? openingGuideProgress : tutorialProgress
    const lesson = lessons.find((id) => id && !progress.seen.has(id))
    if (!lesson) return null

    return (
      <BetrayalsTutorial
        key={lesson}
        lesson={lesson}
        guided={guided}
        onDismiss={() => progress.acknowledge(lesson)}
        onSkip={() => utilities.updatePreferences({ tutorialOn: false })}
      />
    )
  }

  function tutorialAt(...lessons: (BetrayalsTutorialLesson | undefined)[]) {
    return showTutorial(false, lessons)
  }

  function guidedTutorialAt(...lessons: (BetrayalsTutorialLesson | undefined)[]) {
    return showTutorial(true, lessons)
  }

  if (playing && (canPlay || stage === 'final-challenge') && game) {
    return (
      <BetrayalsCastNamesContext value={castNames}>
        <BetrayalsChallengeStage
          key={run.id + ':' + run.revision}
          title={stageTitle}
          game={game}
          prizePhase={run.prizeRulesVersion === 2 ? stage : undefined}
          loyalSweep={Boolean(run.loyalSweep)}
          recoveringResult={Boolean(readChallengeRewind(challengeRewindKey(run, game)))}
          premiumGames={commerce.premiumGames}
          motion={motion}
          tutorial={tutorialAt('challenge-rules')}
          onForfeit={() => finishChallenge(undefined, undefined, undefined, true)}
        >
          <Suspense
            fallback={
              <p role="status">
                {t('Loading')} {challengeName}…
              </p>
            }
          >
            <ChallengeGame
              run={run}
              game={game}
              premiumGames={commerce.premiumGames}
              onFinish={finishChallenge}
            />
          </Suspense>
        </BetrayalsChallengeStage>
        <PortraitOrientationGuard />
      </BetrayalsCastNamesContext>
    )
  }

  let message: ReactNode = null
  let detail: ReactNode = null
  let spectatorRules: ReactNode = null
  let play: NonNullable<BetrayalsDockProps['play']>
  const outcome = run.lastTable
  const tableExit = outcome
    ? view.seats.find(({ id }) => id === outcome.banishedId)?.exit
    : undefined
  const banishment = outcome
    ? t('{name} was banished.', { name: label(outcome.banishedId) }) +
      (tableExit?.revealedRole
        ? ' ' + t(tableExit.revealedRole === 'betrayer' ? 'A Betrayer.' : 'A Loyal.')
        : '')
    : undefined
  const enteredFinaleByBanishment = stage === 'final-challenge' && tableExit?.day === run.day
  const visibleShieldResults = view.publicNightShieldWinnerIds.length > 0
  const tableFeed =
    !cue && (counting || (stage === 'round-table' && !run.runoffIds && run.tableSway)) ? (
      <RoundTableFeed
        key={counting ? countKey : run.id + ':debate:' + run.day}
        run={run}
        reducedMotion={utilities.preferences.reducedMotion}
        onCountComplete={() => setCountReady(countKey)}
        actionsTarget={forestBallot ? undefined : voteActionsTarget}
      />
    ) : undefined
  switch (stage) {
    case 'role-reveal':
      message = view.role === 'betrayer' ? 'You are a Betrayer.' : 'You are a Loyal.'
      if (roleCard) detail = <CastleRoleCard {...roleCard} />
      else if (run.options.castleRoles) detail = 'Three guests hold Castle Roles.'
      play = {
        label: opening?.hallMurder === 'revealed' ? 'Go to Immunity Challenge' : 'Play: open Day 1',
        onClick: () => apply((active) => beginDayOne(active, token)),
      }
      break
    case 'dawn': {
      message = !run.lastDawn && glance ? glance : dawnBroadcast(run)
      const reviewedCase = run.caseReviews?.find(
        ({ day, speakerId, result }) =>
          day === run.day - 1 && speakerId === run.humanId && result === 'missed'
      )
      const shieldSave = run.private.lastShieldSave
      if (participating && shieldSave?.day === run.day && shieldSave.id === viewerId) {
        detail = 'Your Night Shield stopped the Conclave’s attempt.'
      } else if (participating && reviewedCase) {
        detail = `After your case against ${label(reviewedCase.targetId)}, guests may ask for stronger proof next time.`
      }
      if (!detail && run.dayFlow?.delivery?.kind === 'account') {
        detail = `Your sealed account reached ${label(run.dayFlow.delivery.guestId)}.`
      }
      if (!detail && run.lastDawn) detail = glance
      if (!detail && glance && participating) detail = 'Guests are checking in through the Inbox.'
      play = {
        label: castleDay ? 'Go to Immunity Challenge' : 'Play: enter Social',

        onClick: () => apply(advanceDayBeat),
      }
      break
    }
    case 'social':
      message =
        glance ??
        (canSocialize ? 'Guests are taking a moment to talk.' : 'The survivors trade suspicions.')
      if (castleDay && participating) {
        detail = pendingIncoming.length
          ? 'Private conversations are waiting in your Inbox.'
          : 'Guests are spending time around the castle.'
      }
      play = {
        label: castleDay ? 'Go to Safety Challenge' : 'Play: begin Immunity Challenge',

        onClick: () => apply(advanceDayBeat),
      }
      break
    case 'after-immunity':
      message = run.immunityId ? `${label(run.immunityId)} won Immunity.` : 'Guests are at lunch.'
      detail =
        glance ??
        (participating && pendingIncoming.length
          ? 'Check your Inbox for private vote plans.'
          : 'Guests can make private vote promises here.')
      play = {
        label:
          opening?.beat === 'lunch'
            ? 'Continue'
            : castleDay
              ? 'Enter the castle afternoon'
              : 'Continue to Safety',
        onClick: () =>
          opening?.beat === 'lunch'
            ? void playOpeningAction({ kind: 'continue' })
            : apply((active) => advanceDayAftermath(active, token)),
      }
      break
    case 'shield-deals':
      message = view.hasNightShield
        ? `You hold ${view.nightShieldCount === 1 ? 'a Night Shield' : `${view.nightShieldCount} Night Shields`}.`
        : (glance ?? 'Shield Deals are open.')
      detail =
        participating && waitingShieldWitnesses(run)[0]
          ? `${label(waitingShieldWitnesses(run)[0])} asked for cover to testify.`
          : view.hasNightShield && glance
            ? glance
            : 'Opening the Table locks Night Shields.'
      play = {
        label: 'Continue to Round Table',

        onClick: () => apply((active) => advanceDayAftermath(active, token)),
      }
      break
    case 'immunity':
    case 'safety':
    case 'final-challenge':
      message =
        stage === 'final-challenge'
          ? run.loyalSweep
            ? 'The Loyal sweep'
            : 'The Final Five'
          : challengeName
      detail =
        stage === 'safety'
          ? [
              run.immunityId && t('{name} is immune.', { name: label(run.immunityId) }),
              t('The top {count} earn Night Shields.', { count: NIGHT_SHIELD_COUNT }),
            ]
              .filter(Boolean)
              .join(' ')
          : stage === 'final-challenge'
            ? [
                enteredFinaleByBanishment ? banishment : '',
                run.loyalSweep
                  ? t(
                      run.ruleset === 'balanced-v2'
                        ? 'One last challenge adds to the pot. All surviving Loyals share the payout.'
                        : 'One last challenge adds to the pot. The top five go to the fire, and all surviving Loyals share the payout.'
                    )
                  : t(
                      requiresOpeningBlindBallot(run)
                        ? '{game} adds the team bank to the pot. A blind banishment follows before the fire.'
                        : '{game} adds the team bank to the pot. The Dark Forest ceremony follows.',
                      { game: t(challengeName) }
                    ),
              ]
                .filter(Boolean)
                .join(' ')
            : 'The winner is safe at the Round Table and at Night.'
      if (
        !prize &&
        !canPlay &&
        stage !== 'final-challenge' &&
        game &&
        run.prizeRulesVersion === 2
      ) {
        const rule = getChallengePrizeRule(
          game.key,
          stage,
          Boolean(run.loyalSweep),
          commerce.premiumGames
        )
        if (rule) {
          spectatorRules = (
            <SpectatorChallengeRules game={game} rule={rule} premiumGames={commerce.premiumGames} />
          )
          detail = (
            <>
              {typeof detail === 'string' ? t(detail) : detail}
              <p>
                <ChallengePrizeAmount rule={rule} />
              </p>
            </>
          )
        }
      }
      play =
        canPlay || stage === 'final-challenge'
          ? {
              label: t('Play {game}', { game: t(challengeName) }),
              actionText: 'Play',
              onClick: () => setPlaying(true),
            }
          : {
              label: 'See results',
              actionText: 'Results',

              onClick: () => finishChallenge(),
            }
      break
    case 'round-table':
    case 'final-banishment':
      if (discussion) {
        message = 'The floor is open.'
        play = {
          label: 'Enter Round Table',

          onClick: () => {
            setClosedDiscussion(undefined)
          },
        }
      } else if (counting) {
        detail = tableFeed
        play = {
          label: 'Open runoff ballot',
          actionText: 'Runoff',

          disabled: countReady !== countKey,
          onClick: () => apply((active) => advanceTableRound(active, token)),
        }
      } else {
        message =
          isTarget && selected
            ? 'Your vote: ' + label(selected)
            : run.runoffIds && targets.length
              ? 'Select a highlighted guest, then vote.'
              : participating && !run.runoffIds
                ? 'Select a contestant to banish.'
                : 'The cast is ready to vote.'
        detail =
          tableFeed ??
          (stage === 'final-banishment'
            ? requiresOpeningBlindBallot(run) && !run.runoffIds
              ? 'The Final Five must banish one guest before the first fire vote. Their role stays sealed.'
              : !run.runoffIds && run.lastTable?.blind
                ? 'At least one guest voted to banish again. This ballot keeps the banished role sealed.'
                : 'The banished guest’s role stays sealed until the season ends.'
            : view.hasNightShield && !run.runoffIds
              ? 'Your Night Shield protects you at Night.'
              : undefined)
        play = {
          label: targets.length > 0 ? 'Lock vote' : 'View votes',
          actionText: targets.length > 0 ? 'Vote' : 'View votes',

          disabled: targets.length > 0 && !isTarget,
          onClick: () =>
            apply((active) => resolveTable(active, token, buildTableBallots(active, selected))),
        }
      }
      break
    case 'table-reveal':
      message = counting ? null : 'The ballots are sealed.'
      detail = tableFeed
      play = {
        label: 'Reveal result',
        actionText: 'Reveal',

        disabled: counting && countReady !== countKey,
        onClick: () => apply((active) => revealTable(active, token)),
      }
      break
    case 'cocktail':
      message = banishment
      detail = (
        <>
          {t(glance ?? 'The guests gather for a drink after the vote.')}
          {!cue && <RoundTableFeed run={run} actionsTarget={voteActionsTarget} />}
        </>
      )
      play = {
        label: 'Continue to Night',

        onClick: () => apply((active) => advanceDayAftermath(active, token)),
      }
      break
    case 'night':
      if (recruitmentOffer) {
        message =
          recruitmentOffer.offerKind === 'ultimatum' ? 'A private summons' : 'A sealed invitation'
        detail = (
          <BetrayalsRecruitmentOffer
            kind={recruitmentOffer.offerKind}
            shielded={recruitmentOffer.shielded}
            recruiter={view.seats.find(({ id }) => id === recruitmentOffer.recruiterId)}
            livingCount={view.seats.filter(({ exit }) => !exit).length}
          />
        )
        play = {
          label: 'Join the Betrayers',
          actionText: 'Join',

          onClick: () => apply((active) => answerRecruitment(active, token, true)),
        }
        break
      }
      if (recruitmentTargets) {
        const ultimatum = recruitmentChoice?.offerKind === 'ultimatum'
        message = ultimatum ? 'Choose who receives the ultimatum.' : 'Choose a Loyal to invite.'
        detail = invitationControl
        play = {
          label: ultimatum ? 'Send ultimatum' : 'Send invitation',
          actionText: 'Invite',

          disabled: !isTarget,
          onClick: () => advanceConclave(),
        }
        break
      }
      message = conclave?.sealed
        ? 'The Sealed Ballot'
        : conclave
          ? undefined
          : (!castleDay && banishment) || nightBroadcast(run)
      detail = conclave?.sealed
        ? requiredReply
          ? 'Reply in the Inbox to open the shortlist.'
          : conclave.nominationBlocked
            ? 'A ward blocked your choice. Choose another guest from the shortlist.'
            : 'The shortlist is ready. Choose who receives the murder letter.'
        : conclave
          ? !playNightFilm && (
              <BetrayalsConclave
                line={conclaveLine}
                vote={conclave}
                selectedName={isTarget && selected ? label(selected) : undefined}
              />
            )
          : !castleDay && banishment
            ? nightBroadcast(run)
            : undefined
      if (conclave && !conclaveLine) {
        detail = (
          <>
            {detail}
            {run.private.recruitment?.rejectedProposalDay === run.day && (
              <p>{t('The Conclave could not agree on an invitation. Choose a murder target.')}</p>
            )}
            {invitationControl}
          </>
        )
      }
      play = {
        label: conclave?.sealed
          ? 'Cast sealed murder vote'
          : conclaveLine
            ? 'Play: next Conclave speaker'
            : conclave?.runoff
              ? 'Lock runoff vote'
              : targets.length
                ? 'Lock Night choice'
                : run.dayFlow && participating
                  ? 'Go to sleep'
                  : 'Play: follow the Night',
        actionText: !conclaveLine && (conclave?.runoff || targets.length) ? 'Vote' : undefined,
        disabled: !conclaveLine && targets.length > 0 && !isTarget,
        onClick: () =>
          advanceConclave(Boolean(conclave?.alphaAvailable && armedNightPower === conclaveKey)),
      }
      break
    case 'night-resolved':
      message =
        nightEffect === 'good-witch'
          ? 'The castle stayed quiet through the night.'
          : ((!playNightFilm ||
              pendingNight?.recruitedId ||
              pendingNight?.recruitmentOutcome ||
              pendingNight?.sealedBallot?.voterId === viewerId) &&
              describeConclaveVerdict(run, viewerId, t, castName)) ||
            nightBroadcast(run)
      if (nightEffect === 'good-witch')
        detail =
          'The Good Witch used a once-per-season spell to stop the Conclave before it chose a victim.'
      if (pendingNight?.ultimatumRefused && pendingNight.targetId === run.humanId)
        message = 'You stayed Loyal. You leave at dawn.'
      if (pendingNight?.recruitedId === run.humanId)
        detail =
          'Your allies still expect you to keep your vote promises. How you handle them tomorrow is up to you.'
      play = {
        label: 'Open Dawn',

        onClick: () => apply((active) => revealDawn(active, token)),
      }
      break
    case 'end-vote':
      message =
        fireRules === 'betrayers-only'
          ? t('Only Betrayers remain.')
          : directLoyalReveal
            ? t('The Loyal sweep')
            : banishment && run.lastTable?.blind
              ? banishment + ' ' + t('Their role stays sealed.')
              : t('The fire awaits in the Dark Forest.')
      detail = (
        <div className="betrayals-finale-detail">
          <p>{t(fireInstructions(fireRules, run.ruleset === 'balanced-v2'))}</p>
        </div>
      )
      play = directLoyalReveal
        ? { label: 'Reveal the winners', onClick: () => end(false) }
        : {
            label: 'Enter the Dark Forest',
            actionText: 'Enter the forest',
            onClick: () => setFireOpen(true),
          }
      break
    case 'settled':
      message = 'The final verdict'
      play = {
        label: 'New season',
        actionText: 'New season',

        onClick: () =>
          prepareNewSeason(human?.name ?? 'You', utilities.seasonOptions.realityMode)(),
      }
      break
  }

  if ((stage === 'round-table' || stage === 'shield-deals') && visibleShieldResults && !counting) {
    detail = (
      <>
        {detail}
        <p>
          {t('Night Shield winners are marked. They may have passed their shields on in secret.')}
        </p>
      </>
    )
  }

  const finaleDiscussion =
    (stage === 'final-banishment' ||
      (stage === 'end-vote' &&
        fireRules === 'standard' &&
        run.ruleset === 'balanced-v2' &&
        votingOnCastleTV)) &&
    canRecordFinalePosition(run) &&
    !counting &&
    !run.runoffIds &&
    participating &&
    selectedSeat &&
    (stage === 'end-vote' ? selectedSeat.id !== run.humanId && !selectedSeat.exit : isTarget)
  const finaleActions = finaleDiscussion && (
    <div className="betrayals-on-air__actions" role="group" aria-label={t('Finale statements')}>
      <button
        type="button"
        className="betrayals-inline-action"
        onClick={() =>
          apply((active) => recordFinalePosition(active, token, selectedSeat.id, 'trust'))
        }
      >
        {t('Back {name}', { name: label(selectedSeat.id) })}
      </button>
      <button
        type="button"
        className="betrayals-inline-action"
        onClick={() =>
          apply((active) => recordFinalePosition(active, token, selectedSeat.id, 'doubt'))
        }
      >
        {t('Question {name}', { name: label(selectedSeat.id) })}
      </button>
    </div>
  )

  if (stage === 'night' && run.dayFlow && !conclaveChoice && !recruitmentOffer && participating) {
    const order = run.dayFlow.night
    detail =
      order?.kind === 'meeting'
        ? `You are meeting ${label(order.guestId)} at breakfast.`
        : order?.kind === 'account'
          ? `You left ${label(order.guestId)} a sealed account.`
          : detail
  }
  const roleNotices: BroadcastNotice[] = []
  const noticeScope = run.id + ':' + run.day + ':' + broadcastAttempt
  function addRoleNotice(id: string, title: string, result: ReactNode) {
    roleNotices.push({ id: noticeScope + ':' + id, title, message: result })
  }
  function showPrivateRoleResult() {
    if (!castleRole?.used) return
    addRoleNotice(
      'private:' + castleRole.used.roleId,
      CASTLE_ROLE_CATALOG[castleRole.used.roleId].title,
      <CastleRoleResult role={castleRole} label={label} />
    )
  }
  const tableSpell = run.private.castleRoles?.some(
    ({ used }) => used?.roleId === 'bad-witch' && used.day === run.day
  )
  const quietNight = stage === 'night' && !conclaveChoice && !recruitmentOffer
  if (tableSpell && (stage === 'cocktail' || quietNight)) {
    message = 'The Round Table fell asleep.'
    detail = 'The Bad Witch used a once-per-season spell to cancel the vote. Nobody was banished.'
  }
  if (stage === 'dawn' || stage === 'cocktail' || quietNight || stage === 'night-resolved') {
    const departurePowers = departurePowerBroadcasts(run, label, t)
    for (const { guestId, text } of departurePowers) {
      addRoleNotice('departure-power:' + guestId, 'Castle Role', text)
    }
  }
  if (stage === 'dawn') {
    for (const { used } of run.private.castleRoles ?? []) {
      if (used?.roleId !== 'medium' || used.day !== run.day) continue
      addRoleNotice(
        'medium-return:' + used.targetId,
        t('{target} returned to the castle.', { target: label(used.targetId) }),
        t('At dawn, a Medium used a once-per-season power to bring a guest back.')
      )
    }
    if (castleRole?.used?.roleId === 'medium' && castleRole.used.day === run.day) {
      showPrivateRoleResult()
    }
  }
  if (
    run.ruleset === 'balanced-v2' &&
    viewerId &&
    ['dawn', 'social', 'shield-deals'].includes(stage)
  ) {
    for (const { day, actorId, recipientId, kind, roleIntel } of getSocialView(run, viewerId)) {
      if (day !== run.day || recipientId !== viewerId || kind !== 'castle-role-intel' || !roleIntel)
        continue
      addRoleNotice(
        `role-intel:${actorId}:${roleIntel.kind}:${roleIntel.night}`,
        'Private message',
        describeCastleRoleIntel(roleIntel, label(actorId), label, t)
      )
    }
  }
  if (quietDay && stage === 'social')
    detail =
      run.ruleset === 'balanced-v2'
        ? 'The Introvert is taking a quiet day. You gained 75 Info and your Inbox is still open.'
        : 'The Introvert is taking a quiet day. Your Inbox is still open.'
  const unsealed = run.private.castleRoles?.find(
    ({ used }) => used?.roleId === 'secret-betrayer' && used.day === run.day
  )
  if (
    (stage === 'dawn' || stage === 'cocktail' || (stage === 'night' && !conclaveChoice)) &&
    viewerId &&
    unsealed &&
    (unsealed.guestId === viewerId || view.teammateIds.includes(unsealed.guestId))
  )
    detail =
      unsealed.guestId === viewerId
        ? 'Your Secret Betrayer seal has lifted. You can now join the Conclave and see your teammates.'
        : t(
            '{guest} was the Secret Betrayer. Their seal has lifted and they can now join the Conclave.',
            {
              guest: label(unsealed.guestId),
            }
          )
  const order = stage === 'round-table' && !discussion && politicianOrder(run, run.humanId)
  if (order)
    detail = t(
      'The Politician used a power to direct your first ballot to {target}. You choose freely in a runoff.',
      {
        target: label(order.targetId),
      }
    )

  function armRole(text: string) {
    return (
      <button
        type="button"
        className="betrayals-ceremony-action--compact betrayals-broadcast__role-action"
        aria-pressed={actionArmed}
        onClick={() => {
          setArmedNightPower(actionArmed ? undefined : roleActionKey)
          setSelected(undefined)
          setDirectedVoter(undefined)
        }}
      >
        {t(text)}
      </button>
    )
  }
  if (nightPower) {
    const witch = nightPower === 'good-witch'
    message = CASTLE_ROLE_CATALOG[nightPower].title
    detail = (
      <>
        <p>
          {t(
            nightPowerArmed
              ? witch
                ? 'Press Play to stop the Conclave.'
                : 'Press Play to send the letter to another guest.'
              : witch
                ? 'Stop the Conclave before it can choose a victim. One use per season.'
                : 'Send the letter to a different guest chosen by the castle. Shields still apply. One use per season.'
          )}
        </p>
        <button
          type="button"
          className="betrayals-ceremony-action--compact betrayals-broadcast__role-action"
          aria-pressed={nightPowerArmed}
          disabled={requiredReply || Boolean(pendingPaidNightShieldPurchase(run))}
          onClick={() => setArmedNightPower(nightPowerArmed ? undefined : nightPowerKey)}
        >
          {t(witch ? 'Arm the spell' : 'Ready the decoy')}
        </button>
      </>
    )
    play = {
      label: nightPowerArmed
        ? witch
          ? 'Cast sleep spell'
          : 'Redirect the letter'
        : 'Skip power and advance',
      actionText: nightPowerArmed ? (witch ? 'Cast spell' : 'Redirect') : 'Skip',
      onClick: confirmNightRole,
    }
  } else if (groupChoice) {
    message = CASTLE_ROLE_CATALOG[illusionistChoice ? 'illusionist' : 'columbus'].title
    detail = t(
      illusionistChoice
        ? 'Choose {size} possible decoys for the letter. Protection still applies. {selected}/{size} selected.'
        : 'Choose {size} guests to learn if at least one is a Betrayer. {selected}/{size} selected.',
      { size: groupSize, selected: columbusIds.length }
    )
    play = {
      label: columbusIds.length
        ? illusionistChoice
          ? 'Redirect the letter'
          : 'Check the Columbus group'
        : illusionistChoice
          ? 'Skip power and advance'
          : 'Skip Columbus and advance',
      actionText: columbusIds.length ? (illusionistChoice ? 'Redirect' : 'Check group') : 'Skip',
      disabled: columbusIds.length > 0 && columbusIds.length !== groupSize,
      onClick: confirmNightRole,
    }
  } else if (nightRole) {
    message = CASTLE_ROLE_CATALOG[nightRole.roleId].title
    detail = (
      <p>
        {isTarget && selected
          ? t(
              doctorChoice
                ? 'Press Play to protect {target} tonight.'
                : 'Press Play to check {target} tonight.',
              { target: label(selected) }
            )
          : t(
              doctorChoice
                ? 'Select a guest to protect, or press Play to skip.'
                : 'Select a guest to check for a Castle Role, or press Play to skip.'
            )}
      </p>
    )
    play = {
      label: isTarget
        ? doctorChoice
          ? 'Confirm protection and advance'
          : 'Check for a Castle Role'
        : doctorChoice
          ? 'Skip protection and advance'
          : 'Skip Extrasense and advance',
      actionText: isTarget ? (doctorChoice ? 'Protect' : 'Check') : 'Skip',
      onClick: confirmNightRole,
    }
  } else if (departure && !cue) {
    const will = departure.roleId === 'last-will'
    const mark = !will && run.ruleset === 'balanced-v2'
    message = CASTLE_ROLE_CATALOG[departure.roleId].title
    detail = will
      ? 'Select one guest to reveal their allegiance and Castle Role, or press Play to pass.'
      : mark
        ? 'Select a guest to mark for scrutiny, or press Play to pass.'
        : 'Select a guest to take with you, or press Play to pass. Immunity and Night Shields still apply.'
    play = {
      label: isTarget
        ? will
          ? 'Reveal selected guest'
          : mark
            ? 'Mark for scrutiny'
            : 'Take selected guest'
        : 'Pass departure power',
      actionText: isTarget ? (will ? 'Reveal' : mark ? 'Mark' : 'Take with you') : 'Pass',
      onClick: () =>
        apply((active) => resolveDeparturePower(active, token, isTarget ? selected : undefined)),
    }
  } else if (tablePower === 'bad-witch') {
    detail = (
      <>
        {detail}
        {armRole('Ready the sleep spell')}
      </>
    )
    if (actionArmed)
      play = {
        label: 'Put the Round Table to sleep',
        actionText: 'Cast spell',
        onClick: () => apply((active) => sleepRoundTable(active, token)),
      }
  } else if (tablePower === 'politician') {
    if (actionArmed) {
      message = 'The Politician'
      detail = voterId
        ? `Choose who ${label(voterId)} must vote for.`
        : 'Choose the guest whose first ballot you want to direct.'
      play = {
        label: voterId ? 'Confirm voting instruction' : 'Choose the voter',
        actionText: voterId ? 'Direct vote' : 'Choose voter',
        disabled: !isTarget,
        onClick: () => {
          if (!selected) return
          if (voterId) {
            apply((active) => resolvePolitician(active, token, voterId, selected))
            setArmedNightPower(undefined)
            setDirectedVoter(undefined)
          } else setDirectedVoter({ key: roleActionKey, voterId: selected })
          setSelected(undefined)
        },
      }
    }
    detail = (
      <>
        {detail}
        {armRole('Direct a vote')}
      </>
    )
  } else if (dayPower) {
    const { roleId } = dayPower
    message = actionArmed ? CASTLE_ROLE_CATALOG[roleId].title : message
    const needsTarget = roleId !== 'change-of-heart'
    const action =
      roleId === 'medium' ? 'Revive' : roleId === 'diva' ? 'Ask privately' : 'Join the Betrayers'
    if (actionArmed)
      play = {
        label: action,
        actionText: action,
        disabled: needsTarget && !isTarget,
        onClick: () => {
          apply((active) => resolveDayCastleRole(active, token, roleId, selected))
          setArmedNightPower(undefined)
          setSelected(undefined)
        },
      }
    detail = (
      <>
        {actionArmed && needsTarget
          ? roleId === 'medium'
            ? t('Select a guest to bring back.')
            : t('Select a guest to ask for a truthful answer.')
          : actionArmed
            ? t('Press Play to accept. Your former allegiance changes permanently.')
            : detail}
        {armRole(
          roleId === 'medium'
            ? 'Contact the dead'
            : roleId === 'diva'
              ? 'Ask for the truth'
              : 'Consider joining the Betrayers'
        )}
      </>
    )
  } else if (stage === 'immunity' && viewerId && eligibleCastleRole(run, viewerId, 'fatigued')) {
    detail = (
      <>
        <p>
          {t(
            'You must sit out one challenge today. Play Immunity or save your energy for the Shield Trial.'
          )}
        </p>
        <button
          type="button"
          className="betrayals-ceremony-action--compact betrayals-broadcast__role-action"
          onClick={saveEnergyForSafety}
        >
          {t('Save energy for shields')}
        </button>
      </>
    )
  } else if (
    stage === 'safety' &&
    participating &&
    !canPlay &&
    castleRole?.used?.roleId === 'fatigued' &&
    castleRole.used.day === run.day
  ) {
    detail = 'You played Immunity today, so you must sit out the Shield Trial.'
  } else if (
    (stage === 'social' || stage === 'shield-deals') &&
    castleRole?.used?.roleId === 'diva' &&
    castleRole.used.day === run.day
  ) {
    showPrivateRoleResult()
  } else if (mayorChoice) {
    message = CASTLE_ROLE_CATALOG.mayor.title
    detail = (
      <p>
        {isTarget && selected
          ? t('Press Play to cast a double vote for {target}. Tap their portrait again to clear.', {
              target: label(selected),
            })
          : t('Select a guest for a double vote, or press Play to open the regular ballot.')}
      </p>
    )
    play = {
      label: isTarget ? 'Lock double vote' : 'Skip Mayor power and open regular ballot',
      actionText: isTarget ? 'Double vote' : 'Skip',
      onClick: () =>
        apply((active) => {
          const answered = resolveMayorChoice(active, token, isTarget)
          if (!isTarget || answered === active) return answered
          const voted = resolveTable(
            answered,
            commandToken(answered),
            buildTableBallots(answered, selected)
          )
          return voted === answered ? active : voted
        }),
    }
  } else if (nightEffect === 'cursed' && pendingNight?.targetId === viewerId) {
    message = 'The curse has awakened.'
    detail =
      'The Conclave’s letter triggered your curse. You survive and become a Betrayer at dawn.'
  } else if (cursedArrival) {
    detail = (
      <>
        {detail}
        <p>
          {cursedArrival.guestId === viewerId
            ? t('Your curse let you survive the letter and join the Betrayers at dawn.')
            : t(
                'The Conclave letter triggered {guest}’s curse. They survived and joined your side at dawn.',
                {
                  guest: label(cursedArrival.guestId),
                }
              )}
        </p>
      </>
    )
  } else if (
    stage === 'night-resolved' &&
    (castleRole?.used?.roleId === 'good-witch' || castleRole?.used?.roleId === 'illusionist') &&
    castleRole.used.day === run.day
  ) {
    showPrivateRoleResult()
  } else if (
    (stage === 'night' ||
      (stage === 'night-resolved' &&
        (castleRole?.roleId === 'doctor' || castleRole?.roleId === 'dark-angel'))) &&
    !recruitmentOffer &&
    castleRole?.used?.day === run.day &&
    (castleRole.used.roleId === 'doctor' ||
      (castleRole.used.roleId === 'dark-angel' && castleRole.used.ward) ||
      castleRole.used.roleId === 'extrasense' ||
      castleRole.used.roleId === 'columbus')
  ) {
    showPrivateRoleResult()
  } else if (
    castleRole?.used?.roleId === 'mayor' &&
    castleRole.used.day === run.day &&
    stage === 'round-table' &&
    !counting &&
    !run.runoffIds
  ) {
    addRoleNotice(
      'private:mayor',
      CASTLE_ROLE_CATALOG.mayor.title,
      'Your first ballot counts twice.'
    )
  }
  const alphaArmed = Boolean(conclave?.alphaAvailable && armedNightPower === conclaveKey)
  const alphaControl = conclave?.alphaAvailable && !conclaveLine && (
    <button
      type="button"
      className="betrayals-ceremony-action--compact betrayals-broadcast__role-action"
      aria-pressed={alphaArmed}
      onClick={() => setArmedNightPower(alphaArmed ? undefined : conclaveKey)}
    >
      {t('Double this nomination')}
    </button>
  )
  if (alphaControl && !showConclaveDialog) {
    detail = (
      <>
        {detail}
        {alphaControl}
      </>
    )
    if (alphaArmed) play = { ...play, label: 'Lock double nomination', actionText: 'Double vote' }
  }

  if (forestBroadcast && forestRequest.kind !== 'ballot') {
    if (forestRequest.kind === 'decision') {
      if (!run.lastTable?.blind && fireRules === 'standard') message = 'Will you end the season?'
      detail = fireInstructions(fireRules, run.ruleset === 'balanced-v2')
      play = {
        label: directLoyalReveal ? 'Reveal the winners' : 'Watch the ceremony',
        onClick: () => end(false),
      }
    } else {
      play = {
        label: 'Continue',
        onClick: () => finishCue(),
      }
      if (forestRequest.kind === 'votes') {
        const votes = run.fireVotes ?? []
        message =
          fireRules === 'standard'
            ? votes.some(({ choice }) => choice === 'banish')
              ? 'Another banishment will take place.'
              : 'The vote to end the season was unanimous.'
            : fireVerdictCopy(fireRules, votes).detail
        detail = votes
          .map(
            ({ voterId, choice }) =>
              label(voterId) +
              (fireRules !== 'standard'
                ? choice === 'banish'
                  ? ' - Gasoline'
                  : ' - Water'
                : choice === 'banish'
                  ? ' · Banish Again'
                  : ' · End Season')
          )
          .join(' / ')
      } else if (forestRequest.kind === 'table') {
        message = 'The guests return to the Round Table.'
      } else if (forestRequest.kind === 'exile') {
        if (forestRequest.exile)
          message = t('{name} is banished. Their role stays sealed.', {
            name: label(forestRequest.exile.id),
          })
        detail = null
      }
    }
  }

  if (finaleDiscussion) {
    const { kept, broke, againstYou } = finaleMemory(run, selectedSeat.id)
    const pour = run.fireRounds?.at(-1)?.votes.find(({ voterId }) => voterId === selectedSeat.id)
    if (kept || broke || againstYou || pour) {
      detail = (
        <>
          {typeof detail === 'string' ? t(detail) : detail}
          <p>
            {t('Promises kept: {kept} · Broken: {broke} · Votes against you: {votes}', {
              kept,
              broke,
              votes: againstYou,
            })}
            {pour && (
              <>
                {' '}
                · {t('Previous pour')}: {t(pour.choice === 'end' ? 'Water' : 'Gasoline')}
              </>
            )}
          </p>
        </>
      )
    }
  } else if (
    run.ruleset === 'balanced-v2' &&
    participating &&
    !cue &&
    (stage === 'final-banishment' || (votingOnCastleTV && fireRules === 'standard')) &&
    run.dayFlow?.finale
  ) {
    const position = run.dayFlow.finale
    detail = (
      <>
        {typeof detail === 'string' ? t(detail) : detail}
        <p role="status">
          {t(position.stance === 'trust' ? 'You backed {name}.' : 'You questioned {name}.', {
            name: label(position.guestId),
          })}
        </p>
      </>
    )
  }
  const council =
    votePhase || stage === 'table-reveal' || stage === 'end-vote' || stage === 'settled'
  const afterDark = stage === 'night' || stage === 'night-resolved' || stage === 'role-reveal'
  const scene = council || stage === 'cocktail' ? 'council' : afterDark ? 'night' : 'observatory'
  const beat = run.runoffIds?.join('|') ?? (discussion ? 'discussion' : '')
  function conclaveTutorial() {
    if (recruitmentTargets) {
      return tutorialAt(isTarget ? 'recruitment-confirm' : 'recruitment-target')
    }
    if (conclaveLine) return tutorialAt('conclave-discussion')
    if (targets.length) return tutorialAt(isTarget ? 'conclave-confirm' : 'conclave-target')
    return null
  }

  function seasonTutorial({ day, runoffIds, options }: Run) {
    if (!tutorialAvailable) return null
    if (cue === 'recruitment-offer') return tutorialAt('recruitment-offer')
    if (votingOnCastleTV && canChooseFire) return tutorialAt('forest-decision')
    if (forestOverlay) {
      if (forestState?.kind !== 'ready') return null
      if (forestRequest?.kind === 'decision' && canChooseFire) return tutorialAt('forest-decision')
      return forestBallot && targets.length && !counting ? tutorialAt('forest-ballot') : null
    }
    if (cue || cinematic) return null
    if (showConclaveDialog) {
      return !openingConclave && !sealedVerdict && !conclaveVerdict ? conclaveTutorial() : null
    }
    if (discussionVisible) return tutorialAt('table-discussion')
    if (incomingOpen) return tutorialAt('inbox-reply')
    if (socialOpen) return null
    if (requiredReply) return tutorialAt('inbox-required')
    if (recruitmentOffer) return tutorialAt('recruitment-offer')
    if (nightRole || dayPower || tablePower || mayorChoice || departure) {
      return tutorialAt('castle-role')
    }

    const inboxTip = unreadIncoming.length ? 'inbox' : undefined
    const socialTip = canSocialize ? 'social' : undefined
    switch (stage) {
      case 'role-reveal':
        return guidedTutorialAt(
          view.role ?? undefined,
          options.castleRoles ? 'drama-role-details' : 'role-details',
          options.castleRoles ? 'drama-settings' : undefined,
          'opening-play'
        )
      case 'dawn':
        return tutorialAt(inboxTip, day === 1 ? 'breakfast' : 'dawn')
      case 'immunity':
        return canPlay ? tutorialAt('immunity') : null
      case 'after-immunity':
        return tutorialAt('lunch', inboxTip, socialTip, 'afternoon-next')
      case 'social':
        return tutorialAt(socialTip, inboxTip, 'afternoon-next')
      case 'safety':
        return tutorialAt(canPlay ? 'safety' : 'safety-results')
      case 'shield-deals':
        return tutorialAt('shield-deals', inboxTip)
      case 'round-table':
        if (discussion) return tutorialAt('table-open')
        if (counting) return tutorialAt('open-runoff')
        if (!targets.length) return null
        return tutorialAt(isTarget ? 'table-confirm' : runoffIds ? 'runoff-target' : 'table-target')
      case 'table-reveal':
        return tutorialAt('table-result')
      case 'cocktail':
        return tutorialAt('cocktails', inboxTip)
      case 'night':
        return conclaveChoice ? conclaveTutorial() : tutorialAt('loyal-night')
      case 'night-resolved':
        return tutorialAt('open-dawn')
      case 'final-challenge':
        return tutorialAt('final-challenge')
      case 'end-vote':
        return directLoyalReveal ? null : tutorialAt('enter-forest')
      case 'final-banishment':
        return targets.length && !counting ? tutorialAt('forest-ballot') : null
      default:
        return null
    }
  }

  const openingGuidance =
    introducing && !cue && !prize && !socialOpen && !incomingOpen
      ? opening?.beat === 'breakfast' &&
        opening.breakfastReply &&
        !opening.socialAction &&
        canSocialize
        ? welcomeCopy.socialHint
        : opening?.beat === 'immunity'
          ? welcomeCopy.immunity
          : opening?.beat === 'lunch' && opening.hallMurder !== 'revealed'
            ? welcomeCopy.lunch
            : undefined
      : undefined
  const broadcastMode =
    stage === 'immunity' || stage === 'after-immunity'
      ? 'immunity'
      : stage === 'safety' || stage === 'shield-deals'
        ? 'safety'
        : stage === 'settled'
          ? 'finale'
          : council || stage === 'cocktail'
            ? 'ceremony'
            : afterDark
              ? 'night'
              : stage === 'dawn'
                ? 'daybreak'
                : 'default'
  return (
    <BetrayalsCastNamesContext value={castNames}>
      <main
        className="betrayals-layout betrayals-layout--game"
        data-phase={stage}
        data-scene={scene}
        data-conclave-cover={
          showConclaveDialog ||
          (cue === 'nightfall' &&
            (conclave?.sealed || run.presentation?.includes('conclave-arrival'))) ||
          undefined
        }
        data-betrayals-motion={motion}
        data-round-table-view={
          stage === 'round-table'
            ? discussionVisible
              ? 'room'
              : closedDiscussion === discussionKey || run.tableSway !== undefined
                ? 'return'
                : undefined
            : undefined
        }
        inert={
          !prize &&
          ((Boolean(cue) && !forestBroadcast) ||
            Boolean(forestOverlay) ||
            discussionVisible ||
            showConclaveDialog ||
            (Boolean(run.pendingAdBreak) && !(cue && forestBroadcast)) ||
            adBreak.active)
        }
      >
        <div className="betrayals-room" aria-hidden="true">
          <img
            key={scene}
            src={
              scene === 'observatory' || stage === 'role-reveal'
                ? castleExterior
                : artBase + scene + '.jpg'
            }
            alt=""
          />
        </div>
        <div className="betrayals-board">
          <header className="betrayals-header">
            <div className="betrayals-brand-row">
              <div className="betrayals-wordmark">
                <span className="betrayals-eye" aria-hidden="true" />
                <div className="betrayals-wordmark__copy">
                  <span className="betrayals-wordmark__signature">{t('Betrayals')}</span>
                  <sup className="betrayals-wordmark__season">
                    {t('Season')} {run.seasonNumber ?? 1}
                  </sup>
                </div>
              </div>
            </div>
            <div className="betrayals-phase-strip">
              <div className="betrayals-phase-strip__copy" aria-live="polite">
                <span className="betrayals-phase-strip__group">{t(stageGroup)}</span>
                <span className="betrayals-phase-strip__subphase">{t(subphase)}</span>
              </div>
              <div
                className="betrayals-phase-strip__tools"
                inert={Boolean(prize)}
                role="group"
                aria-label={t('Season shortcuts')}
              >
                {humanRole && (
                  <CastleRoleShortcut
                    allegiance={humanRole}
                    specialRole={ownCastleRole?.roleId}
                    open={castleRoleOpen}
                    onOpen={() => setCastleRoleOpen(true)}
                  />
                )}
                <button
                  className="betrayals-phase-strip__log"
                  type="button"
                  aria-label={t(access.myPulse ? 'Open My Pulse' : 'Open season log')}
                  aria-haspopup="dialog"
                  aria-expanded={Boolean(pulse)}
                  title={t(access.myPulse ? 'My Pulse' : 'Season log')}
                  onClick={() => investigation.openPulse()}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 3h12v16H7a2 2 0 0 0 0 4h12M7 3a2 2 0 0 0-2 2v16M9 8h6m-6 4h6" />
                    <path d="M12 3v3l1.5-1 1.5 1V3" />
                  </svg>
                </button>
                <button
                  className="betrayals-phase-strip__store"
                  type="button"
                  aria-label={t('Open Store')}
                  aria-haspopup="dialog"
                  title={t('Store')}
                  onClick={() => openStore('home')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 8h14l-1 13H6L5 8Z" />
                    <path d="M9 8V6a3 3 0 0 1 6 0v2" />
                    <path d="M9 12v1m6-1v1" />
                  </svg>
                </button>
                {(import.meta.env.DEV || import.meta.env.MODE === 'betrayals-qa') && (
                  <button
                    className="betrayals-phase-strip__log betrayals-phase-strip__qa"
                    type="button"
                    aria-haspopup="dialog"
                    aria-label="Open Castle QA"
                    onClick={() => setQaOpen(true)}
                  >
                    QA
                  </button>
                )}
              </div>
            </div>
          </header>

          <BetrayalsBroadcast
            title={
              prize
                ? stageTitle
                : conclave?.sealed
                  ? 'The Sealed Ballot'
                  : conclaveChoice
                    ? 'The Conclave'
                    : stageTitle
            }
            message={
              prize ? (
                <ChallengePrizeResult key={prize.id} receipt={prize} banked={prizeBanked} />
              ) : (
                message
              )
            }
            detail={
              prize ? undefined : forestBallot ? undefined : (requiredReply && !cue) ||
                openingGuidance ? (
                <>
                  {typeof detail === 'string' ? t(detail) : detail}
                  {requiredReply && !cue && <p>{t('Reply in the Inbox to continue')}</p>}
                  {openingGuidance && (
                    <p className="betrayals-welcome-guide">{t(openingGuidance)}</p>
                  )}
                </>
              ) : (
                detail
              )
            }
            interactive={Boolean(
              prize || tableFeed || nightPower || dayPower || tablePower || conclave?.alphaAvailable
            )}
            controlsRef={
              !prize && !cue && (counting || stage === 'cocktail')
                ? setVoteActionsTarget
                : undefined
            }
            cueKey={prize?.id ?? run.id + ':' + run.day + ':' + stage + ':' + beat}
            notices={
              !prize &&
              !cue &&
              !discussionVisible &&
              !showConclaveDialog &&
              !forestOverlay &&
              !adBreak.active &&
              !run.pendingAdBreak
                ? roleNotices
                : undefined
            }
            mode={broadcastMode}
            art={artBase + scene + '.jpg'}
            opener={
              !prize &&
              openWeather && (
                <DawnWeather
                  key={[run.id, run.day, stage].join(':')}
                  weather={castleWeather(run, run.day + Number(stage === 'night-resolved'))}
                  reducedMotion={!playNightFilm}
                  onFinish={shownCue === 'sunrise' ? finishCue : undefined}
                />
              )
            }
          />

          <div className="betrayals-status" role="group" aria-label={t('Season status')}>
            <span className="betrayals-status__day">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="10" cy="10" r="3" />
                <path d="M10 2v2m0 12v2M2 10h2m12 0h2M4.4 4.4l1.4 1.4m8.4 8.4 1.4 1.4m0-11.2-1.4 1.4m-8.4 8.4-1.4 1.4" />
              </svg>
              {t('Day')} <strong>{String(run.day).padStart(2, '0')}</strong>
            </span>
            <span className="betrayals-status__cast">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="10" cy="7" r="2.5" />
                <path d="M5 16v-1a5 5 0 0 1 10 0v1M5 6a2 2 0 0 0 0 4m10-4a2 2 0 0 1 0 4M3.5 12a3 3 0 0 0-2 3m15-3a3 3 0 0 1 2 3" />
              </svg>
              <span>
                <strong>{activeCast.length}</strong>/{view.seats.length} {t('left')}
              </span>
            </span>
            <span className="betrayals-status__pot" data-prize-banked={prizeBanked || undefined}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M5 6h10l3 4-8 7-8-7zm0 0 2.5 4L10 17m5-11-2.5 4-2.5 7M2 10h16M10 2v1" />
              </svg>
              <strong>{run.pot.toLocaleString(language)}</strong> {t('pot')}
              {prizeBanked && prize && (
                <span className="betrayals-status__prize-credit" aria-hidden="true">
                  +{prize.amount.toLocaleString(language)}
                </span>
              )}
            </span>
          </div>

          <section
            ref={rosterSection}
            className="betrayals-cast"
            aria-label={t('Cast seats')}
            inert={Boolean(prize)}
          >
            <Roster
              view={prize?.phase === 'safety' ? { ...view, knownNightShieldIds: [] } : view}
              selectedId={browsingCast ? undefined : selected}
              selectedIds={groupChoice ? columbusIds : undefined}
              onOpenProfile={
                browsingCast ? (guestId) => setCastProfile({ runId: run.id, guestId }) : undefined
              }
              onHoldProfile={
                canInspectCast ? (guestId) => setCastProfile({ runId: run.id, guestId }) : undefined
              }
              humanId={run.humanId}
              sleeping={
                (stage === 'night' && (!conclaveChoice || conclave?.sealed || Boolean(cue))) ||
                stage === 'night-resolved' ||
                shownCue === 'awakening'
              }
              selectableIds={
                votePhase && counting
                  ? []
                  : groupChoice && columbusIds.length === groupSize
                    ? columbusIds
                    : targets.length
                      ? targets
                      : undefined
              }
              runoffIds={votePhase ? run.runoffIds : undefined}
              announcedNightId={announcedNightId}
              compactExitId={compactExit ? cinematic.subject?.id : undefined}
              mourning={mourning}
              onSelect={(id) => {
                if (groupChoice) {
                  const ids = columbusIds.includes(id)
                    ? columbusIds.filter((guestId) => guestId !== id)
                    : columbusIds.length < groupSize
                      ? [...columbusIds, id]
                      : columbusIds
                  setColumbusPick({ key: columbusKey, ids })
                } else setSelected((nightRole || mayorChoice) && selected === id ? undefined : id)
              }}
            />
            {!participating && stage !== 'settled' && (
              <div className="betrayals-cast__caption">{t('Spectator')}</div>
            )}
          </section>
        </div>

        {profileGuest && (
          <BetrayalsCastProfile
            guest={profileGuest}
            bio={profileCharacter?.bio.en}
            confidence={profileConfidence}
            onClose={() => setCastProfile(undefined)}
            onDiscuss={
              canSocialize && !profileGuest.exit
                ? () => {
                    setCastProfile(undefined)
                    openSocial(profileGuest.id)
                  }
                : undefined
            }
          />
        )}

        {saveIssue && (
          <p className="betrayals-save-issue" role="status">
            {t('This device could not save your progress.')}
          </p>
        )}
        {pendingPaidNightShieldPurchase(run) && (
          <p className="betrayals-save-issue" role="status">
            {t(shieldIssue ?? 'Finishing your Night Shield purchase…')}{' '}
            <button
              type="button"
              onClick={() => {
                void reconcileWallet()
              }}
            >
              {t('Retry purchase')}
            </button>
          </p>
        )}

        {pulse && (
          <BetrayalsPulse
            day={run.day}
            humanId={run.humanId}
            entries={gameLogFor(run)}
            view={pulseIntel && { ...pulseIntel, guests: pulseIntel.guests.map(presentGuest) }}
            roleIntel={privateRoleIntel(run)}
            roleIntelGuests={view.seats}
            initial={pulse}
            onClose={() => setPulse(undefined)}
            onUnlock={() => openUpgrade('myPulse')}
            onAction={investigate}
            investigation={investigation}
          />
        )}

        <BetrayalsDock
          play={
            prize
              ? {
                  label: 'Play: bank the challenge prize',
                  actionText: 'Play',
                  onClick: bankPrize,
                  disabled: prizeBanked,
                }
              : requiredReply
                ? {
                    ...play,
                    disabled: true,
                    label: 'Reply in the Inbox to continue',
                    actionText: undefined,
                  }
                : votingOnCastleTV && canChooseFire
                  ? undefined
                  : {
                      ...play,
                      onClick: () => {
                        utilities.playEffect('ui:risk_wheel_click', 0.5)
                        play.onClick()
                      },
                      disabled:
                        play.disabled ||
                        openingBusy ||
                        Boolean(pendingPaidNightShieldPurchase(run)),
                    }
          }
          utility={
            prize ? undefined : spectatorRules ||
              finaleActions ||
              recruitmentOffer ||
              showSpectatorSkip ||
              (votingOnCastleTV && canChooseFire) ? (
              <>
                {spectatorRules}
                {finaleActions}
                {votingOnCastleTV && canChooseFire && (
                  <div className="betrayals-on-air__actions" role="group" aria-label="Finale vote">
                    <GameButton
                      variant="secondary_wide"
                      label={
                        fireRules === 'betrayers-only'
                          ? 'Water'
                          : fireRules === 'loyal-sweep'
                            ? run.ruleset === 'balanced-v2'
                              ? 'Reveal the winners'
                              : 'Pour water'
                            : 'End Season'
                      }
                      onClick={() => end(false)}
                    />
                    {fireRules !== 'loyal-sweep' && (
                      <GameButton
                        variant="secondary_wide"
                        label={fireRules === 'betrayers-only' ? 'Gasoline' : 'Banish Again'}
                        onClick={() => end(true)}
                      />
                    )}
                  </div>
                )}
                {recruitmentOffer && (
                  <button
                    type="button"
                    className="betrayals-inline-action"
                    disabled={requiredReply || Boolean(pendingPaidNightShieldPurchase(run))}
                    onClick={() => apply((active) => answerRecruitment(active, token, false))}
                  >
                    {t(
                      recruitmentDeclineLabel(recruitmentOffer.offerKind, recruitmentOffer.shielded)
                    )}
                  </button>
                )}
                {showSpectatorSkip && (
                  <div className="betrayals-on-air__actions">
                    <button
                      type="button"
                      className="betrayals-skip-button"
                      onClick={() => void followFinale()}
                    >
                      {t('Skip to the finale')}
                    </button>
                    {spectatorSkipNotice === run.id && (
                      <p role="status">
                        {t('The finale could not load yet. You can keep watching this season.')}
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : undefined
          }
          home={{
            onClick: () => {
              utilities.playEffect('ui:navigate', 0.45)
              setName(human?.name ?? '')
              if (run.phase === 'settled') setHomeOpen(true)
              else setLeaveOpen(true)
            },
          }}
          social={{
            onClick: () => openSocial(),
            active: socialOpen,
            disabled: Boolean(prize) || atRoundTable || !participating || quietDay,
            count: canSocialize ? socialResources.energy : undefined,
          }}
          incomingNotice={
            liveIncomingNotice?.room && (
              <BetrayalsLiveIncomingNotice
                key={liveIncomingKey}
                interaction={liveIncomingNotice.interaction}
                room={liveIncomingNotice.room}
                hasRealityMode={access.realityMode}
                availableEnergy={socialResources.energy}
                energyRecharge={inboxRecharge}
                onLater={() => {
                  setReplyNotice(undefined)
                  markIncomingRead(liveIncomingWindow)
                }}
                onOpenLive={() => {
                  const { interaction, room } = liveIncomingNotice
                  markIncomingRead(liveIncomingWindow)
                  markIncomingRead(interaction.id)
                  if (room) {
                    rememberBetrayalsLiveOpener(room, interaction.speaker.id, t(interaction.text))
                    respondInInbox(interaction.id, 'live-reply')
                    openIncoming(interaction.id)
                  }
                }}
                onRespond={(answer) => {
                  const { interaction, room } = liveIncomingNotice
                  if (room && respondInInbox(interaction.id, answer)) {
                    setReplyNotice({ key: liveIncomingKey, interaction, room })
                    markIncomingRead(interaction.id)
                  }
                }}
              />
            )
          }
          incoming={{
            onClick: () => openIncoming(),
            active: incomingOpen,
            disabled: Boolean(prize) || atRoundTable,
            count: prize ? 0 : pendingIncoming.length,
            unread: prize ? 0 : unreadIncoming.length,
            replyRequired: !prize && requiredReply,
            attentionKey: run.id + ':' + run.day + ':' + stage,
          }}
          settings={{
            onClick: () => {
              utilities.playEffect('ui:navigate', 0.45)
              utilities.openPanel('settings')
            },
            active: utilities.panel === 'settings',
          }}
        />

        {!prize && socialOpen && !atRoundTable && (
          <BetrayalsSocialPanel
            key={run.id}
            actorId={run.humanId}
            prospects={activeCast}
            cast={view.seats}
            resources={socialResources}
            energyRecharge={energyRechargeOffer('social')}
            realityMode={run.options.realityMode}
            hasRealityMode={access.realityMode}
            hasDramaMode={access.dramaMode}
            hasMyPulse={access.myPulse}
            onUpgrade={openUpgrade}
            canAct={canSocialize}
            renderLiveChat={
              liveChatEnabled && canSocialize && !cue
                ? (guestId, selectAction) => {
                    const room = buildBetrayalsLivePrivateRoom(run, guestId, language)
                    return (
                      room && (
                        <BetrayalsLiveChat
                          room={{ ...room, consentProfileId, revision: run.revision }}
                          energy={socialResources.energy}
                          recharge={liveRecharge}
                          offerAction={(message) => {
                            const action = livePrivateAction(message, liveActionGuests)
                            if (
                              !action ||
                              !moveKinds.includes(action.kind) ||
                              !canUseBetrayalsAction(action.kind, access.realityMode) ||
                              (action.targetId &&
                                !eligibleBanishmentTargets(run, run.humanId).includes(
                                  action.targetId
                                ))
                            )
                              return
                            return {
                              label: t(
                                action.kind === 'alliance' ? 'Propose Personal Pact' : 'Plan a vote'
                              ),
                              onOpen: () => selectAction(action.kind, action.targetId),
                            }
                          }}
                          onReply={(requestId, outcome, cost) =>
                            apply((active) =>
                              recordBetrayalsLiveConnection(
                                active,
                                token,
                                guestId,
                                requestId,
                                outcome,
                                cost
                              )
                            )
                          }
                        />
                      )
                    )
                  }
                : undefined
            }
            renderAllianceLiveChat={
              liveChatEnabled && access.realityMode && !cue
                ? (allianceId) => {
                    const room = buildBetrayalsLiveAllianceRoom(run, allianceId, language, castName)
                    if (!room) return
                    return (
                      <BetrayalsLiveChat
                        room={{ ...room, consentProfileId }}
                        energy={socialResources.energy}
                        recharge={liveRecharge}
                        onReply={(id, _outcome, cost) => {
                          if (cost) apply((active) => chargeBetrayalsLiveReply(active, id))
                        }}
                        offerAction={(message) => {
                          const action = liveAllianceAction(message, liveActionGuests)
                          const group = activeCastleAlliances(
                            run.social,
                            new Set(activeCast.map(({ id }) => id))
                          ).find(({ id }) => id === allianceId)
                          if (
                            !group ||
                            !action ||
                            !canManageCastleAlliance(
                              group,
                              run.humanId,
                              action.change,
                              action.targetId
                            ) ||
                            (action.change === 'invite' &&
                              group.memberIds.includes(action.targetId ?? ''))
                          )
                            return
                          return {
                            label: t(allianceActionCards[action.change].execute),
                            onOpen: () =>
                              apply((active) =>
                                applyCastleAllianceChange(
                                  active,
                                  token,
                                  allianceId,
                                  action.change,
                                  action.targetId
                                )
                              ),
                          }
                        }}
                      />
                    )
                  }
                : undefined
            }
            phase={stage}
            initialContact={socialEntry?.guestId}
            openingPactContact={socialEntry?.openingPact ? socialEntry.guestId : undefined}
            renderGuide={guidedTutorialAt}
            initialAllianceId={socialEntry ? undefined : playtestSetup?.allianceId}
            initialAction={socialEntry?.action}
            dayContext={daySocialContext(run)}
            nightShieldCount={view.nightShieldCount}
            publicNightShieldWinnerIds={view.publicNightShieldWinnerIds}
            roleQuestionGuests={roleQuestionGuests}
            roleFollowUp={(guestId) => roleFollowUpFor(run, guestId, access.dramaMode)}
            onRoleFollowUp={(guestId, move) =>
              apply((active) =>
                applyRoleCoordinationMove(active, token, guestId, move, access.dramaMode)
              )
            }
            moveKinds={moveKinds}
            betrayerContactIds={betrayerContacts}
            voteTargetIds={eligibleBanishmentTargets(run, run.humanId)}
            day={run.day}
            conversation={conversation}
            recent={recent}
            investigation={investigation}
            intel={
              lead &&
              access.realityMode &&
              stage === 'social' && (
                <WitnessLeadCard
                  lead={lead}
                  onAsk={() => apply((active) => askWitness(active, token))}
                />
              )
            }
            onClose={() => setSocialOpen(false)}
            recruitmentClaim={
              recruitmentClaim && {
                ...recruitmentClaim,
                onShare: (id) => void apply((active) => shareRecruitmentClaim(active, token, id)),
              }
            }
            onGeneralMove={
              generalSocialOpen(run)
                ? (kind, guests, details) => {
                    if (!canUseBetrayalsAction(kind, access.realityMode))
                      return openUpgrade('realityMode')
                    return apply((active) =>
                      applyGeneralSocialMove(active, token, kind, guests, details)
                    )
                  }
                : undefined
            }
            onAllianceChange={(id, change, value) => {
              if (!access.realityMode) return openUpgrade('realityMode')
              return apply((active) => applyCastleAllianceChange(active, token, id, change, value))
            }}
            onMove={(kind, suspectId, recipientId, options) => {
              if (kind === 'ask-special-role')
                return apply((active) =>
                  askSpecialRole(active, token, recipientId, access.dramaMode)
                )
              if (kind === 'reveal-castle-role')
                return apply((active) =>
                  revealCastleRole(active, token, recipientId, access.dramaMode)
                )
              if (!canUseBetrayalsAction(kind, access.realityMode))
                return openUpgrade('realityMode')
              return apply((active) => {
                if (!canSocialize) return active
                const choice =
                  kind === 'question'
                    ? banishmentOpinion(
                        active,
                        recipientId,
                        eligibleBanishmentTargets(active, active.humanId)
                      )?.suspectId
                    : suspectId
                const next = applySocialMove(active, token, {
                  actorId: active.humanId,
                  recipientId,
                  kind,
                  suspectId: choice,
                  ...options,
                })
                return resolveIncomingVoteCounter(active, next, socialEntry?.counterInteractionId)
              })
            }}
          />
        )}
        {!prize && incomingOpen && !atRoundTable && (
          <BetrayalsIncomingInteractions
            interactions={incoming}
            initialLiveInteraction={initialLiveIncoming}
            liveRoomFor={liveChatEnabled ? liveRoomForIncoming : undefined}
            liveRecharge={liveRecharge}
            onLiveReply={(interaction, requestId, outcome, cost) => {
              apply((active) => {
                const next = recordBetrayalsLiveConnection(
                  active,
                  token,
                  interaction.speaker.id,
                  requestId,
                  outcome,
                  cost
                )
                return respondToIncomingInteraction(
                  next,
                  commandToken(next),
                  interaction.id,
                  'live-reply'
                )
              })
            }}
            resources={socialResources}
            energyRecharge={inboxRecharge}
            hasRealityMode={access.realityMode}
            hasMyPulse={access.myPulse}
            readIds={readIncoming}
            onRead={markIncomingRead}
            onOpenIntel={(guestId) => investigation.openPulse(guestId)}
            onClose={() => setIncomingOpen(false)}
            onDiscussVote={
              run.dayFlow && (stage === 'after-immunity' || (castleDay && stage === 'social'))
                ? (id, interactionId) =>
                    openSocial(id, { action: 'vote-plan', counterInteractionId: interactionId })
                : undefined
            }
            onRespond={respondInInbox}
          />
        )}
        {humanRole && castleRoleOpen && (
          <CastleRoleDialog
            allegiance={humanRole}
            card={roleCard}
            onClose={() => setCastleRoleOpen(false)}
          />
        )}
        <BetrayalsUtilityPanel
          utilities={utilities}
          profiles={profiles}
          market={market}
          onUpgrade={openUpgrade}
        />
      </main>
      {showConclaveDialog && (
        <ConclaveDiscussion
          key={conclaveKey}
          subphase={subphase}
          cast={visibleConclaveGuests}
          liveRoom={conclaveLiveRoom}
          liveRecharge={liveRecharge}
          view={view}
          vote={conclave ?? undefined}
          recruitmentTargets={recruitmentTargets}
          recruitmentKind={recruitmentChoice?.offerKind}
          showFilm={playNightFilm}
          line={conclaveLine}
          step={conclaveStep}
          total={conclaveLines.length}
          selectedId={selected}
          onSelect={setSelected}
          onAdvance={() => {
            if (showSealedBallot) utilities.playEffect('ui:risk_wheel_click', 0.5)
            advanceConclave(alphaArmed)
          }}
          ballotControl={
            <>
              {!recruitmentTargets && alphaControl}
              {invitationControl}
              {run.private.recruitment?.rejectedProposalDay === run.day && (
                <p>The Conclave could not agree on an invitation. Choose a murder target.</p>
              )}
            </>
          }
          doubleVote={alphaArmed}
          onBack={() => moveConclave(conclaveStep - 1)}
          onSkip={() => moveConclave(conclaveLines.length)}
          onOpenQa={CastleQaDialog ? () => setQaOpen(true) : undefined}
          opening={openingConclave}
          verdict={conclaveVerdict}
          sealedVerdict={sealedVerdict}
          playEffect={utilities.playEffect}
          onFinishFilm={sealedIntro ? () => setSeenSealedIntro(conclaveKey) : finishCue}
        />
      )}
      {!prize && discussion && !cue && (
        <RoundTableDiscussion
          key={discussionKey}
          run={run}
          open={discussionVisible}
          liveRoom={tableLiveRoom}
          liveRecharge={liveRecharge}
          art={artBase + 'council.jpg'}
          reducedMotion={utilities.preferences.reducedMotion}
          onBack={() => {
            utilities.playEffect('ui:navigate', 0.45)
            setClosedDiscussion(discussionKey)
          }}
          hasRealityMode={access.realityMode}
          onUpgrade={() => openUpgrade('realityMode')}
          onSleepTable={
            sleepyTable && !requiredReply ? () => applyAtTable(sleepRoundTable) : undefined
          }
          onOpenQa={CastleQaDialog ? () => setQaOpen(true) : undefined}
          onStartClock={() =>
            applyAtTable((active, command) =>
              startTableDiscussionClock(active, command, Date.now())
            )
          }
          onLiveReaction={(exchange) =>
            applyAtTable((active, command) =>
              recordLiveTableReaction(active, command, exchange, Date.now())
            )
          }
          onListen={() => applyAtTable(listenToTable)}
          onSway={(choice) => {
            if (!canUseBetrayalsTableSway(choice, access.realityMode))
              return openUpgrade('realityMode')
            utilities.playEffect('ui:risk_wheel_click', 0.5)
            applyAtTable((active, command) =>
              choice
                ? recordTableExchange(active, command, choice)
                : recordTableSway(active, command, null)
            )
          }}
        />
      )}
      {cue === 'safety-results' && (
        <SafetyResults
          rows={safetyResultsFor(run, viewerId, castName)}
          publicResults={visibleShieldResults}
          gameKey={run.challengeHistory?.at(-1)}
          rewardedReveal={
            viewerId === run.humanId && run.private.safetyStandings?.rewardedReveal === true
          }
          onRevealWinners={canRevealSafetyWinners(run, viewerId) ? claimSafetyWinners : undefined}
          onComplete={finishCue}
        />
      )}
      {forestOverlay && forestRequest && forestState && (
        <ForestCinema key={'forest:' + run.id}>
          <BetrayalsFinaleSequence
            key={presentationId + ':' + forestRequest.kind}
            run={run}
            request={forestRequest}
            state={forestState}
            playerPortrait={portrait}
            canVote={canChooseFire}
            onVote={(choice) => end(choice === 'banish')}
            onPosition={(id, stance) =>
              apply((active) => recordFinalePosition(active, token, id, stance))
            }
            onBack={() => setFireOpen(false)}
            onReveal={() => setRevealedFinaleId(presentationId ?? undefined)}
            onContinue={finishCue}
            ballot={
              forestBallot
                ? {
                    targets,
                    selected,
                    onSelect: setSelected,
                    label: play.label,
                    disabled: play.disabled || Boolean(run.pendingAdBreak),
                    onSubmit: play.onClick,
                    count: tableFeed,
                    runoff: Boolean(run.runoffIds),
                  }
                : undefined
            }
          />
        </ForestCinema>
      )}
      {cinematic && compactExit && (
        <BriefRosterExit
          key={cinematic.id}
          scene={cinematic}
          onComplete={finishCue}
          playEffect={playCeremonyEffect}
        />
      )}
      {cinematic && !compactExit && (
        <CinematicScene
          key={
            cinematic.kind === 'recruitment-offer' || cinematic.kind === 'recruitment-answer'
              ? run.id + ':' + run.day + ':recruitment'
              : cinematic.id
          }
          scene={cinematic}
          reducedMotion={utilities.preferences.reducedMotion || shownCue === 'awakening'}
          autoAdvance={
            cue !== 'death-letter' && cue !== 'departure' && (run.presentation?.length ?? 0) > 1
          }
          fadeToGame={(run.presentation?.length ?? 0) <= 1}
          playEffect={playCeremonyEffect}
          onFinaleReveal={setRevealedFinaleId}
          onRecruitmentAnswer={(accept) => {
            void apply((active) => answerRecruitment(active, token, accept), 'recruitment-offer')
          }}
          onDepartureWalkChange={(id) => {
            if (id) SoundManager.stop(loyalRevealCue)
            setDepartureWalkId(id)
          }}
          onDepartureBetrayalChange={setDepartureBetrayalId}
          getRosterSeat={getRosterSeat}
          onComplete={finishCue}
        />
      )}
      {leaveOpen && (
        <BetrayalsLeaveDialog
          onClose={() => setLeaveOpen(false)}
          onLeave={leaveSeason}
          motion={motion}
        />
      )}
      {rewindTarget && (
        <BetrayalsRewardActions
          key={run.id}
          rewindTarget={rewindTarget}
          onClaim={claimSeasonRewind}
          onLeave={() => {
            setName(human?.name ?? '')
            return leaveSeason(stage !== 'settled', true)
          }}
          motion={motion}
        />
      )}
      <BetrayalsAdBreak active={adBreak.active} />
      {CastleQaDialog && qaOpen && (
        <Suspense fallback={null}>
          <CastleQaDialog
            run={run}
            onClose={() => setQaOpen(false)}
            onSimulate={simulateQa}
            challenge={
              canPlay && (stage === 'immunity' || stage === 'safety')
                ? {
                    games: eligibleChallengeGames(run),
                    currentGame: game?.title,
                    overrideKey: qaGameKey,
                    onChange: (key) => setQaGame(key ? { challenge: qaChallenge, key } : undefined),
                  }
                : undefined
            }
          />
        </Suspense>
      )}
      {seasonTutorial(run)}
      <PortraitOrientationGuard />
    </BetrayalsCastNamesContext>
  )
}
