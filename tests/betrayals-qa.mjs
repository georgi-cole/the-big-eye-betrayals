import assert from 'node:assert/strict'
import { test } from 'node:test'
import { castleRoleFor } from '../src/betrayals/castleRoles.ts'
import { simulateCastleQa } from '../src/betrayals/castleQa.ts'
import { openDayFlow } from '../src/betrayals/dayFlow.ts'
import { requiredRecruiterId } from '../src/betrayals/recruitment.ts'
import { startRun } from '../src/betrayals/run.ts'

const guests = Array.from({ length: 24 }, (_, index) => ({
  id: `ai-${index}`,
  name: `Guest ${index}`,
}))

function season(previewCastleRole, { castleRoles = true, publicMode = true } = {}) {
  return openDayFlow(
    startRun(
      { id: 'human', name: 'Tester' },
      guests,
      { castleRoles, publicMode, realityMode: 'off' },
      { id: 'qa-season', roleSeed: 23456, publicSeed: 34567, previewCastleRole }
    )
  )
}

const neutralAudience = ({ seats }) => Object.fromEntries(seats.map(({ id }) => [id, 50]))

test('a QA season can assign plain Loyal, plain Betrayer, and a named Castle Role', () => {
  const loyal = season('loyal')
  const betrayer = season('betrayer')
  const doctor = season('doctor')
  assert.equal(loyal.private.betrayers.includes(loyal.humanId), false)
  assert.equal(betrayer.private.betrayers.includes(betrayer.humanId), true)
  assert.equal(castleRoleFor(loyal, loyal.humanId), undefined)
  assert.equal(castleRoleFor(betrayer, betrayer.humanId), undefined)
  assert.equal(castleRoleFor(doctor, doctor.humanId)?.roleId, 'doctor')
})

test('QA simulation advances one phase or day and preserves the wallet ledger', () => {
  const initial = season('doctor')
  const nextPhase = simulateCastleQa(initial, 'phase', neutralAudience)
  assert.equal(nextPhase?.phase, 'dawn')
  assert.equal(nextPhase.day, initial.day)

  const nextDay = simulateCastleQa(nextPhase, 'day', neutralAudience)
  assert.equal(nextDay?.day, initial.day + 1)
  assert.equal(nextDay.phase, 'dawn')
  assert.deepEqual(nextDay.economy, initial.economy)
  assert.equal(initial.phase, 'role-reveal')
})

test('QA jumps to real castle phases and keeps only the landing presentation', () => {
  const run = season('betrayer')
  const shieldDeals = simulateCastleQa(run, 'shield-deals', neutralAudience, (before, after) => {
    assert.equal(before.phase, 'safety')
    assert.equal(after.phase, 'shield-deals')
    return ['safety-results']
  })
  assert.equal(shieldDeals?.day, 1)
  assert.equal(shieldDeals.private.nightShieldIds.length, 2)
  assert.equal(shieldDeals.publicShieldDecisionDay, 1)
  assert.deepEqual(shieldDeals.presentation, ['safety-results'])

  const finalFive = simulateCastleQa(shieldDeals, 'final-challenge', neutralAudience)
  assert.equal(finalFive?.seats.filter(({ exit }) => !exit).length, 5)
  assert.equal(finalFive.phase, 'final-challenge')
  assert.equal(finalFive.result, undefined)
  assert.deepEqual(finalFive.economy, run.economy)
})

test('QA stops before recruitment and leaves an unreachable destination untouched', () => {
  const run = season('betrayer')
  const cocktail = {
    ...run,
    day: 2,
    phase: 'cocktail',
    private: { ...run.private, betrayers: [run.humanId] },
  }
  const recruitment = simulateCastleQa(cocktail, 'recruitment', neutralAudience)
  assert.equal(recruitment?.phase, 'night')
  assert.equal(requiredRecruiterId(recruitment), run.humanId)
  assert.equal(recruitment.private.pendingNight, undefined)

  const lateCocktail = { ...cocktail, day: 8 }
  assert.equal(simulateCastleQa(lateCocktail, 'recruitment', neutralAudience)?.phase, 'night')
  const finalFive = {
    ...lateCocktail,
    phase: 'final-challenge',
    seats: lateCocktail.seats.map((seat, index) =>
      index < 5 ? seat : { ...seat, exit: { cause: 'banished', day: 5 } }
    ),
  }
  assert.equal(simulateCastleQa(finalFive, 'recruitment', neutralAudience), undefined)
  assert.equal(finalFive.result, undefined)
})

for (const [role, options] of [
  ['betrayer', {}],
  ['doctor', {}],
  [undefined, { castleRoles: false, publicMode: false }],
]) {
  test(`QA simulation reaches settlement for ${role ?? 'standard mode'}`, () => {
    const result = simulateCastleQa(season(role, options), 'season', neutralAudience)
    assert.equal(result?.phase, 'settled')
    assert.ok(result.result)
  })
}
