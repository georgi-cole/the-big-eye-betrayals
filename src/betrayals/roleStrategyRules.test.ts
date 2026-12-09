import { describe, expect, it } from 'vitest'
import { CASTLE_ROLE_CATALOG, type CastleRoleId } from './castleRoles.ts'
import { applyRoleCoordinationMove } from './roleCoordination.ts'
import { roleStrategyIdeas, roleStrategyRequest } from './roleStrategyRules.ts'
import { commandToken, startRun, type Run, type SocialEntry } from './run.ts'

const human = { id: 'human', name: 'Player' }
const allyId = 'guest-4'
const deadId = 'guest-5'
const guests = Array.from({ length: 24 }, (_, index) => ({
  id: 'guest-' + index,
  name: 'Guest ' + index,
}))

function scene(role: CastleRoleId, phase: Run['phase'] = 'social'): Run {
  const run = startRun(
    human,
    guests,
    { realityMode: 'off', castleRoles: true },
    { id: 'role-strategy-test', publicSeed: 45, roleSeed: 52 }
  )
  const isBetrayer = CASTLE_ROLE_CATALOG[role].faction === 'betrayer'
  const personal: Pick<SocialEntry, 'day' | 'actorId' | 'recipientId'> = {
    day: 3,
    actorId: human.id,
    recipientId: allyId,
  }
  return {
    ...run,
    phase,
    day: 5,
    social: [
      { ...personal, kind: 'alliance', accepted: true },
      ...(!isBetrayer
        ? [{ ...personal, kind: 'reveal-castle-role' as const, disclosedRole: role }]
        : []),
    ],
    lastTable: {
      banishedId: 'guest-6',
      blind: false,
      tally: {},
      tiedByDraw: false,
      campaigns: [{ speakerId: allyId, targetId: 'guest-2', basis: 'record', tone: 'careful' }],
    },
    private: {
      ...run.private,
      betrayers: isBetrayer ? [human.id, allyId, 'guest-1'] : ['guest-0', 'guest-1', 'guest-3'],
      nightShieldIds: [],
      humanConclaveGuestIds: isBetrayer ? [allyId] : undefined,
      castleRoles: [{ guestId: human.id, roleId: role, status: 'ready' }],
    },
  }
}

describe('Castle Role strategy', () => {
  it('lets an exposed and personally informed ally ask the Illusionist for a redirect', () => {
    const run = scene('illusionist', 'shield-deals')
    expect(roleStrategyRequest(run, allyId)).toMatchObject({
      id: 'illusionist-redirect',
      promise: true,
      suggestedId: allyId,
    })
    expect(roleStrategyIdeas(run, allyId)[0]).toMatchObject({ id: 'illusionist-redirect' })
    expect(roleStrategyIdeas(run, allyId)[0]?.targetIds).toBeUndefined()
    expect(roleStrategyIdeas(run, allyId)[0]?.promise).toBeUndefined()
    expect(
      roleStrategyRequest({ ...run, private: { ...run.private, nightShieldIds: [allyId] } }, allyId)
    ).toBeUndefined()
    expect(roleStrategyRequest({ ...run, immunityId: allyId }, allyId)).toBeUndefined()
    expect(roleStrategyRequest({ ...run, lastTable: undefined }, allyId)).toBeUndefined()
    const table = { ...run.lastTable!, campaigns: [], tally: { [allyId]: 5 } }
    expect(
      roleStrategyRequest({ ...run, lastTable: { ...table, blind: true } }, allyId)
    ).toBeUndefined()
    expect(roleStrategyRequest({ ...run, lastTable: table }, allyId)).toBeDefined()
    expect(roleStrategyRequest({ ...run, social: [run.social[1]] }, allyId)).toBeUndefined()

    const rumor: SocialEntry = {
      ...run.social[1],
      kind: 'castle-role-rumor',
      suspectId: human.id,
      actorId: 'guest-1',
    }
    const rumoredRun = { ...run, social: [run.social[0], rumor] }
    expect(roleStrategyIdeas(rumoredRun, allyId)).toEqual([])
    expect(roleStrategyRequest(rumoredRun, allyId)).toBeUndefined()
  })

  it('separates the Medium’s existing dead targets from a promise to a living ally', () => {
    const run = scene('medium', 'dawn')
    run.seats = run.seats.map((seat) => {
      if (seat.id === deadId) return { ...seat, exit: { cause: 'night', day: 4 } }
      if (seat.id === 'guest-6') return { ...seat, exit: { cause: 'banished', day: 3 } }
      if (seat.id === 'guest-7') return { ...seat, exit: { cause: 'night', day: 5 } }
      return seat
    })
    const ideas = roleStrategyIdeas(run, allyId)
    expect(ideas[0]?.targetIds).toBeUndefined()
    expect(ideas[0]?.suggestedId).toBeUndefined()
    expect(ideas).toMatchObject([
      { id: 'medium-consult' },
      { id: 'medium-promise', promise: true, suggestedId: allyId },
    ])
    expect(roleStrategyRequest(run, allyId)).toMatchObject({
      id: 'medium-consult',
      promise: true,
      suggestedId: deadId,
    })
    const spent: Run = {
      ...run,
      private: {
        ...run.private,
        castleRoles: [
          {
            guestId: human.id,
            roleId: 'medium',
            status: 'used',
            used: { roleId: 'medium', day: 5, targetId: deadId },
          },
        ],
      },
    }
    expect(roleStrategyIdeas(spent, allyId)).toEqual([])
    expect(roleStrategyRequest(spent, allyId)).toBeUndefined()
  })

  it('lets the contact choose on public evidence, an alliance, or the absence of a good case', () => {
    const run = scene('medium')
    const second = 'guest-6'
    const caseId = 'guest-2'
    run.seats = run.seats.map((seat) => {
      if (seat.id === caseId)
        return { ...seat, exit: { cause: 'banished', day: 2, revealedRole: 'betrayer' } }
      if ([deadId, second].includes(seat.id)) return { ...seat, exit: { cause: 'night', day: 4 } }
      return seat
    })
    const move = { kind: 'role-strategy', id: 'medium-consult' } as const
    const consult = (state: Run) =>
      applyRoleCoordinationMove(state, commandToken(state), allyId, move, true)

    const view = consult({
      ...run,
      caseReviews: [{ day: 2, speakerId: deadId, targetId: caseId, result: 'caught' }],
    })
    expect(view.social.at(-1)).toMatchObject({
      kind: 'castle-role-strategy',
      suspectId: deadId,
      roleStrategyReply: 'consider',
      roleStrategyReturnReason: { kind: 'record', caseId },
    })
    expect(view.seats).toEqual(run.seats)
    expect(view.private).toEqual(run.private)
    expect(consult(view)).toBe(view)
    expect(
      applyRoleCoordinationMove(run, commandToken(run), allyId, { ...move, targetId: second }, true)
    ).toBe(run)

    const allied: SocialEntry = {
      kind: 'alliance',
      accepted: true,
      day: 2,
      actorId: allyId,
      recipientId: second,
    }
    expect(consult({ ...run, social: [...run.social, allied] }).social.at(-1)).toMatchObject({
      suspectId: second,
      roleStrategyReturnReason: { kind: 'ally' },
    })
    expect(
      consult({ ...run, social: [...run.social, { ...allied, actorId: 'guest-8' }] }).social.at(-1)
    ).toMatchObject({ roleStrategyReturnReason: { kind: 'wait' } })
    expect(roleStrategyRequest(run, allyId)).toBeUndefined()
  })

  it('only shares the aggregate Columbus result from the actual completed survey', () => {
    const run = scene('columbus')
    const privateGroup = guests.slice(10, 15).map(({ id }) => id)
    run.private.castleRoles = [
      {
        guestId: human.id,
        roleId: 'columbus',
        status: 'used',
        used: { roleId: 'columbus', day: 3, guestIds: privateGroup, hasBetrayer: false },
      },
    ]
    const ideas = roleStrategyIdeas(run, allyId)
    expect(ideas).toMatchObject([{ id: 'columbus-share', surveyBetrayer: false }])
    expect(ideas[0]?.targetIds).toBeUndefined()
    expect(ideas[0]?.suggestedId).toBeUndefined()
    expect(roleStrategyIdeas(run, 'guest-1')).toEqual([])
  })

  it('gives an Introvert the arranged contact’s check-in on the next closed Social day', () => {
    const run = scene('introvert')
    expect(roleStrategyIdeas(run, allyId)).toMatchObject([{ id: 'introvert-arrange' }])
    const closed: Run = { ...run, day: 6, phase: 'dawn' }
    expect(roleStrategyIdeas(closed, allyId)).toEqual([])
    expect(roleStrategyRequest(closed, allyId)).toBeUndefined()
    closed.social = [
      ...closed.social,
      {
        day: 5,
        kind: 'castle-role-strategy',
        actorId: human.id,
        recipientId: allyId,
        roleStrategyId: 'introvert-arrange',
        roleStrategyReply: 'consider',
      },
      {
        day: 5,
        kind: 'share-suspicion',
        actorId: allyId,
        recipientId: human.id,
        suspectId: 'guest-2',
      },
    ]
    expect(roleStrategyRequest(closed, allyId)).toMatchObject({
      id: 'introvert-arrange',
      priority: true,
      suggestedId: 'guest-2',
    })
    expect(roleStrategyRequest({ ...closed, day: 8 }, allyId)).toBeUndefined()
  })

  it('covers actionable powers while keeping sealed roles and secret teammates private', () => {
    const supported: Partial<Record<CastleRoleId, string>> = {
      doctor: 'doctor-ward',
      medium: 'medium-promise',
      extrasense: 'extrasense-check',
      mayor: 'mayor-ballot',
      'last-will': 'will-reveal',
      'alpha-betrayer': 'alpha-nomination',
      'bad-witch': 'bad-witch-delay',
      'good-witch': 'good-witch-protect',
      illusionist: 'illusionist-redirect',
      kamikaze: 'kamikaze-pick',
      columbus: 'columbus-survey',
      introvert: 'introvert-arrange',
      fatigued: 'fatigued-trial',
      politician: 'politician-direct',
      'dark-angel': 'dark-angel-ward',
    }
    for (const role of Object.keys(CASTLE_ROLE_CATALOG) as CastleRoleId[]) {
      const expected = supported[role]
      expect(roleStrategyIdeas(scene(role), allyId).map(({ id }) => id)).toEqual(
        expected ? [expected] : []
      )
    }

    const alpha = scene('alpha-betrayer')
    expect(roleStrategyIdeas(alpha, 'guest-1')).toEqual([])
    const hidden = { ...alpha, private: { ...alpha.private, hiddenBetrayerIds: ['guest-1'] } }
    const [option] = roleStrategyIdeas(hidden, allyId)
    expect(option?.targetIds).toContain('guest-1')
    expect(option?.targetIds).not.toContain(allyId)
    expect(roleStrategyRequest(alpha, allyId)).toBeUndefined()
  })
})
