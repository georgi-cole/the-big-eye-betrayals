import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveDayCastleRole, resolvePolitician } from '../src/betrayals/castleRoleEvents.ts'
import { resolveNightCastleRole } from '../src/betrayals/night.ts'
import { getSocialView, relationship } from '../src/betrayals/perception.ts'
import { applyRoleCoordinationMove } from '../src/betrayals/roleCoordination.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import { commandToken, startRun } from '../src/betrayals/run.ts'
import { resolveMayorChoice, resolveTable, tableTargets } from '../src/betrayals/table.ts'

const guests = Array.from({ length: 24 }, (_, index) => ({
  id: `ai-${index}`,
  name: `Guest ${index}`,
}))

function scene(roleId, phase) {
  const run = startRun(
    { id: 'human', name: 'Player' },
    guests,
    { realityMode: 'off', castleRoles: true },
    { id: 'role-strategy-effects', roleSeed: 18, publicSeed: 712, previewCastleRole: roleId }
  )
  return {
    ...run,
    day: 5,
    phase,
    ...(phase === 'round-table' && { tableSway: null }),
    private: {
      ...run.private,
      betrayers: ['ai-0', 'ai-1', 'ai-2'],
      hiddenBetrayerIds: undefined,
      castleRoles: [{ roleId, guestId: 'human', status: 'ready' }],
    },
  }
}

function promise(roleStrategyId, suspectId, overrides = {}) {
  return {
    kind: 'castle-role-strategy',
    actorId: 'human',
    recipientId: 'ai-5',
    day: 5,
    roleStrategyId,
    roleStrategyReply: 'promise',
    ...(suspectId && { suspectId }),
    ...overrides,
  }
}

test('a Medium promise survives to dawn and only gains trust once after the matching revival', () => {
  const run = scene('medium', 'dawn')
  const targetId = 'ai-6'
  run.seats = run.seats.map((seat) =>
    seat.id === targetId ? { ...seat, exit: { cause: 'night', day: 4 } } : seat
  )
  run.social = [
    promise('medium-consult', targetId, { day: 2 }),
    promise('medium-consult', targetId, { day: 4 }),
    promise('medium-promise', targetId, { day: 3, recipientId: targetId }),
    promise('medium-consult', targetId, { roleStrategyReply: 'consider', recipientId: 'ai-7' }),
    promise('medium-consult', 'ai-8'),
  ]
  assert.equal(resolveDayCastleRole(run, commandToken(run), 'medium', 'ai-8'), run)
  const revived = resolveDayCastleRole(run, commandToken(run), 'medium', targetId)
  assert.equal(revived.seats.find(({ id }) => id === targetId).exit, undefined)
  assert.deepEqual(
    revived.social.map(({ roleStrategyFulfilledDay }) => roleStrategyFulfilledDay),
    [undefined, run.day, run.day, undefined, undefined]
  )
  assert.equal(relationship(revived.social, 'ai-5', run.humanId).reliability, 0.08)
  assert.equal(relationship(revived.social, run.humanId, 'ai-5').reliability, 0)
  assert.deepEqual(getSocialView(revived, 'ai-9'), [])
  assert.equal(resolveDayCastleRole(revived, commandToken(revived), 'medium', targetId), revived)
})

test('a check or ward honours only a current promise for the same target', () => {
  for (const [roleId, strategyId] of [
    ['extrasense', 'extrasense-check'],
    ['doctor', 'doctor-ward'],
  ]) {
    const run = scene(roleId, 'night')
    run.social = [
      promise(strategyId, 'ai-6', { day: 4 }),
      promise(strategyId, 'ai-6', { recipientId: 'ai-8', roleStrategyReply: 'decline' }),
      promise(strategyId, 'ai-6'),
    ]
    const different = resolveNightCastleRole(run, commandToken(run), 'ai-7')
    assert.deepEqual(different.social, run.social)
    const performed = resolveNightCastleRole(run, commandToken(run), 'ai-6')
    assert.deepEqual(performed.social, [
      ...run.social.slice(0, -1),
      { ...run.social.at(-1), roleStrategyFulfilledDay: run.day },
    ])
  }
})

test('a Medium recommendation is recorded privately and survives a save and reload', () => {
  const run = scene('medium', 'social')
  run.private.castleRoles.push(
    { roleId: 'mayor', guestId: 'ai-3', status: 'ready' },
    { roleId: 'extrasense', guestId: 'ai-4', status: 'ready' }
  )
  run.seats = run.seats.map((seat) =>
    seat.id === 'ai-6' ? { ...seat, exit: { cause: 'night', day: 4 } } : seat
  )
  run.social = [
    {
      kind: 'reveal-castle-role',
      day: 4,
      actorId: run.humanId,
      recipientId: 'ai-5',
      disclosedRole: 'medium',
    },
  ]
  const consulted = applyRoleCoordinationMove(
    run,
    commandToken(run),
    'ai-5',
    { kind: 'role-strategy', id: 'medium-consult' },
    true
  )
  assert.deepEqual(consulted.social.at(-1), {
    day: 5,
    actorId: run.humanId,
    recipientId: 'ai-5',
    kind: 'castle-role-strategy',
    roleStrategyId: 'medium-consult',
    roleStrategyReturnReason: { kind: 'only' },
    suspectId: 'ai-6',
    roleStrategyReply: 'consider',
  })
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
  saveRun(storage, 'profile', consulted)
  const restored = restoreRun(storage, 'profile')
  assert.equal(restored.status, 'ready')
  assert.deepEqual(restored.run.social, consulted.social)
  assert.deepEqual(getSocialView(restored.run, 'ai-6'), [])
})

test('a fulfilled promise survives a save and reload as a private Social record', () => {
  const run = scene('doctor', 'night')
  run.private.castleRoles.push(
    { roleId: 'mayor', guestId: 'ai-3', status: 'ready' },
    { roleId: 'extrasense', guestId: 'ai-4', status: 'ready' }
  )
  run.social = [promise('doctor-ward', 'ai-6')]
  const warded = resolveNightCastleRole(run, commandToken(run), 'ai-6')
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
  saveRun(storage, 'profile', warded)
  const restored = restoreRun(storage, 'profile')
  assert.equal(restored.status, 'ready')
  assert.deepEqual(restored.run.social, warded.social)
  assert.equal(relationship(restored.run.social, 'ai-5', 'human').reliability, 0.08)
  assert.deepEqual(getSocialView(restored.run, 'ai-6'), [])
})

test('a witch or illusionist receipt describes the action without sharing a night target', () => {
  for (const [roleId, strategyId] of [
    ['good-witch', 'good-witch-protect'],
    ['illusionist', 'illusionist-redirect'],
  ]) {
    const run = scene(roleId, 'night')
    run.social = [promise(strategyId, 'ai-5')]
    const passed = resolveNightCastleRole(run, commandToken(run))
    assert.deepEqual(passed.social, run.social)
    const resolved = resolveNightCastleRole(run, commandToken(run), true)
    assert.equal(resolved.private.pendingNight?.castleEffect?.kind, roleId)
    assert.deepEqual(getSocialView(resolved, 'ai-5'), [
      { ...run.social[0], roleStrategyFulfilledDay: run.day },
    ])
    assert.deepEqual(getSocialView(resolved, 'ai-6'), [])
  }
})

test('a commitment to use ballot power only pays off when the opening ballot is counted', () => {
  for (const [roleId, strategyId] of [
    ['mayor', 'mayor-ballot'],
    ['politician', 'politician-direct'],
  ]) {
    const run = scene(roleId, 'round-table')
    run.social = [promise(strategyId, roleId === 'mayor' ? 'ai-6' : 'ai-7')]
    const armed =
      roleId === 'mayor'
        ? resolveMayorChoice(run, commandToken(run), true)
        : resolvePolitician(run, commandToken(run), 'ai-7', 'ai-6')
    assert.notEqual(armed, run)
    assert.deepEqual(armed.social, run.social)
    const ballots = armed.seats.map(({ id }) => ({
      voterId: id,
      targetId: id === run.humanId ? 'ai-6' : tableTargets(armed, id)[0],
    }))
    const counted = resolveTable(armed, commandToken(armed), ballots)
    assert.ok(counted.tableCount)
    assert.equal(counted.social[0].roleStrategyFulfilledDay, run.day)
  }
})
