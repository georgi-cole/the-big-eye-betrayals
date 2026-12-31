import { mulberry32, seededPick, seededPickN } from '../store/rng.ts'
import { initializeSocialWallets } from './socialResources.ts'
import type { SocialWallet } from './socialResources.ts'
import { hasPaidNightShield } from './economy.ts'
import { MAX_BETRAYERS, MIN_BETRAYERS, NIGHT_SHIELD_COUNT } from './seasonPhases.ts'
import { rewindOffer } from './seasonRewards.ts'
import { BALANCED_START_BETRAYERS } from './conversionRules.ts'
import {
  CASTLE_ROLE_CATALOG,
  CASTLE_ROLE_PLAYTEST,
  DRAMA_ROLE_ODDS,
  dealCastleRoles,
  dealBalancedCastleRoles,
  isCastleRoleId,
  isConcealedSecretBetrayer,
  publicLoyalReturn,
} from './castleRoles.ts'
import type { CastleRoleCard, CastleRoleId, CastleRolePreview } from './castleRoles.ts'

import {
  GREAT_HALL_VICTIM_ID,
  isOpeningCinematic,
  openingContactFollowUp,
  openingTableProtected,
  syncOpeningProgress,
  type FirstSeasonOpening,
} from './firstSeasonOpening.ts'

export const CAST_SIZE = 25
export const MAX_TABLE_ROUNDS = 3
export const MAX_TABLE_INTERACTIONS = 3
export const RULES_VERSION = 1
export const PHASES = [
  'role-reveal',
  'dawn',
  'social',
  'immunity',
  'after-immunity',
  'safety',
  'shield-deals',
  'round-table',
  'table-reveal',
  'cocktail',
  'night',
  'night-resolved',
  'final-challenge',
  'final-banishment',
  'end-vote',
  'settled',
] as const

export type Phase = (typeof PHASES)[number]
export type Role = 'loyal' | 'betrayer'
export type RealityPreset = 'off' | 'casual' | 'tv' | 'adult'
export type Contestant = {
  id: string
  name: string
  portrait?: string
}

export type Seat = Contestant & {
  exit?: {
    cause: 'banished' | 'night' | 'plain-sight' | 'ultimatum'
    day: number
    revealedRole?: Role
  }
}

export type RunOptions = { realityMode: RealityPreset; castleRoles?: boolean }
export const INCOMING_ANSWERS = ['engage', 'listen', 'dismiss'] as const
export type IncomingAnswer = (typeof INCOMING_ANSWERS)[number]
export type IncomingResponse = IncomingAnswer | 'countered' | 'discussed-live'
export const NIGHT_SHIELD_MOVES = [
  'shield-gift',
  'shield-claim',
  'shield-deny',
  'ask-shield',
  'shield-tip',
] as const
export const BETRAYER_SOCIAL_MOVES = ['plan-diversion', 'arrange-cover', 'keep-distance'] as const
export type NightShieldClaim = 'has' | 'none'
export type NightShieldPlan = 'keep' | 'open-to-gift' | 'private'

export type SocialReaction =
  | 'wary'
  | 'trusts'
  | 'uncertain'
  | 'held-back'
  | 'landed'
  | 'unmoved'
  | 'backfired'
  | 'repaired'
  | 'end'
  | 'banish'

export type CastleAlliance = {
  conclave?: true
  id: string
  name: string
  leaderId: string
  coLeaderId?: string
  memberIds: string[]
  closed?: boolean
}

export type LiveConnectionOutcome = 'warmer' | 'strained'
export const liveConnectionDailyLimit = 2
export const ROUND_TABLE_DISCUSSION_MINUTES = 5
export const LIVE_TABLE_REACTIONS = [
  'supportive',
  'reconciling',
  'challenging',
  'hostile',
  'disruptive',
] as const
export type LiveTableReaction = (typeof LIVE_TABLE_REACTIONS)[number]

export function isLiveTableReaction(value: unknown): value is LiveTableReaction {
  return LIVE_TABLE_REACTIONS.some((reaction) => reaction === value)
}

export function isLiveConnectionOutcome(value: unknown): value is LiveConnectionOutcome {
  return value === 'warmer' || value === 'strained'
}

export function isLiveConnectionRequestId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value)
}

export type SocialEntry = {
  day: number
  actorId: string
  recipientId: string
  kind:
    | 'rapport'
    | 'live-conversation'
    | 'live-table'
    | 'question'
    | 'alliance'
    | 'end-pact'
    | 'vote-plan'
    | 'ask-about'
    | 'share-suspicion'
    | 'defend-guest'
    | 'mend-fences'
    | 'debrief'
    | 'ask-end'
    | 'group-chat'
    | 'lay-low'
    | 'explore-castle'
    | 'eavesdrop'
    | 'found-alliance'
    | 'consult-alliance'
    | 'sway-alliance'
    | 'secret-meeting'
    | 'alliance-update'
    | 'shield-request'
    | 'shield-plans'
    | 'promise-shield'
    | 'ask-to-cover'
    | 'broker-shield'
    | 'arrange-breakfast'
    | 'leave-account'
    | 'reveal-castle-role'
    | 'ask-special-role'
    | 'share-extrasense-reading'
    | 'answer-extrasense-question'
    | 'request-doctor-ward'
    | 'castle-role-strategy'
    | 'castle-role-rumor'
    | 'castle-role-intel'
    | 'table-pressure'
    | (typeof BETRAYER_SOCIAL_MOVES)[number]
    | (typeof NIGHT_SHIELD_MOVES)[number]
  suspectId?: string
  liveConnection?: { requestId: string; outcome: LiveConnectionOutcome }
  liveTable?: { requestId: string; reaction: LiveTableReaction; directed?: true }
  tablePressure?: import('./tableConsequences.ts').TablePressure
  roleIntel?: import('./roleAi.ts').CastleRoleIntel
  roleClaim?: CastleRoleId | 'loyal' | 'withheld'
  roleReadingNight?: number
  roleReadingHasRole?: boolean
  roleQuestionReply?: 'unchecked' | 'pass' | 'consider'
  roleStrategyId?: import('./roleStrategyRules.ts').RoleStrategyId
  roleStrategyReply?: 'consider' | 'promise' | 'decline'
  roleStrategyFulfilledDay?: number
  roleStrategySurveyBetrayer?: boolean
  roleStrategyJudgment?: import('./roleJudgment.ts').RoleAdvice
  roleStrategyReturnReason?: import('./mediumReturnOpinion.ts').MediumReturnReason
  disclosedRole?: CastleRoleId
  witnessReportId?: string
  shieldReply?: NightShieldClaim | 'private'
  shieldPlan?: NightShieldPlan
  accepted?: boolean
  alliance?: CastleAlliance
  voteOpinion?: import('./banishmentOpinion.ts').VoteOpinion
  consultation?: import('./allianceConsultation.ts').AllianceConsultationTopic
  meeting?: import('./dayMeetings.ts').DayMeeting
  allianceChange?: import('./allianceRecords.ts').CastleAllianceChange
  allianceVotePassed?: boolean
  declinedIds?: string[]
  reaction?: SocialReaction
  pledgeResult?: { actor: boolean; recipient: boolean } | 'void'
}

export type TableReceipt = {
  banishedId: string
  blind: boolean
  tally: Record<string, number>
  tiedByDraw: boolean
  revealedBallots?: Ballot[]
  firstBallots?: Ballot[]
  campaigns?: TableArgument[]
  witnesses?: { speakerId: string; targetId: string }[]
  defenses?: { speakerId: string; targetId: string }[]
}

export const PRESENTATION_CUES = [
  'conclave-arrival',
  'conclave-shadow',
  'conclave-seal',
  'nightfall',
  'castle-wakes',
  'sunrise',
  'awakening',
  'shield',
  'safety-results',
  'shared-chain-results',
  'death-letter',
  'great-hall-verdict',
  'recruitment-offer',
  'recruitment-answer',
  'round-table',
  'departure',
  'elimination',
  'sunset',
  'interlude',
  'final-five',
  'fire-verdict',
  'finale',
  'credits',
  'promo',
] as const

export type PresentationCue = (typeof PRESENTATION_CUES)[number]
export type EndVote = { voterId: string; choice: 'end' | 'banish' }

export type SafetyStanding = { contestantId: string; score: number; forfeited?: boolean }

export type Ballot = { voterId: string; targetId: string; weight?: 2 }
export type TableCount = { round: number; ballots: Ballot[]; tiedIds: string[] }
export type TableSway = {
  targetId: string
  tone: 'careful' | 'forceful'
  evidence?: import('./intel.ts').TableEvidence
  investigation?: import('./investigationEvidence.ts').InvestigationCase
  stance?: 'question' | 'defend'
}

export type TableArgument = TableSway & {
  speakerId: string
  basis: 'impression' | 'conversation' | 'record'
  exchange?: true
  briefing?: 'main' | 'other'
}

export type CaseReview = {
  day: number
  speakerId: string
  targetId: string
  result: 'caught' | 'missed'
}

export type Run = {
  edition: 'betrayals'
  version: typeof RULES_VERSION
  /** A missing value keeps the rules of seasons saved before the rebalance. */
  ruleset?: 'balanced-v2'
  id: string
  seasonNumber?: number
  firstSeasonOpening?: FirstSeasonOpening
  revision: number
  phase: Phase
  day: number
  humanId: string
  options: RunOptions
  seats: Seat[]
  private: {
    betrayers: string[]
    castleRoles?: CastleRoleCard[]
    departurePower?: {
      roleId: 'last-will' | 'kamikaze'
      guestId: string
      protectedIds: string[]
    }
    hiddenBetrayerIds?: string[]
    humanConclaveGuestIds?: string[]
    betrayerConfrontations?: import('./betrayerConfrontation.ts').BetrayerConfrontation[]
    // One owner per awarded shield. Two shields may be held by the same guest.
    nightShieldIds: string[]
    nightShieldAwardIds?: string[]
    lastShieldSave?: { day: number; id: string }
    safetyStandings?: {
      day: number
      publicResults?: boolean
      rewardedReveal?: true
      rows: SafetyStanding[]
      requestId?: string
      requestSawAward?: true
      dealsClosed?: true
    }
    pendingTable?: TableReceipt
    conclaveVote?: { nominations: Ballot[]; runoff?: Ballot[] }
    recruitmentSeed?: number
    humanRecruitmentOffered?: true
    recruitment?: import('./recruitment.ts').RecruitmentState
    pendingNight?: {
      targetId: string | null
      blocked: boolean
      byDraw?: boolean
      filmPlayed?: boolean
      recruitedId?: string
      recruitmentOutcome?: 'declined' | 'blocked'
      humanRecruitmentKind?: import('./recruitment.ts').RecruitmentKind
      ultimatumRefused?: true
      sealedBallot?: Ballot & { shortlist: string[] }
      castleEffect?:
        | { kind: 'good-witch' | 'cursed' }
        | { kind: 'illusionist'; originalTargetId: string }
    }
  }
  publicSeed: number
  pot: number
  /** Seasons started before the per-game prize rules retain their original economy. */
  prizeRulesVersion?: 2
  pendingChallengePrize?: {
    id: string
    day: number
    phase: 'immunity' | 'safety' | 'final-challenge'
    gameKey: string
    amount: number
    lines: { label: string; amount: number; detail?: string }[]
    cap: number | null
  }
  challengeHistory?: string[]
  seasonRewards?: import('./seasonRewards.ts').SeasonRewards
  economy?: import('./economy.ts').BetrayalsEconomy
  pendingAdBreak?: import('./adBreakPolicy.ts').BetrayalsAdBreakEvent
  social: SocialEntry[]
  activity?: import('./gameLog.ts').GameLogEntry[]
  investigation?: import('./investigationRecords.ts').Investigation
  witnessLead?: import('./intel.ts').WitnessLead
  socialWallets?: Record<string, SocialWallet>
  liveEnergyReceipts?: { day: number; ids: string[] }
  engagement?: import('./engagement.ts').EngagementNote[]
  incomingResponses?: Record<string, IncomingResponse>
  presentation?: PresentationCue[]
  immunityId?: string
  votePlans?: import('./votePlans.ts').VotePlans
  dayFlow?: import('./dayFlowState.ts').DayFlow
  castleMoments?: import('./castleLifeBank.ts').CastleMoment[]
  runoffIds?: string[]
  tableRound?: number
  tableCount?: TableCount
  tableFirstBallots?: Ballot[]
  tableSway?: TableSway | null
  tableDeadline?: number
  tableArguments?: TableArgument[]
  caseReviews?: CaseReview[]
  lastTable?: TableReceipt
  lastDawn?: { day: number; eliminatedId: string | null }
  fireVotes?: readonly EndVote[]
  fireRounds?: readonly { votes: EndVote[]; remainingIds: string[] }[]
  finalBanishments?: string[]
  loyalSweep?: { finalists?: readonly string[] }
  result?: {
    reason: 'last-betrayer' | 'unanimous' | 'final-two' | 'betrayers-only'
    winningRole: Role | 'none'
    payouts: Record<string, number>
  }
}

export type CommandToken = { runId: string; revision: number; phase: Phase }

export function hashId(id: string): number {
  return Array.from(id).reduce(
    (hash, character) => (Math.imul(hash, 31) + character.charCodeAt(0)) | 0,
    0
  )
}

export function eligibleBanishmentTargets(run: Run, voterId: string): string[] {
  return run.seats
    .filter(
      ({ id, exit }) =>
        !exit &&
        id !== voterId &&
        !openingTableProtected(run, id) &&
        (run.phase === 'final-banishment' || id !== run.immunityId) &&
        (!run.runoffIds || run.runoffIds.includes(id))
    )
    .map(({ id }) => id)
    .filter((id) => {
      if (run.ruleset === 'balanced-v2' || voterId === run.humanId) return true
      const returned = publicLoyalReturn(run, id)
      return !returned || returned.laterBetrayerExit === 'public'
    })
}

export function commandToken(run: Run): CommandToken {
  return { runId: run.id, revision: run.revision, phase: run.phase }
}

export function isCurrentCommand(run: Run, token: CommandToken): boolean {
  return token.runId === run.id && token.revision === run.revision && token.phase === run.phase
}

export function startRun(
  human: Contestant,
  aiPool: readonly Contestant[],
  options: RunOptions,
  entropy: {
    id: string
    roleSeed: number
    publicSeed: number
    previewCastleRole?: CastleRolePreview
    ruleset?: 'balanced-v2' | 'legacy'
    opening?: FirstSeasonOpening
  }
): Run {
  if (!human.id.trim() || !human.name.trim() || !entropy.id.trim()) {
    throw new Error('A run needs a valid human contestant and ID.')
  }

  const eligible = new Map<string, Contestant>()
  for (const entry of aiPool) {
    if (entry.id !== human.id && entry.id.trim() && entry.name.trim() && !eligible.has(entry.id)) {
      eligible.set(entry.id, entry)
    }
  }
  if (eligible.size < CAST_SIZE - 1) {
    throw new Error(`Betrayals requires ${CAST_SIZE - 1} distinct AI contestants.`)
  }

  const castRandom = mulberry32(entropy.publicSeed)
  const participants = entropy.opening?.participants ?? []
  const required = participants.map((id) => {
    const seat = eligible.get(id)
    if (!seat) throw new Error('Missing first-season guest: ' + id)
    eligible.delete(id)
    return seat
  })
  const sampled = seededPickN(castRandom, [...eligible.values()], CAST_SIZE - 1 - required.length)
  const roster = required.length
    ? seededPickN(castRandom, [...required, ...sampled], CAST_SIZE - 1)
    : sampled
  const privateRandom = mulberry32(entropy.roleSeed)
  const openingRoll = privateRandom()
  const balanced = entropy.ruleset === 'balanced-v2'
  const betrayerCount = balanced
    ? BALANCED_START_BETRAYERS
    : openingRoll < 0.25
      ? MIN_BETRAYERS
      : openingRoll < 0.85
        ? 4
        : MAX_BETRAYERS
  const seats = [human, ...roster].map(({ id, name, portrait }) => ({ id, name, portrait }))

  const roleSeats =
    entropy.opening?.hallMurder === 'pending'
      ? seats.filter(({ id }) => id !== GREAT_HALL_VICTIM_ID)
      : seats
  const betrayers = seededPickN(privateRandom, roleSeats, betrayerCount).map(({ id }) => id)
  const recruitmentSeed = Math.floor(privateRandom() * 2 ** 32)
  let castleRoles: CastleRoleCard[] | undefined
  if (options.castleRoles) {
    const roleRandom = mulberry32(entropy.roleSeed ^ 0x4c629e13)
    const { previewCastleRole } = entropy
    const guestIds = roleSeats.map(({ id }) => id)
    const { special, betrayer } = DRAMA_ROLE_ODDS
    const standardRole = previewCastleRole === 'loyal' || previewCastleRole === 'betrayer'
    const previewRole = isCastleRoleId(previewCastleRole) ? previewCastleRole : undefined
    const roll = standardRole || previewRole ? 0 : roleRandom() * 100
    const roleId = standardRole
      ? undefined
      : (previewRole ?? (roll < special ? seededPick(roleRandom, CASTLE_ROLE_PLAYTEST) : undefined))
    const wantsBetrayer = standardRole
      ? previewCastleRole === 'betrayer'
      : roleId
        ? CASTLE_ROLE_CATALOG[roleId].faction === 'betrayer'
        : roll < special + betrayer
    const humanPosition = betrayers.indexOf(human.id)
    if (wantsBetrayer && humanPosition === -1)
      betrayers[betrayers.indexOf(seededPick(roleRandom, betrayers))] = human.id
    if (!wantsBetrayer && humanPosition !== -1) {
      betrayers[humanPosition] = seededPick(
        roleRandom,
        guestIds.filter((id) => !betrayers.includes(id))
      )
    }
    const deal = balanced ? dealBalancedCastleRoles : dealCastleRoles
    castleRoles = deal(roleRandom, guestIds, betrayers, { guestId: human.id, roleId })
  }
  const secret = castleRoles?.find(({ roleId }) => roleId === 'secret-betrayer')

  return {
    edition: 'betrayals',
    version: RULES_VERSION,
    ...(balanced && { ruleset: 'balanced-v2' as const }),
    id: entropy.id,
    ...(entropy.opening && { firstSeasonOpening: entropy.opening }),
    revision: 0,
    phase: 'role-reveal',
    day: 1,
    humanId: human.id,
    options: {
      realityMode: options.realityMode,
      ...(options.castleRoles !== undefined ? { castleRoles: options.castleRoles } : {}),
    },
    seats,
    private: {
      betrayers,
      ...(castleRoles ? { castleRoles } : {}),
      ...(secret && { hiddenBetrayerIds: [secret.guestId] }),
      nightShieldIds: [],
      recruitmentSeed,
    },
    publicSeed: entropy.publicSeed,
    prizeRulesVersion: 2,
    pot: 0,
    social: [],
    socialWallets: initializeSocialWallets(seats, 1, options.realityMode),
  }
}

export function acknowledgeRole(run: Run, token: CommandToken): Run {
  if (
    run.phase !== 'role-reveal' ||
    !isCurrentCommand(run, token) ||
    isOpeningCinematic(run.firstSeasonOpening?.beat)
  )
    return run
  return syncOpeningProgress(run, { ...run, phase: 'dawn', revision: run.revision + 1 })
}

export function advancePreparation(run: Run, token: CommandToken): Run {
  if (!isCurrentCommand(run, token)) return run
  if (run.phase === 'dawn') {
    if (run.firstSeasonOpening?.beat === 'protection') return run
    const contact = openingContactFollowUp(run)
    if (contact?.required) return run
    return syncOpeningProgress(run, {
      ...run,
      phase: run.dayFlow?.castleDay || contact ? 'immunity' : 'social',
      revision: run.revision + 1,
    })
  }
  if (run.phase === 'social')
    return {
      ...run,
      phase: run.dayFlow?.castleDay ? 'safety' : 'immunity',
      revision: run.revision + 1,
    }
  return run
}

export function activeBetrayerIds(run: Pick<Run, 'seats' | 'private'>) {
  return run.seats
    .filter(({ id, exit }) => !exit && run.private.betrayers.includes(id))
    .map(({ id }) => id)
}

export function knownTeammateIds(run: Run, actorId: string | null): string[] {
  if (
    !actorId ||
    !run.private.betrayers.includes(actorId) ||
    isConcealedSecretBetrayer(run, actorId) ||
    !run.seats.some(({ id, exit }) => id === actorId && !exit)
  )
    return []
  return run.seats
    .filter(
      ({ id, exit }) =>
        !exit &&
        id !== actorId &&
        run.private.betrayers.includes(id) &&
        !run.private.hiddenBetrayerIds?.includes(id)
    )
    .map(({ id }) => id)
}

export function nightShieldWinners(run: Run): readonly string[] {
  const standings = run.private.safetyStandings
  return standings?.day === run.day
    ? standings.rows.slice(0, NIGHT_SHIELD_COUNT).map(({ contestantId }) => contestantId)
    : (run.private.nightShieldAwardIds ?? run.private.nightShieldIds)
}

export function publicNightShieldWinners(run: Run): readonly string[] {
  const standings = run.private.safetyStandings
  return standings?.day === run.day && standings.publicResults ? nightShieldWinners(run) : []
}

export function viewFor(run: Run, actorId: string | null) {
  const actor = actorId ? run.seats.find(({ id }) => id === actorId) : undefined
  const role: Role | null = actor
    ? run.private.betrayers.includes(actor.id)
      ? 'betrayer'
      : 'loyal'
    : null
  const activeActor = actor && !actor.exit
  const teammateIds = knownTeammateIds(run, actorId)
  const knownConclaveBetrayerIds =
    actorId === run.humanId &&
    activeActor &&
    role === 'betrayer' &&
    !isConcealedSecretBetrayer(run, actorId)
      ? (run.private.humanConclaveGuestIds ?? []).filter(
          (id) => id === actorId || teammateIds.includes(id)
        )
      : []
  const nightShieldCount = activeActor
    ? run.private.nightShieldIds.filter((id) => id === actor.id).length
    : 0
  const purchasedNightShieldActive = Boolean(activeActor && hasPaidNightShield(run, actor.id))
  // Teammates see who won at Safety, but don't get updates about private handoffs.
  const shieldCycle =
    run.phase === 'shield-deals' ||
    run.phase === 'round-table' ||
    (run.phase === 'table-reveal' && !run.private.pendingTable?.blind) ||
    run.phase === 'cocktail' ||
    run.phase === 'night' ||
    run.phase === 'night-resolved'
  const publicNightShieldWinnerIds = shieldCycle ? publicNightShieldWinners(run) : []
  const knownNightShieldIds = new Set(publicNightShieldWinnerIds)
  if (shieldCycle) {
    for (const id of nightShieldWinners(run)) {
      if (teammateIds.includes(id)) knownNightShieldIds.add(id)
    }
  }
  if (activeActor && (nightShieldCount || purchasedNightShieldActive))
    knownNightShieldIds.add(actor.id)

  const revealFinaleRoles =
    run.phase === 'settled' && run.result && !run.presentation?.length && !rewindOffer(run)

  return {
    phase: run.phase,
    day: run.day,
    role,
    teammateIds,
    knownConclaveBetrayerIds,
    knownNightShieldIds: [...knownNightShieldIds],
    publicNightShieldWinnerIds,
    hasNightShield: nightShieldCount > 0 || purchasedNightShieldActive,
    nightShieldCount,
    purchasedNightShieldActive,
    seats: run.seats.map(({ id, name, portrait, exit }) => ({
      id,
      name,
      portrait,
      exit: exit
        ? {
            ...exit,
            cause: exit.cause === 'ultimatum' && id !== actorId ? ('night' as const) : exit.cause,
          }
        : undefined,
      finaleRole: revealFinaleRoles
        ? run.private.betrayers.includes(id)
          ? 'betrayer'
          : 'loyal'
        : undefined,
      fullImmunity: !exit && id === run.immunityId,
    })),
  }
}
