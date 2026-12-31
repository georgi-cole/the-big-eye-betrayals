import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CASTLE_ROLE_PLAYTEST,
  castleRoleFor,
  compatibleBalancedCastleRoles,
  activeDoctorWard,
  mayorUsesRemaining,
  refundCanceledTablePowers,
  spendCastleRole,
  columbusReadingsFor,
} from '../src/betrayals/castleRoles.ts'
import { commandToken, startRun } from '../src/betrayals/run.ts'
import { resolveNightCastleRole, nightCastleRoleFor, resolveNight } from '../src/betrayals/night.ts'
import {
  dayCastleRole,
  resolveDayCastleRole,
  afterCastleDeparture,
  resolveDeparturePower,
} from '../src/betrayals/castleRoleEvents.ts'
import { challengeContestantIds, resolveChallenge } from '../src/betrayals/challenges.ts'
import { getSocialView } from '../src/betrayals/perception.ts'
import { prepareAiRoleConversations } from '../src/betrayals/roleAi.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
const guests = Array.from({ length: 24 }, (_, i) => ({ id: 'ai-' + i, name: 'Guest ' + i }))
function begin(role, phase = 'night', seed = 18) {
  return {
    ...startRun(
      { id: 'human', name: 'Player' },
      guests,
      { realityMode: 'off', castleRoles: true },
      {
        id: 'balanced-role-' + seed,
        roleSeed: seed,
        publicSeed: 728,
        previewCastleRole: role,
        ruleset: 'balanced-v2',
      }
    ),
    phase,
    day: 3,
    dayFlow: { day: 3 },
  }
}
function reload(run) {
  let payload
  const storage = {
    getItem: () => payload,
    setItem: (_, value) => {
      payload = value
    },
  }
  saveRun(storage, 'test', run)
  const restored = restoreRun(storage, 'test')
  assert.equal(restored.status, 'ready')
  return restored.run
}
function otherGuests(run) {
  return run.seats.filter(({ id }) => id !== 'human').map(({ id }) => id)
}
function nextNight(run) {
  return {
    ...run,
    day: run.day + 1,
    phase: 'night',
    dayFlow: { day: run.day + 1 },
    private: { ...run.private, pendingNight: undefined, conclaveVote: undefined },
  }
}
test('all nineteen roles stay individually dealable and every new lineup is balanced', () => {
  for (const role of CASTLE_ROLE_PLAYTEST) {
    for (const seed of [1, 5, 21]) {
      const run = reload(begin(role, 'dawn', seed))
      assert.equal(castleRoleFor(run, 'human').roleId, role)
      assert.equal(run.private.castleRoles.length, 4)
      assert.ok(
        compatibleBalancedCastleRoles(
          run.private.castleRoles.map(({ roleId }) => roleId),
          role
        )
      )
    }
  }
})
test('a Doctor cannot repeat a ward on consecutive Nights, or self-ward twice', () => {
  const run = begin('doctor')
  const target = otherGuests(run)[0]
  const ward = reload(resolveNightCastleRole(run, commandToken(run), target))
  assert.ok(activeDoctorWard(ward, target))
  const tomorrow = nextNight(ward)
  assert.ok(!nightCastleRoleFor(tomorrow, 'human').targetIds.includes(target))
  assert.strictEqual(resolveNightCastleRole(tomorrow, commandToken(tomorrow), target), tomorrow)
  const self = reload(resolveNightCastleRole(tomorrow, commandToken(tomorrow), 'human'))
  const later = nextNight(self)
  assert.ok(nightCastleRoleFor(later, 'human').targetIds.includes(target))
  assert.ok(!nightCastleRoleFor(later, 'human').targetIds.includes('human'))
})
test('Dark Angel chooses a one-night ward rather than waiting on a hidden bound Betrayer', () => {
  const run = begin('dark-angel')
  const recipient = otherGuests(run)[0]
  assert.equal(castleRoleFor(run, 'human').boundBetrayerId, undefined)
  const ward = reload(resolveNightCastleRole(run, commandToken(run), recipient))
  assert.equal(castleRoleFor(ward, 'human').used.ward, true)
  assert.ok(activeDoctorWard(ward, recipient))
  assert.equal(nightCastleRoleFor(nextNight(ward), 'human'), undefined)
})
test('Columbus makes two dated three-guest surveys, with both records retained', () => {
  const run = begin('columbus')
  const ids = otherGuests(run)
  assert.strictEqual(resolveNightCastleRole(run, commandToken(run), ids.slice(0, 5)), run)
  const first = reload(resolveNightCastleRole(run, commandToken(run), ids.slice(0, 3)))
  const tomorrow = nextNight(first)
  const second = reload(resolveNightCastleRole(tomorrow, commandToken(tomorrow), ids.slice(3, 6)))
  const readings = columbusReadingsFor(castleRoleFor(second, 'human'))
  assert.deepEqual(
    readings.map(({ day }) => day),
    [4, 3]
  )
  assert.deepEqual(readings[0].guestIds, ids.slice(3, 6))
  assert.equal(nightCastleRoleFor(nextNight(second), 'human'), undefined)
})
test('Diva reads both the awarded Night Shield and previous ballot after Safety', () => {
  const run = begin('diva', 'safety')
  const target = otherGuests(run)[0],
    formerTarget = otherGuests(run)[1]
  assert.equal(dayCastleRole(run, 'human'), undefined)
  const challenge = challengeContestantIds(run)
  const result = resolveChallenge(
    run,
    commandToken(run),
    challenge.map((contestantId, index) => ({
      contestantId,
      score: contestantId === target ? 1000 : index,
      potContribution: 0,
    }))
  )
  assert.equal(result.phase, 'shield-deals')
  const withVote = {
    ...result,
    lastTable: {
      banishedId: formerTarget,
      blind: false,
      tally: { [formerTarget]: 1 },
      tiedByDraw: false,
      revealedBallots: [{ voterId: target, targetId: formerTarget }],
    },
  }
  const answer = reload(resolveDayCastleRole(withVote, commandToken(withVote), 'diva', target))
  assert.equal(castleRoleFor(answer, 'human').used.fact, 'shield')
  assert.equal(castleRoleFor(answer, 'human').used.subjectId, formerTarget)
})
test('Kamikaze marks a guest rather than removing them', () => {
  const before = begin('kamikaze', 'table-reveal')
  const after = {
    ...before,
    phase: 'dawn',
    seats: before.seats.map((s) =>
      s.id === 'human'
        ? { ...s, exit: { day: before.day, cause: 'banished', revealedRole: 'loyal' } }
        : s
    ),
  }
  const prompt = afterCastleDeparture(before, after, 'human')
  const target = otherGuests(before)[0]
  const marked = reload(resolveDeparturePower(prompt, commandToken(prompt), target))
  assert.equal(castleRoleFor(marked, 'human').used.mark, true)
  assert.equal(marked.seats.find(({ id }) => id === target).exit, undefined)
})
test('canceled Mayor votes return the charge, including a prior receipt', () => {
  const run = begin('mayor', 'round-table')
  const first = spendCastleRole(run, 'human', { roleId: 'mayor' })
  const next = { ...first, day: run.day + 1, dayFlow: { day: run.day + 1 } }
  const second = spendCastleRole(next, 'human', { roleId: 'mayor' })
  assert.equal(mayorUsesRemaining(castleRoleFor(second, 'human')), 0)
  const refunded = reload(refundCanceledTablePowers(second))
  assert.equal(mayorUsesRemaining(castleRoleFor(refunded, 'human')), 1)
  assert.equal(castleRoleFor(refunded, 'human').used.day, run.day)
})
test('AI investigation is available at the first Night and a shared reading is private', () => {
  let found
  for (let seed = 1; seed < 50 && !found; seed++) {
    const run = begin('loyal', 'night', seed)
    const role = run.private.castleRoles.find(
      ({ roleId }) => roleId === 'extrasense' || roleId === 'columbus'
    )
    if (!role) continue
    const target = otherGuests(run).find((id) => !run.private.betrayers.includes(id))
    const first = { ...run, day: 1, dayFlow: { day: 1 } }
    const ballots = first.private.betrayers.map((voterId) => ({ voterId, targetId: target }))
    const resolved = resolveNight(first, commandToken(first), ballots)
    if (!castleRoleFor(resolved, role.guestId)?.used) continue
    assert.equal(castleRoleFor(resolved, role.guestId).used.day, 1)
    const rapport = {
      day: 1,
      kind: 'talk',
      actorId: role.guestId,
      recipientId: 'human',
      accepted: true,
    }
    const dawn = {
      ...resolved,
      day: 2,
      phase: 'dawn',
      dayFlow: { day: 2 },
      social: Array.from({ length: 12 }, () => rapport),
    }
    const disclosed = prepareAiRoleConversations(dawn)
    const note = disclosed.social.find(({ kind }) => kind === 'castle-role-intel')
    if (!note) continue
    const outsider = run.seats.find(({ id }) => id !== note.actorId && id !== note.recipientId)
    assert.ok(
      getSocialView(disclosed, note.actorId).some(({ roleIntel }) => roleIntel === note.roleIntel)
    )
    assert.ok(
      getSocialView(disclosed, note.recipientId).some(
        ({ roleIntel }) => roleIntel === note.roleIntel
      )
    )
    assert.ok(
      !getSocialView(disclosed, outsider.id).some(({ roleIntel }) => roleIntel === note.roleIntel)
    )
    assert.deepEqual(prepareAiRoleConversations(disclosed).social, disclosed.social)
    found = note
  }
  assert.ok(found)
})
