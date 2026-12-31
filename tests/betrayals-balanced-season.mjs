import assert from 'node:assert/strict'
import { test } from 'node:test'
import HOUSEGUESTS from '../src/data/houseguests.ts'
import { RESERVE_HOUSEGUESTS } from '../src/data/reserveHouseguests.ts'
import { mulberry32 } from '../src/store/rng.ts'
import {
  BALANCED_CASTLE_ROLE_COUNT,
  CASTLE_ROLE_PLAYTEST,
  castleRoleFor,
  columbusGroupSize,
  compatibleBalancedCastleRoles,
  ILLUSIONIST_GROUP_SIZE,
} from '../src/betrayals/castleRoles.ts'
import {
  BALANCED_MAX_BETRAYERS,
  BALANCED_START_BETRAYERS,
} from '../src/betrayals/conversionRules.ts'
import { advanceDayAftermath } from '../src/betrayals/dayAftermath.ts'
import {
  dayCastleRole,
  resolveDayCastleRole,
  resolveDeparturePower,
} from '../src/betrayals/castleRoleEvents.ts'
import { advanceDayBeat } from '../src/betrayals/daySocial.ts'
import { openDayFlow } from '../src/betrayals/dayFlow.ts'
import { challengeContestantIds, resolveChallenge } from '../src/betrayals/challenges.ts'
import {
  getConclaveView,
  nightCastleRoleFor,
  resolveConclave,
  resolveNightCastleRole,
  revealDawn,
} from '../src/betrayals/night.ts'
import { getIncomingInteractions, respondToIncomingInteraction } from '../src/betrayals/incoming.ts'
import { answerRecruitment, recruitmentFor } from '../src/betrayals/recruitment.ts'
import { acknowledgeRole, activeBetrayerIds, commandToken, startRun } from '../src/betrayals/run.ts'
import { fireRulesFor } from '../src/betrayals/fireRules.ts'
import { fireBallots, resolveEndVote } from '../src/betrayals/settlement.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import {
  advanceTableRound,
  buildTableBallots,
  mayorChoiceFor,
  recordTableSway,
  resolveMayorChoice,
  resolveTable,
  revealTable,
  tableDiscussionOpen,
  tableTargets,
} from '../src/betrayals/table.ts'

const pool = [...HOUSEGUESTS, ...RESERVE_HOUSEGUESTS].map(({ id, name }) => ({ id, name }))
const human = { id: 'human', name: 'Player' }
function begin(seed, role, enabled = true, ruleset = 'balanced-v2') {
  return openDayFlow(
    startRun(
      human,
      pool,
      { realityMode: 'tv', castleRoles: enabled },
      {
        id: 'balanced-' + seed,
        publicSeed: seed * 3031,
        roleSeed: seed * 4387,
        ...(role && { previewCastleRole: role }),
        ruleset,
      }
    )
  )
}
function advance(run, random) {
  const token = commandToken(run)
  const pick = (ids = []) => ids[Math.floor(random() * ids.length)]
  const incoming = getIncomingInteractions(run).find(
    ({ required, response }) => required && !response
  )
  if (incoming)
    return respondToIncomingInteraction(
      run,
      token,
      incoming.id,
      incoming.policy === 'acknowledgement-required' ? 'acknowledge' : 'decline'
    )
  if (run.private.departurePower)
    return resolveDeparturePower(
      run,
      token,
      pick(run.seats.filter(({ exit }) => !exit).map(({ id }) => id))
    )
  const dayPower = dayCastleRole(run, human.id)
  if (dayPower) return resolveDayCastleRole(run, token, dayPower.roleId, pick(dayPower.targets))
  switch (run.phase) {
    case 'role-reveal':
      return openDayFlow(acknowledgeRole(run, token))
    case 'dawn':
    case 'social':
      return advanceDayBeat(run)
    case 'immunity':
    case 'safety':
    case 'final-challenge':
      return resolveChallenge(
        run,
        token,
        challengeContestantIds(run).map((contestantId) => ({
          contestantId,
          score: random() * 100,
          potContribution: 0.5,
        }))
      )
    case 'after-immunity':
    case 'shield-deals':
    case 'cocktail':
      return advanceDayAftermath(run, token)
    case 'round-table':
    case 'final-banishment':
      if (run.tableCount) return advanceTableRound(run, token)
      if (tableDiscussionOpen(run)) return recordTableSway(run, token, null)
      if (mayorChoiceFor(run, human.id)) return resolveMayorChoice(run, token, true)
      return resolveTable(run, token, buildTableBallots(run, pick(tableTargets(run, human.id))))
    case 'table-reveal':
      return revealTable(run, token)
    case 'night': {
      const power = nightCastleRoleFor(run, human.id)
      if (power) {
        const choice =
          power.roleId === 'columbus'
            ? power.targetIds.slice(0, columbusGroupSize(run))
            : power.roleId === 'illusionist' && power.targetIds
              ? power.targetIds.slice(0, ILLUSIONIST_GROUP_SIZE)
              : power.targetIds
                ? pick(power.targetIds)
                : true
        return resolveNightCastleRole(run, token, choice)
      }
      const recruit = recruitmentFor(run, human.id)
      if (recruit?.kind === 'offer') return answerRecruitment(run, token, true)
      const targets =
        recruit?.kind === 'choose' ? recruit.targetIds : getConclaveView(run, human.id)?.targetIds
      const next = resolveConclave(run, token, pick(targets))
      if (next !== run) return next
      for (const id of getConclaveView(run, human.id)?.targetIds ?? []) {
        const retry = resolveConclave(run, token, id)
        if (retry !== run) return retry
      }
      return next
    }
    case 'night-resolved':
      return openDayFlow(revealDawn(run, token))
    case 'end-vote':
      return resolveEndVote(
        run,
        token,
        fireBallots(run, activeBetrayerIds(run).includes(human.id) ? 'end' : 'banish')
      )
    default:
      return run
  }
}
function roundTrip(run) {
  let saved
  const storage = { setItem: (_key, value) => (saved = value), getItem: () => saved }
  saveRun(storage, 'balanced', run)
  const restored = restoreRun(storage, 'balanced')
  assert.equal(
    restored.status,
    'ready',
    'restore Day ' + run.day + ' ' + run.phase + ' (' + run.id + ')'
  )
  assert.equal(restored.run.ruleset, run.ruleset)
  for (const field of ['fireRounds', 'finalBanishments', 'tableFirstBallots'])
    assert.deepEqual(restored.run[field], run[field], `restore ${field}`)
  assert.deepEqual(
    JSON.parse(JSON.stringify(restored.run.private.castleRoles ?? [])),
    JSON.parse(JSON.stringify(run.private.castleRoles ?? [])),
    'restore powers'
  )
  return restored.run
}
function complete(run, seed, restore = true) {
  const random = mulberry32(seed)
  for (let step = 0; step < 500 && !run.result; step++) {
    if (run.ruleset === 'balanced-v2') {
      assert.ok(
        run.private.betrayers.length <= BALANCED_MAX_BETRAYERS,
        'shared conversion cap exceeded'
      )
      if (run.phase === 'end-vote' && fireRulesFor(run) === 'standard')
        assert.ok(
          run.seats.filter(({ exit }) => !exit).length < 5,
          'first mixed finale vote must be blind'
        )
    }
    const next = advance(run, random)
    assert.notEqual(next, run, 'stalled ' + run.id + ' ' + run.day + ' ' + run.phase)
    run = restore ? roundTrip(next) : next
  }
  assert.equal(run.phase, 'settled', 'season must settle')
  assert.equal(run.seats.length, 25, 'roster stays unchanged')
  assert.ok(run.result)
  return run
}
test('balanced seasons retain 25 guests and deal four compatible powers across every preview role', () => {
  for (const role of CASTLE_ROLE_PLAYTEST) {
    for (let seed = 1; seed <= 12; seed++) {
      const run = begin(seed, role)
      assert.equal(run.seats.length, 25)
      assert.equal(run.private.betrayers.length, BALANCED_START_BETRAYERS)
      assert.equal(run.private.castleRoles.length, BALANCED_CASTLE_ROLE_COUNT)
      assert.equal(
        new Set(run.private.castleRoles.map(({ guestId }) => guestId)).size,
        BALANCED_CASTLE_ROLE_COUNT
      )
      assert.equal(castleRoleFor(run, human.id).roleId, role)
      assert.ok(
        compatibleBalancedCastleRoles(
          run.private.castleRoles.map(({ roleId }) => roleId),
          role
        )
      )
    }
  }
})
for (const [index, role] of CASTLE_ROLE_PLAYTEST.entries()) {
  test('balanced season completes and restores for ' + role, () => {
    complete(begin(index + 11, role), index + 991)
  })
}
test('a standard balanced season also preserves the roster and settles', () => {
  complete(begin(77, undefined, false), 893)
})
test('legacy saves keep the original three-card lineup', () => {
  const run = begin(11, 'doctor', true, 'legacy')
  assert.equal(run.ruleset, undefined)
  assert.equal(roundTrip(run).private.castleRoles.length, 3)
})
