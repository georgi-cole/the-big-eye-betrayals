import { describe, expect, it } from 'vitest'
import { getIncomingInteractions } from '../incoming'
import { applyRoleCoordinationMove, roleFollowUpFor } from '../roleCoordination'
import { castleRoleFor, CASTLE_ROLE_PLAYTEST, compatibleBalancedCastleRoles } from '../castleRoles'
import { dayCastleRole, resolveDayCastleRole } from '../castleRoleEvents'
import { getConclaveView, revealDawn } from '../night'
import { challengeGame } from '../challengeRotation'
import { commandToken } from '../run'
import { mulberry32 } from '../../store/rng'
import {
  createRowStream,
  rollMysteryEffect,
} from '../../minigames/crystalPathShattered/shatteredLogic'
import {
  settleHandoffs,
  spinAbyss,
  startAbyss,
} from '../../minigames/socialChallenges/abyss/abyssRules'
import { abyssPlaytestSeed, infinityShieldPlaytest, prepareSeasonFix } from './fixRetestScenarios'
import { retestRun } from './retestScenarios'
import { ROLE_STRATEGY_IDS } from '../roleStrategyRules'
import { prepareRolePlaytest, rolePlaytestCases, rolePlaytestIds } from './rolePlaytestScenarios'

describe('targeted fix previews', () => {
  const run = retestRun('darkness', 'fixture')

  it('prepares the private Extrasense and Doctor interactions', () => {
    const extrasense = roleFollowUpFor(prepareSeasonFix(run, 'extrasense-intel'), 'mimi', true)
    expect(extrasense?.readings).toEqual([
      { day: 3, roleId: 'extrasense', targetId: 'dex', hasRole: false },
      { day: 2, roleId: 'extrasense', targetId: 'dex', hasRole: true },
    ])
    const doctor = roleFollowUpFor(prepareSeasonFix(run, 'doctor-claim'), 'sol', true)
    expect(doctor?.wardTargets.map(({ id }) => id)).toEqual(
      expect.arrayContaining([run.humanId, 'dex'])
    )
  })

  it('opens Medium planning with a murdered candidate and records a conditional promise', () => {
    const medium = prepareSeasonFix(run, 'medium-strategy')
    const followUps = roleFollowUpFor(medium, 'mimi', true)
    expect(followUps?.strategies[0]?.targetIds).toBeUndefined()
    expect(followUps?.strategies).toEqual([
      expect.objectContaining({ id: 'medium-consult' }),
      expect.objectContaining({ id: 'medium-promise', promise: true }),
    ])
    const pledged = applyRoleCoordinationMove(
      medium,
      commandToken(medium),
      'mimi',
      { kind: 'role-strategy', id: 'medium-promise' },
      true
    )
    expect(pledged.social.at(-1)).toMatchObject({
      kind: 'castle-role-strategy',
      roleStrategyId: 'medium-promise',
      roleStrategyReply: 'promise',
      suspectId: 'mimi',
    })
    expect(pledged.private.castleRoles).toEqual(medium.private.castleRoles)
  })

  it('opens every role strategy as a playable Social card or Inbox request', () => {
    const actionIds = rolePlaytestIds.filter((id) => rolePlaytestCases[id].action !== undefined)
    expect(new Set(actionIds.map((id) => rolePlaytestCases[id].action))).toEqual(
      new Set(ROLE_STRATEGY_IDS)
    )
    for (const id of actionIds) {
      const { action } = rolePlaytestCases[id]
      const { run: preview, setup } = prepareRolePlaytest(run, id)
      if (setup.panel === 'inbox') {
        expect(getIncomingInteractions(preview), id).toContainEqual(
          expect.objectContaining({
            kind: 'castle-role-request',
            roleRequest: expect.objectContaining({ id: action }),
          })
        )
      } else {
        expect(roleFollowUpFor(preview, setup.guestId, true)?.strategies, id).toContainEqual(
          expect.objectContaining({ id: action })
        )
      }
    }
  })

  it('previews every role with its balanced lineup in current-rules QA', () => {
    for (const id of rolePlaytestIds) {
      const role = rolePlaytestCases[id].role
      const { run: preview } = prepareRolePlaytest({ ...run, ruleset: 'balanced-v2' }, id)
      expect(preview.private.betrayers).toHaveLength(3)
      expect(castleRoleFor(preview, preview.humanId)).toMatchObject({
        roleId: role,
        balanced: true,
      })
      expect(
        compatibleBalancedCastleRoles(
          preview.private.castleRoles?.map(({ roleId }) => roleId) ?? [],
          role
        )
      ).toBe(true)
    }
  })

  it('covers every Castle Role and opens private powers through their game commands', () => {
    expect(new Set(rolePlaytestIds.map((id) => rolePlaytestCases[id].role))).toEqual(
      new Set(CASTLE_ROLE_PLAYTEST)
    )

    const secret = prepareRolePlaytest(run, 'secret-betrayer').run
    const shortlist = getConclaveView(secret, secret.humanId)
    expect(shortlist?.sealed).toBe(true)
    expect(shortlist?.targetIds.length).toBeGreaterThan(0)

    const cursed = prepareRolePlaytest(run, 'cursed').run
    const dawn = revealDawn(cursed, commandToken(cursed))
    expect(dawn.phase).toBe('dawn')
    expect(dawn.private.betrayers).toContain(cursed.humanId)

    const diva = prepareRolePlaytest(run, 'diva').run
    expect(dayCastleRole(diva, diva.humanId)?.targets).toContain('remy')
    const answer = resolveDayCastleRole(diva, commandToken(diva), 'diva', 'remy')
    expect(castleRoleFor(answer, diva.humanId)?.used).toMatchObject({
      roleId: 'diva',
      fact: 'shield',
      targetId: 'remy',
    })

    const change = prepareRolePlaytest(run, 'change-of-heart').run
    expect(dayCastleRole(change, change.humanId)?.roleId).toBe('change-of-heart')
    const turned = resolveDayCastleRole(change, commandToken(change), 'change-of-heart')
    expect(turned.private.betrayers).toContain(change.humanId)
  })

  it('prepares an Illusionist request from the exposed ally', () => {
    const requests = getIncomingInteractions(prepareSeasonFix(run, 'illusionist-inbox'))
    expect(requests).toContainEqual(
      expect.objectContaining({
        kind: 'castle-role-request',
        speaker: expect.objectContaining({ id: 'mimi' }),
        roleRequest: expect.objectContaining({ id: 'illusionist-redirect' }),
      })
    )
  })

  it('opens the actual Day 1 challenge', () => {
    const dayOne = prepareSeasonFix(run, 'day-one-challenge')
    expect(dayOne.day).toBe(1)
    expect(challengeGame(dayOne)?.key).toBe('majorityRules')
    const dayFour = prepareSeasonFix(run, 'day-four-wall')
    expect(dayFour.day).toBe(4)
    expect(challengeGame(dayFour, 'holdWall')?.key).toBe('holdWall')
  })

  it('opens the exact vote plan in the Inbox', () => {
    const offers = getIncomingInteractions(prepareSeasonFix(run, 'inbox-counter'))
    expect(offers).toEqual([
      expect.objectContaining({
        kind: 'vote-plan',
        speaker: expect.objectContaining({ id: 'quinn' }),
        target: expect.objectContaining({ id: 'dex' }),
      }),
    ])
  })

  it('always prepares a human Abyss playoff after the first handoff', () => {
    const ids = run.seats.slice(0, 16).map(({ id }) => id)
    const seed = abyssPlaytestSeed(ids)
    const handoff = spinAbyss(startAbyss(ids, seed, ids[0]))
    expect(handoff.phase).toBe('handoff')
    expect(settleHandoffs(handoff, () => 0, ids[1]).playoff).toContain(ids[0])
  })

  it('shows a real safe route to the first Infinity tile, with a shield payout', () => {
    const { seed, steps } = infinityShieldPlaytest()
    const rows = createRowStream(mulberry32(seed)).take(8)
    expect(rows.findIndex(({ hasMystery }) => hasMystery)).toBe(steps.length)
    expect(rows.slice(0, steps.length).map(({ safeSide }) => safeSide)).toEqual(steps)
    expect(rollMysteryEffect(mulberry32(seed ^ 0x9e3779b9))).toBe('shield_5s')
  })
})
