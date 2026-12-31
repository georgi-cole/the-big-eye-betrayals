import {
  CASTLE_ROLE_CATALOG,
  CHANGE_OF_HEART_CAST,
  dealBalancedCastleRoles,
  type CastleRoleId,
  type CastleRoleCard,
} from '../castleRoles'
import { mulberry32 } from '../../store/rng'
import { commandToken, type Run, type SocialEntry } from '../run'
import { recordSocialWallet } from '../socialResources'
import { revealCastleRole } from '../roleDisclosure'
import { roleStrategyRole, type RoleStrategyId } from '../roleStrategyRules'

const contact = 'mimi'

export const rolePlaytestSituations = {
  standard: { title: 'Standard setup', context: '' },
  pact: {
    title: 'Ally under pressure',
    context:
      'Mimi has a personal pact with Remy. Rae defended Remy at the table, and Quinn pushed a case against Remy.',
  },
  evidence: {
    title: 'Fresh evidence',
    context:
      'Rae brought an account about Dex to the table. The room is also weighing a separate case against Quinn.',
  },
  breach: {
    title: 'Broken promise',
    context: 'Mimi kept your vote agreement yesterday and saw you vote for someone else.',
  },
}

export type RolePlaytestSituation = keyof typeof rolePlaytestSituations

export function isRolePlaytestSituation(value: string | null): value is RolePlaytestSituation {
  return value !== null && Object.hasOwn(rolePlaytestSituations, value)
}

type PlaytestCase = {
  role: CastleRoleId
  panel: 'social' | 'inbox' | 'game'
  title: string
  action?: RoleStrategyId
  context?: string
  instructions?: string
}

function privateCase(
  role: CastleRoleId,
  title: string,
  context: string,
  instructions: string
): PlaytestCase {
  return { role, panel: 'game', title, context, instructions }
}

function roleCase(
  action: RoleStrategyId,
  title = 'Social cards',
  options?: { inbox?: boolean; context?: string }
): PlaytestCase {
  return {
    action,
    title,
    role: roleStrategyRole(action),
    panel: options?.inbox ? ('inbox' as const) : ('social' as const),
    context: options?.context,
  }
}

export const rolePlaytestCases = {
  'medium-record': roleCase('medium-consult', 'Round Table record', {
    context: 'Dex helped banish a Betrayer. Dex and Remy are both eligible to return.',
  }),
  'medium-ally': roleCase('medium-consult', 'Personal alliance', {
    context: 'Mimi worked with Remy before the murder. Neither candidate has a proven case record.',
  }),
  'medium-wait': roleCase('medium-consult', 'No clear candidate', {
    context: 'Mimi has no strong bond with either candidate, and neither has a proven case record.',
  }),
  'medium-promise': roleCase('medium-promise', 'Pledge to Mimi', {
    context: 'Mimi is still in the castle. Your promise is conditional on what happens overnight.',
  }),
  'medium-inbox': roleCase('medium-consult', 'Inbox recommendation', {
    inbox: true,
    context: 'Mimi has seen what Dex did at the Round Table and has a suggestion for you.',
  }),
  'doctor-ward': roleCase('doctor-ward'),
  'doctor-inbox': roleCase('doctor-ward', 'Inbox request', {
    inbox: true,
    context: 'Mimi drew attention at the Round Table and has no shield.',
  }),
  'extrasense-check': roleCase('extrasense-check', 'Plan a check', {
    context:
      'You checked Dex last night. Try planning a new check or sharing the existing reading.',
  }),
  'mayor-ballot': roleCase('mayor-ballot'),
  'will-reveal': roleCase('will-reveal'),
  'alpha-nomination': roleCase('alpha-nomination', 'Conclave planning'),
  'bad-witch-delay': roleCase('bad-witch-delay', 'Conclave planning'),
  'good-witch-protect': roleCase('good-witch-protect'),
  'good-witch-inbox': roleCase('good-witch-protect', 'Inbox request', {
    inbox: true,
    context: 'Mimi drew attention at the Round Table and has no shield.',
  }),
  'illusionist-redirect': roleCase('illusionist-redirect'),
  'illusionist-inbox': roleCase('illusionist-redirect', 'Inbox request', {
    inbox: true,
    context: 'Mimi drew attention at the Round Table and has no shield.',
  }),
  'kamikaze-pick': roleCase('kamikaze-pick'),
  'columbus-survey': roleCase('columbus-survey', 'Plan the survey'),
  'columbus-share': roleCase('columbus-share', 'Share a finished result', {
    context: 'The survey is complete. Try sharing its result in Social.',
  }),
  'introvert-arrange': roleCase('introvert-arrange', 'Arrange a check-in'),
  'introvert-inbox': roleCase('introvert-arrange', 'Next day in Inbox', {
    inbox: true,
    context: 'Social is closed today. Mimi agreed to contact you through the Inbox.',
  }),
  'fatigued-trial': roleCase('fatigued-trial'),
  'politician-direct': roleCase('politician-direct'),
  'dark-angel-ward': roleCase('dark-angel-ward'),
  'secret-betrayer': privateCase(
    'secret-betrayer',
    'Sealed shortlist',
    'You receive a shortlist from the Conclave. The other Betrayers are still unknown to you.',
    'Choose a name on the sealed shortlist and confirm your choice.'
  ),
  cursed: privateCase(
    'cursed',
    'Dawn after the attack',
    'The Betrayers targeted you during the night. Your curse is about to take effect.',
    'Advance to dawn to see the change in allegiance.'
  ),
  diva: privateCase(
    'diva',
    'Private truth',
    'Remy has a shield. Dex voted for Mimi at the last Round Table.',
    'Choose Remy or Dex, then confirm. Their answer goes to you alone.'
  ),
  'change-of-heart': privateCase(
    'change-of-heart',
    'Stay or turn',
    'Thirteen or fewer guests remain. The castle has given you a private choice.',
    'Choose whether to stay Loyal or join the Betrayers.'
  ),
}

export type RolePlaytestCase = keyof typeof rolePlaytestCases
export const rolePlaytestIds = Object.keys(rolePlaytestCases) as RolePlaytestCase[]

export function isRolePlaytestCase(value: string | null): value is RolePlaytestCase {
  return value !== null && Object.hasOwn(rolePlaytestCases, value)
}

export function prepareRolePlaytest(
  base: Run,
  id: RolePlaytestCase,
  situation: RolePlaytestSituation = 'standard'
) {
  const { role, panel } = rolePlaytestCases[id]
  const day = id === 'introvert-inbox' ? 6 : 5
  const { humanId } = base
  const balanced = base.ruleset === 'balanced-v2'
  const betrayer = CASTLE_ROLE_CATALOG[role].faction === 'betrayer'
  const hasPublicCase = id === 'medium-record' || id === 'medium-inbox'
  const contactPact = {
    day: 2,
    actorId: humanId,
    recipientId: contact,
    kind: 'alliance',
    accepted: true,
  } as const
  const social: SocialEntry[] = [contactPact]
  if (situation === 'breach')
    social.push({
      day: day - 1,
      actorId: humanId,
      recipientId: contact,
      kind: 'vote-plan',
      suspectId: 'nico',
      accepted: true,
      pledgeResult: { actor: false, recipient: true },
    })
  if (situation === 'pact')
    social.push(
      { ...contactPact, actorId: contact, recipientId: 'remy' },
      {
        day: day - 1,
        actorId: 'rae',
        recipientId: 'remy',
        kind: 'table-pressure',
        tablePressure: 'defense',
      },
      {
        day: day - 1,
        actorId: 'quinn',
        recipientId: 'remy',
        kind: 'table-pressure',
        tablePressure: 'campaign',
      }
    )
  if (id === 'medium-ally') social.push({ ...contactPact, actorId: contact, recipientId: 'remy' })
  if (id === 'introvert-inbox')
    social.push({
      day: day - 1,
      actorId: humanId,
      recipientId: contact,
      kind: 'castle-role-strategy',
      roleStrategyId: 'introvert-arrange',
      roleStrategyReply: 'consider',
    })

  let card: CastleRoleCard = {
    guestId: humanId,
    roleId: role,
    status: 'ready',
    ...(balanced ? { balanced: true } : role === 'dark-angel' ? { boundBetrayerId: 'jax' } : {}),
  }
  if (id === 'extrasense-check') {
    const reading = { roleId: 'extrasense', day: day - 1, targetId: 'dex', hasRole: false } as const
    card = { ...card, status: 'used', used: reading, extrasenseReadings: [reading] }
  }
  if (id === 'columbus-share')
    card = {
      ...card,
      status: 'used',
      used: {
        roleId: 'columbus',
        day: day - 1,
        guestIds: balanced ? ['mimi', 'jax', 'remy'] : ['mimi', 'jax', 'remy', 'dex', 'sol'],
        hasBetrayer: true,
      },
    }

  const betrayers = balanced
    ? betrayer
      ? [humanId, contact, 'jax']
      : ['ash', 'jax', 'rae']
    : betrayer
      ? [humanId, contact, 'ash', 'jax']
      : ['ash', 'jax', 'rae', 'quinn']
  const cards = balanced
    ? dealBalancedCastleRoles(
        mulberry32(base.publicSeed),
        base.seats.map(({ id }) => id),
        betrayers,
        { guestId: humanId, roleId: role }
      ).map((dealt) => (dealt.guestId === humanId ? card : dealt))
    : [card]
  const secret = cards.find(({ roleId }) => roleId === 'secret-betrayer')
  const run: Run = {
    ...base,
    day,
    phase:
      role === 'secret-betrayer'
        ? 'night'
        : role === 'cursed'
          ? 'night-resolved'
          : role === 'change-of-heart'
            ? 'dawn'
            : role === 'diva'
              ? 'shield-deals'
              : panel === 'inbox'
                ? 'after-immunity'
                : 'social',
    dayFlow: { day, castleDay: true },
    options: { ...base.options, castleRoles: true, realityMode: 'tv' },
    seats: base.seats.map((seat, index) => {
      if (role === 'change-of-heart' && index >= CHANGE_OF_HEART_CAST)
        return { ...seat, exit: { cause: 'banished', day: day - 1 } }
      if (seat.id === 'nico') return { ...seat, exit: { cause: 'banished', day: day - 1 } }
      if (seat.id === 'ash' && hasPublicCase)
        return { ...seat, exit: { cause: 'banished', day: 2, revealedRole: 'betrayer' } }
      if (role === 'medium' && (seat.id === 'dex' || seat.id === 'remy'))
        return { ...seat, exit: { cause: 'night', day: seat.id === 'dex' ? 4 : 3 } }
      return seat
    }),
    private: {
      ...base.private,
      betrayers,
      castleRoles: cards,
      humanConclaveGuestIds: betrayer
        ? balanced
          ? [humanId, contact, 'jax']
          : [contact, 'ash', 'jax']
        : undefined,
      nightShieldIds: role === 'diva' ? ['remy'] : [],
      hiddenBetrayerIds: secret ? [secret.guestId] : undefined,
      pendingNight:
        role === 'cursed'
          ? { targetId: humanId, blocked: true, castleEffect: { kind: 'cursed' } }
          : undefined,
    },
    lastTable: {
      banishedId: 'nico',
      blind: false,
      tally: { nico: 8, [contact]: 4, ...(situation === 'evidence' && { quinn: 3, dex: 2 }) },
      tiedByDraw: false,
      revealedBallots: role === 'diva' ? [{ voterId: 'dex', targetId: contact }] : undefined,
      campaigns: [
        { speakerId: contact, targetId: 'nico', tone: 'careful', basis: 'record' },
        ...(situation === 'pact'
          ? [{ speakerId: 'remy', targetId: 'quinn', tone: 'forceful', basis: 'record' } as const]
          : []),
      ],
      witnesses: situation === 'evidence' ? [{ speakerId: 'rae', targetId: 'dex' }] : undefined,
    },
    caseReviews: hasPublicCase
      ? [{ day: 2, speakerId: 'dex', targetId: 'ash', result: 'caught' }]
      : undefined,
    social,
  }
  run.socialWallets = recordSocialWallet(run, humanId, { energy: 15, influence: 100, info: 200 })
  const setup = { panel: panel === 'game' ? undefined : panel, guestId: contact }
  if (betrayer || panel === 'game') return { run, setup }
  if (id === 'introvert-inbox') {
    const yesterday: Run = { ...run, day: day - 1, phase: 'social' }
    const disclosed = revealCastleRole(yesterday, commandToken(yesterday), contact, true)
    return { run: { ...run, social: disclosed.social }, setup }
  }
  return { run: revealCastleRole(run, commandToken(run), contact, true), setup }
}
