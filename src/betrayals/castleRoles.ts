import { seededPick } from '../store/rng.ts'
import { fulfillRoleStrategy } from './roleStrategyEffects.ts'
import type { Role, Run } from './run.ts'
import { FINALE_CAST_SIZE } from './seasonPhases.ts'

type CastleRoleDetails = { title: string; description: string; faction: Role }

export const MAYOR_MAX_USES = 2
export const INFLUENCE_ROLE_MAX_USES = 2
export const MAYOR_LAST_DAY = 10
export const COLUMBUS_GROUP_SIZE = 5
export const BALANCED_COLUMBUS_GROUP_SIZE = 3
export const ILLUSIONIST_GROUP_SIZE = 2
export const BALANCED_CASTLE_ROLE_COUNT = 4

export function columbusGroupSize(run: Pick<Run, 'ruleset'>): number {
  return run.ruleset === 'balanced-v2' ? BALANCED_COLUMBUS_GROUP_SIZE : COLUMBUS_GROUP_SIZE
}
export const ROLE_IMPACT_MIN_CAST = 8
export const SECRET_BETRAYER_CAST = 17
export const CHANGE_OF_HEART_CAST = 13
export const DRAMA_ROLE_ODDS = { special: 85, betrayer: 10, loyal: 5 } as const

export const CASTLE_ROLE_CATALOG = {
  'secret-betrayer': {
    title: 'Secret Betrayer',
    description:
      'While hidden, choose the murder target from a sealed shortlist. Join the Conclave when seventeen guests remain.',
    faction: 'betrayer',
  },
  doctor: {
    title: 'Doctor',
    description: 'Protect one guest per night. You can protect yourself once per season.',
    faction: 'loyal',
  },
  medium: {
    title: 'Medium',
    description:
      'Once per season at dawn, bring back a murdered guest or a banished guest whose Loyal allegiance was revealed.',
    faction: 'loyal',
  },
  extrasense: {
    title: 'Extrasense',
    description: 'Check whether one other guest holds a Castle Role each night.',
    faction: 'loyal',
  },
  mayor: {
    title: 'Mayor',
    description: `Double your first ballot at up to ${MAYOR_MAX_USES} Round Tables through Day ${MAYOR_LAST_DAY}.`,
    faction: 'loyal',
  },
  'last-will': {
    title: 'Last Will',
    description: 'Upon leaving, reveal the current allegiance and role of one remaining guest.',
    faction: 'loyal',
  },
  cursed: {
    title: 'Cursed',
    description:
      'Join the Betrayers at dawn if the Conclave deliberately targets you and the letter would have killed you.',
    faction: 'loyal',
  },
  'alpha-betrayer': {
    title: 'Alpha Betrayer',
    description: 'Double your opening nomination at up to two separate Conclaves.',
    faction: 'betrayer',
  },
  'bad-witch': {
    title: 'Bad Witch',
    description:
      'As a Betrayer, put the guests to sleep once and cancel that Round Table before voting.',
    faction: 'betrayer',
  },
  'good-witch': {
    title: 'Good Witch',
    description:
      'Once per season, put the Betrayers to sleep before the Conclave and prevent a murder.',
    faction: 'loyal',
  },
  illusionist: {
    title: 'Illusionist',
    description:
      'Once per season, redirect the letter. The castle chooses a different guest to receive it. Immunity and shields still protect them.',
    faction: 'loyal',
  },
  kamikaze: {
    title: 'Kamikaze',
    description: 'Upon leaving, try to take one remaining guest with you.',
    faction: 'loyal',
  },
  columbus: {
    title: 'Columbus',
    description:
      'Once per season, check five other guests and learn whether at least one is a Betrayer. You don’t learn which guest or how many.',
    faction: 'loyal',
  },
  introvert: {
    title: 'Introvert',
    description:
      'Social is closed every even-numbered day until the Final Five. You can still reply in the Inbox and vote.',
    faction: 'loyal',
  },
  fatigued: {
    title: 'The Fatigued',
    description:
      'Choose between the Immunity Trial and the Shield Trial each day. You can compete in one of them.',
    faction: 'loyal',
  },
  diva: {
    title: 'The Diva',
    description:
      'Get one private, truthful answer per day about a guest’s own shield or most recent vote.',
    faction: 'loyal',
  },
  politician: {
    title: 'The Politician',
    description: 'Direct one other guest’s first ballot at up to two separate Round Tables.',
    faction: 'loyal',
  },
  'dark-angel': {
    title: 'The Dark Angel',
    description: 'Block one secretly bound Betrayer from targeting you at one Conclave.',
    faction: 'loyal',
  },
  'change-of-heart': {
    title: 'Change of Heart',
    description: 'Receive a private offer to turn after the cast reaches thirteen guests.',
    faction: 'loyal',
  },
} as const satisfies Record<string, CastleRoleDetails>

export type CastleRoleId = keyof typeof CASTLE_ROLE_CATALOG
export const CASTLE_ROLE_PLAYTEST = Object.keys(CASTLE_ROLE_CATALOG) as CastleRoleId[]
export type CastleRolePreview = CastleRoleId | 'loyal' | 'betrayer'
export type NightPower = 'good-witch' | 'illusionist'

export type CastleRoleUse =
  | { roleId: 'doctor'; day: number; targetId: string; saved?: true }
  | {
      roleId: 'extrasense'
      day: number
      targetId: string
      hasRole: boolean
      recentActivity?: boolean
    }
  | { roleId: 'columbus'; day: number; guestIds: readonly string[]; hasBetrayer: boolean }
  | { roleId: 'mayor' | 'cursed' | 'good-witch'; day: number }
  | { roleId: 'illusionist'; day: number; guestIds?: readonly string[] }
  | { roleId: 'secret-betrayer' | 'alpha-betrayer' | 'bad-witch' | 'change-of-heart'; day: number }
  | { roleId: 'fatigued'; day: number; challenge: 'immunity' | 'safety' }
  | {
      roleId: 'medium'
      day: number
      targetId: string
      rememberedVote?: string
      publicLoyal?: true
      laterBetrayerExit?: 'hidden' | 'public'
    }
  | { roleId: 'dark-angel'; day: number; targetId: string; ward?: true; saved?: true }
  | { roleId: 'politician'; day: number; voterId: string; targetId: string }
  | {
      roleId: 'diva'
      day: number
      targetId: string
      fact: 'shield' | 'no-shield' | 'ballot' | 'quiet'
      subjectId?: string
    }
  | {
      roleId: 'last-will'
      day: number
      targetId: string
      allegiance: Role
      revealedRole?: CastleRoleId
    }
  | { roleId: 'kamikaze'; day: number; targetId: string; blocked: boolean; mark?: true }

type CastleRoleChoice =
  | { roleId: 'doctor' | 'extrasense' | 'dark-angel'; targetId: string }
  | { roleId: 'columbus'; guestIds: readonly string[] }
  | { roleId: 'illusionist'; guestIds: readonly string[] }
  | { roleId: 'mayor' | NightPower }

export type CastleRoleCard = {
  roleId: CastleRoleId
  guestId: string
  status: 'ready' | 'used' | 'retired'
  used?: CastleRoleUse
  /** Retains the rules at the time the role was dealt for the role guide. */
  balanced?: true
  extrasenseReadings?: readonly ExtrasenseReading[]
  columbusReadings?: readonly ColumbusReading[]
  previousUse?: CastleRoleUse
  passedDay?: number
  selfWardUsed?: true
  mayorUses?: number
  influenceUses?: number
  boundBetrayerId?: string
}

type ExtrasenseReading = Extract<CastleRoleUse, { roleId: 'extrasense' }>
type ColumbusReading = Extract<CastleRoleUse, { roleId: 'columbus' }>

export function columbusReadingsFor(card?: CastleRoleCard): readonly ColumbusReading[] {
  if (card?.roleId !== 'columbus') return []
  return card.columbusReadings ?? (card.used?.roleId === 'columbus' ? [card.used] : [])
}

export function extrasenseReadingsFor(card?: CastleRoleCard): readonly ExtrasenseReading[] {
  if (card?.roleId !== 'extrasense') return []
  return card.extrasenseReadings ?? (card.used?.roleId === 'extrasense' ? [card.used] : [])
}

const CASTLE_ROLE_COUNT = 3
const incompatible: readonly (readonly [CastleRoleId, CastleRoleId])[] = [
  ['cursed', 'change-of-heart'],
  ['mayor', 'politician'],
  ['good-witch', 'bad-witch'],
  ['last-will', 'columbus'],
  ['introvert', 'fatigued'],
]
const visibleEffects: ReadonlySet<CastleRoleId> = new Set([
  'medium',
  'mayor',
  'last-will',
  'cursed',
  'bad-witch',
  'good-witch',
  'illusionist',
  'kamikaze',
  'change-of-heart',
])
const lateEffects: ReadonlySet<CastleRoleId> = new Set([
  'extrasense',
  'columbus',
  'introvert',
  'fatigued',
  'diva',
])

export function isCastleRoleId(roleId: unknown): roleId is CastleRoleId {
  return typeof roleId === 'string' && Object.hasOwn(CASTLE_ROLE_CATALOG, roleId)
}

// Older seasons may have a pair after removing the Clairvoyant card.
export function compatibleCastleRoleLineup(roles: readonly CastleRoleId[]): boolean {
  return (
    (roles.length === CASTLE_ROLE_COUNT || roles.length === CASTLE_ROLE_COUNT - 1) &&
    new Set(roles).size === roles.length &&
    roles.filter((roleId) => CASTLE_ROLE_CATALOG[roleId].faction === 'betrayer').length <= 1 &&
    roles.some((roleId) => visibleEffects.has(roleId)) &&
    incompatible.every(([left, right]) => !roles.includes(left) || !roles.includes(right))
  )
}

export function compatibleCastleRoleTrio(roles: readonly CastleRoleId[]): boolean {
  return roles.length === CASTLE_ROLE_COUNT && compatibleCastleRoleLineup(roles)
}

export function castleRoleTrios(
  pool: readonly CastleRoleId[] = Object.keys(CASTLE_ROLE_CATALOG) as CastleRoleId[]
): CastleRoleId[][] {
  return pool.flatMap((first, index) =>
    pool.slice(index + 1).flatMap((second, offset) =>
      pool
        .slice(index + offset + 2)
        .map((third) => [first, second, third])
        .filter(compatibleCastleRoleTrio)
    )
  )
}

export function dealCastleRoles(
  random: () => number,
  guestIds: readonly string[],
  betrayers: readonly string[],
  player: { guestId: string; roleId?: CastleRoleId }
): CastleRoleCard[] {
  const trios = castleRoleTrios(CASTLE_ROLE_PLAYTEST)
  const playerRole = player.roleId
  const roles = seededPick(
    random,
    playerRole ? trios.filter((trio) => trio.includes(playerRole)) : trios
  )
  const available = guestIds.filter((id) => id !== player.guestId)
  return roles.map((roleId) => {
    const faction = CASTLE_ROLE_CATALOG[roleId].faction
    const eligible = available.filter((id) => betrayers.includes(id) === (faction === 'betrayer'))
    const guestId = roleId === playerRole ? player.guestId : seededPick(random, eligible)
    const index = available.indexOf(guestId)
    if (index >= 0) available.splice(index, 1)
    return {
      roleId,
      guestId,
      status: 'ready',
      ...(roleId === 'dark-angel' && { boundBetrayerId: seededPick(random, betrayers) }),
    }
  })
}

const balancedProtection: readonly CastleRoleId[] = [
  'doctor',
  'good-witch',
  'dark-angel',
  'illusionist',
]
const balancedInvestigation: readonly CastleRoleId[] = [
  'extrasense',
  'columbus',
  'diva',
  'introvert',
]
const balancedInfluence: readonly CastleRoleId[] = [
  'mayor',
  'politician',
  'last-will',
  'kamikaze',
  'alpha-betrayer',
]
const balancedRecurring: readonly CastleRoleId[] = ['doctor', 'extrasense', 'diva']
const balancedDisruptions: readonly CastleRoleId[] = [
  'bad-witch',
  'good-witch',
  'medium',
  'illusionist',
]

export function compatibleBalancedCastleRoles(
  roles: readonly CastleRoleId[],
  playerRole?: CastleRoleId
): boolean {
  return (
    roles.length === BALANCED_CASTLE_ROLE_COUNT &&
    new Set(roles).size === roles.length &&
    roles.filter((role) => CASTLE_ROLE_CATALOG[role].faction === 'betrayer').length <= 1 &&
    incompatible.every(([left, right]) => !roles.includes(left) || !roles.includes(right)) &&
    roles.filter((role) => balancedDisruptions.includes(role)).length <= 1 &&
    roles.some((role) => balancedProtection.includes(role)) &&
    roles.some((role) => balancedInvestigation.includes(role)) &&
    roles.some((role) => balancedInfluence.includes(role)) &&
    roles.some((role) => role !== playerRole && balancedRecurring.includes(role)) &&
    (!playerRole || roles.includes(playerRole))
  )
}

const balancedLineups = CASTLE_ROLE_PLAYTEST.flatMap((first, index) =>
  CASTLE_ROLE_PLAYTEST.slice(index + 1).flatMap((second, offset) =>
    CASTLE_ROLE_PLAYTEST.slice(index + offset + 2).flatMap((third, last) =>
      CASTLE_ROLE_PLAYTEST.slice(index + offset + last + 3)
        .map((fourth): CastleRoleId[] => [first, second, third, fourth])
        .filter((roles) => compatibleBalancedCastleRoles(roles))
    )
  )
)

export function dealBalancedCastleRoles(
  random: () => number,
  guestIds: readonly string[],
  betrayers: readonly string[],
  player: { guestId: string; roleId?: CastleRoleId }
): CastleRoleCard[] {
  const availableLineups = balancedLineups.filter((roles) =>
    compatibleBalancedCastleRoles(roles, player.roleId)
  )
  const roles = seededPick(random, availableLineups)
  const available = guestIds.filter((id) => id !== player.guestId)
  return roles.map((roleId) => {
    const faction = CASTLE_ROLE_CATALOG[roleId].faction
    const eligible = available.filter((id) => betrayers.includes(id) === (faction === 'betrayer'))
    const guestId = roleId === player.roleId ? player.guestId : seededPick(random, eligible)
    const index = available.indexOf(guestId)
    if (index >= 0) available.splice(index, 1)
    return { roleId, guestId, status: 'ready', balanced: true }
  })
}

export function castleRoleFor(run: Run, actorId: string | null): CastleRoleCard | undefined {
  return run.private.castleRoles?.find(({ guestId }) => guestId === actorId)
}

export function publicLoyalReturn(run: Run, guestId: string) {
  for (const { used } of run.private.castleRoles ?? []) {
    if (used?.roleId === 'medium' && used.publicLoyal && used.targetId === guestId) return used
  }
}

export function isConcealedSecretBetrayer(run: Run, actorId: string): boolean {
  return (
    castleRoleFor(run, actorId)?.roleId === 'secret-betrayer' &&
    run.private.hiddenBetrayerIds?.includes(actorId) === true
  )
}

export function mayorUsesRemaining(card: CastleRoleCard): number {
  // Older saves recorded the only available Mayor use in `used`.
  return MAYOR_MAX_USES - (card.mayorUses ?? (card.used?.roleId === 'mayor' ? 1 : 0))
}

export function influenceUsesRemaining(card: CastleRoleCard): number {
  return (
    INFLUENCE_ROLE_MAX_USES - (card.influenceUses ?? (card.used?.roleId === card.roleId ? 1 : 0))
  )
}

function hasRoleUseAvailable(card: CastleRoleCard, day: number): boolean {
  if (card.status === 'retired' || card.used?.day === day) return false
  if (card.roleId === 'mayor') return day <= MAYOR_LAST_DAY && mayorUsesRemaining(card) > 0
  if (card.roleId === 'alpha-betrayer' || card.roleId === 'politician')
    return influenceUsesRemaining(card) > 0
  if (card.roleId === 'columbus' && card.balanced) return columbusReadingsFor(card).length < 2
  return (
    card.status === 'ready' ||
    card.roleId === 'doctor' ||
    card.roleId === 'extrasense' ||
    card.roleId === 'diva' ||
    card.roleId === 'fatigued'
  )
}

export function activeDoctorWard(run: Run, targetId: string) {
  return run.private.castleRoles?.some(
    ({ used }) =>
      (used?.roleId === 'doctor' || (used?.roleId === 'dark-angel' && used.ward)) &&
      used.day === run.day &&
      used.targetId === targetId
  )
}

export function eligibleCastleRole(run: Run, actorId: string, roleId: CastleRoleId): boolean {
  const card = castleRoleFor(run, actorId)
  return (
    run.options.castleRoles === true &&
    card?.roleId === roleId &&
    hasRoleUseAvailable(card, run.day) &&
    run.private.betrayers.includes(actorId) ===
      (CASTLE_ROLE_CATALOG[roleId].faction === 'betrayer') &&
    run.seats.some(({ id, exit }) => id === actorId && !exit) &&
    run.phase !== 'final-challenge' &&
    run.phase !== 'final-banishment' &&
    run.phase !== 'end-vote' &&
    run.phase !== 'settled' &&
    run.seats.filter(({ exit }) => !exit).length >=
      (lateEffects.has(roleId) ? FINALE_CAST_SIZE + 1 : ROLE_IMPACT_MIN_CAST)
  )
}

export function doctorSelfWardUsed(card: CastleRoleCard): boolean {
  return Boolean(
    card.selfWardUsed || (card.used?.roleId === 'doctor' && card.used.targetId === card.guestId)
  )
}

export function replaceCastleRole(run: Run, card: CastleRoleCard): Run {
  return {
    ...run,
    private: {
      ...run.private,
      castleRoles: run.private.castleRoles?.map((current) =>
        current.guestId === card.guestId ? card : current
      ),
    },
  }
}

export function recordCastleRoleUse(run: Run, card: CastleRoleCard, used: CastleRoleUse): Run {
  const influence = used.roleId === 'alpha-betrayer' || used.roleId === 'politician'
  return replaceCastleRole(run, {
    ...card,
    status: 'used',
    used,
    ...(used.roleId === 'politician' && { previousUse: card.used }),
    ...(influence && { influenceUses: INFLUENCE_ROLE_MAX_USES - influenceUsesRemaining(card) + 1 }),
  })
}

/** The spell cancels the table, so neither the human nor an AI spends an unused ballot power. */
export function refundCanceledTablePowers(run: Run): Run {
  let next = run
  for (const card of run.private.castleRoles ?? []) {
    if (card.used?.day !== run.day || (card.roleId !== 'mayor' && card.roleId !== 'politician'))
      continue
    const remaining =
      card.roleId === 'mayor'
        ? MAYOR_MAX_USES - mayorUsesRemaining(card) - 1
        : INFLUENCE_ROLE_MAX_USES - influenceUsesRemaining(card) - 1
    // Older saves lack the earlier-use receipt; preserve a usable record on the preceding day.
    const prior =
      remaining > 0
        ? (card.previousUse ?? { ...card.used, day: Math.max(1, run.day - 1) })
        : undefined
    next = replaceCastleRole(next, {
      ...card,
      used: prior,
      status: prior ? 'used' : 'ready',
      previousUse: undefined,
      ...(card.roleId === 'mayor'
        ? { mayorUses: remaining || undefined }
        : { influenceUses: remaining || undefined }),
    })
  }
  return next
}

export function doctorWardAllowed(run: Run, card: CastleRoleCard, targetId: string): boolean {
  if (targetId === card.guestId && doctorSelfWardUsed(card)) return false
  return (
    run.ruleset !== 'balanced-v2' ||
    card.used?.roleId !== 'doctor' ||
    card.used.day !== run.day - 1 ||
    card.used.targetId !== targetId
  )
}

export function introvertDay(run: Run, id: string): boolean {
  return run.day % 2 === 0 && eligibleCastleRole(run, id, 'introvert')
}

export function retireCastleRole(run: Run, actorId: string): Run {
  const card = castleRoleFor(run, actorId)
  if (!card || card.status === 'retired' || CASTLE_ROLE_CATALOG[card.roleId].faction !== 'loyal') {
    return run
  }
  return replaceCastleRole(run, { ...card, status: 'retired' })
}

export function turnCursedGuest(run: Run, actorId: string): Run {
  const card = castleRoleFor(run, actorId)
  if (
    run.phase !== 'night-resolved' ||
    run.private.pendingNight?.castleEffect?.kind !== 'cursed' ||
    run.private.pendingNight.targetId !== actorId ||
    card?.roleId !== 'cursed' ||
    !eligibleCastleRole(run, actorId, 'cursed')
  )
    return run
  return replaceCastleRole(
    { ...run, private: { ...run.private, betrayers: [...run.private.betrayers, actorId] } },
    { ...card, status: 'retired', used: { roleId: 'cursed', day: run.day } }
  )
}

function canChooseCastleRole(run: Run, card: CastleRoleCard): boolean {
  if (card.passedDay === run.day || !eligibleCastleRole(run, card.guestId, card.roleId)) {
    return false
  }
  if (card.roleId === 'mayor') {
    return (
      run.phase === 'round-table' &&
      !run.tableCount &&
      !run.runoffIds &&
      (run.tableRound ?? 1) === 1
    )
  }
  return (
    (card.roleId === 'extrasense' ||
      card.roleId === 'doctor' ||
      (card.roleId === 'dark-angel' && run.ruleset === 'balanced-v2') ||
      card.roleId === 'good-witch' ||
      card.roleId === 'illusionist' ||
      card.roleId === 'columbus') &&
    run.phase === 'night' &&
    (card.roleId === 'illusionist' || !run.private.conclaveVote) &&
    !run.private.humanRecruitmentOffered &&
    !run.private.recruitment?.pending
  )
}

export function spendCastleRole(run: Run, actorId: string, choice: CastleRoleChoice): Run {
  const card = castleRoleFor(run, actorId)
  if (!card || card.roleId !== choice.roleId || !canChooseCastleRole(run, card)) return run

  const { day } = run
  let used: CastleRoleUse
  if ('targetId' in choice) {
    const { roleId, targetId } = choice
    if (!run.seats.some(({ id, exit }) => id === targetId && !exit)) return run
    if (roleId === 'extrasense' && actorId === targetId) return run
    if (roleId === 'doctor' && !doctorWardAllowed(run, card, targetId)) return run
    const targetCard = castleRoleFor(run, targetId)
    used =
      roleId === 'doctor'
        ? { roleId, day, targetId }
        : roleId === 'dark-angel'
          ? { roleId, day, targetId, ward: true }
          : {
              roleId,
              day,
              targetId,
              hasRole: Boolean(targetCard && targetCard.status !== 'retired'),
              ...(run.ruleset === 'balanced-v2' && {
                recentActivity: Boolean(targetCard?.used && targetCard.used.day >= day - 1),
              }),
            }
  } else if ('guestIds' in choice && choice.roleId === 'columbus') {
    const { guestIds } = choice
    const size = columbusGroupSize(run)
    if (
      guestIds.length !== size ||
      new Set(guestIds).size !== size ||
      guestIds.some(
        (id) => id === actorId || !run.seats.some((seat) => seat.id === id && !seat.exit)
      )
    )
      return run
    used = {
      roleId: choice.roleId,
      day,
      guestIds: [...guestIds],
      hasBetrayer: guestIds.some((id) => run.private.betrayers.includes(id)),
    }
  } else if ('guestIds' in choice && choice.roleId === 'illusionist') {
    if (
      choice.guestIds.length !== ILLUSIONIST_GROUP_SIZE ||
      new Set(choice.guestIds).size !== ILLUSIONIST_GROUP_SIZE ||
      choice.guestIds.some((id) => !run.seats.some((seat) => seat.id === id && !seat.exit))
    )
      return run
    used = { roleId: 'illusionist', day, guestIds: [...choice.guestIds] }
  } else used = { roleId: choice.roleId, day }

  const spent = replaceCastleRole(
    { ...run, revision: run.revision + 1 },
    {
      ...card,
      status: 'used',
      used,
      ...(used.roleId === 'extrasense'
        ? { extrasenseReadings: [used, ...extrasenseReadingsFor(card)] }
        : {}),
      ...(used.roleId === 'columbus' && card.balanced
        ? { columbusReadings: [used, ...columbusReadingsFor(card)] }
        : {}),
      ...(used.roleId === 'mayor'
        ? { mayorUses: MAYOR_MAX_USES - mayorUsesRemaining(card) + 1, previousUse: card.used }
        : {}),
      ...(used.roleId === 'doctor' && (used.targetId === actorId || doctorSelfWardUsed(card))
        ? { selfWardUsed: true }
        : {}),
    }
  )
  if (used.roleId === 'extrasense')
    return fulfillRoleStrategy(spent, actorId, {
      kind: 'extrasense-check',
      targetId: used.targetId,
    })
  if (used.roleId === 'doctor')
    return fulfillRoleStrategy(spent, actorId, { kind: 'doctor-ward', targetId: used.targetId })
  return spent
}

export function passCastleRole(run: Run, actorId: string): Run {
  const card = castleRoleFor(run, actorId)
  if (!card || !canChooseCastleRole(run, card)) return run
  return replaceCastleRole({ ...run, revision: run.revision + 1 }, { ...card, passedDay: run.day })
}
