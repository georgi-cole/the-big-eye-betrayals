import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceDayAftermath } from '../src/betrayals/dayAftermath.ts'
import {
  describeConclaveVerdict,
  getConclaveView,
  resolveConclave,
  resolveNight,
  revealDawn,
} from '../src/betrayals/night.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import { recordGameActivity } from '../src/betrayals/gameLog.ts'
import {
  answerRecruitment,
  recruitmentAnswerFor,
  recruitmentClaimFor,
  recruitmentFor,
  requiredRecruiterId,
  shareRecruitmentClaim,
} from '../src/betrayals/recruitment.ts'
import { activeBetrayerIds, commandToken, startRun, viewFor } from '../src/betrayals/run.ts'
import { rewindOffer } from '../src/betrayals/seasonRewards.ts'
import { revealTable } from '../src/betrayals/table.ts'

const cast = Array.from({ length: 24 }, (_, i) => ({ id: 'ai-' + i, name: 'Guest ' + i }))

function season(betrayers = ['ai-0', 'ai-1', 'ai-2', 'ai-3']) {
  const run = startRun(
    { id: 'human', name: 'Player' },
    cast,
    { realityMode: 'off' },
    { id: 'recruitment-test', roleSeed: 18, publicSeed: 712 }
  )
  return { ...run, private: { ...run.private, betrayers } }
}

function sendHome(run, ids) {
  return {
    ...run,
    seats: run.seats.map((seat) =>
      ids.includes(seat.id) ? { ...seat, exit: { day: 1, cause: 'banished' } } : seat
    ),
  }
}

function withGuests(run, living) {
  return sendHome(
    run,
    run.seats.filter(({ id }) => !living.includes(id)).map(({ id }) => id)
  )
}

function revealBanishment(run, banishedId, blind = false) {
  const locked = {
    ...run,
    phase: 'table-reveal',
    private: {
      ...run.private,
      pendingTable: { banishedId, blind, tally: { [banishedId]: 8 }, tiedByDraw: false },
    },
  }
  return revealTable(locked, commandToken(locked))
}

function reload(run) {
  const storage = new Map()
  const adapter = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  }
  saveRun(adapter, 'profile', run)
  const restored = restoreRun(adapter, 'profile')
  assert.equal(restored.status, 'ready')
  return restored.run
}

function soloNight() {
  return { ...sendHome(season(), ['ai-1', 'ai-2', 'ai-3']), phase: 'night', day: 9 }
}

function seek(run, predicate, pick, invite = false) {
  for (let seed = 0; seed < 2048; seed++) {
    const attempt = { ...run, private: { ...run.private, recruitmentSeed: seed } }
    const result = resolveConclave(attempt, commandToken(attempt), pick, false, invite)
    if (predicate(result)) return [attempt, result]
  }
  assert.fail('No seeded Conclave matched the scenario.')
}

test('the opening draw produces three, four, and five Betrayers with four most frequent', () => {
  const counts = [0, 0, 0, 0, 0, 0]
  for (let roleSeed = 0; roleSeed < 480; roleSeed++) {
    const run = startRun(
      { id: 'human', name: 'Player' },
      cast,
      { realityMode: 'off' },
      {
        id: 'deal',
        roleSeed,
        publicSeed: 5,
      }
    )
    counts[run.private.betrayers.length]++
  }
  assert.equal(
    counts.slice(0, 3).reduce((a, b) => a + b, 0),
    0
  )
  assert.ok(counts[3] > 0 && counts[5] > 0 && counts[4] > counts[3] && counts[4] > counts[5])
})

test('the sole human can choose any eligible target beyond Night 4 and a hidden shield blocks the ultimatum', () => {
  const run = sendHome(season(['human', 'ai-0', 'ai-1', 'ai-2']), ['ai-0', 'ai-1'])
  const cocktail = revealBanishment(
    {
      ...run,
      day: 7,
      dayFlow: { day: 7, castleDay: true },
      immunityId: 'ai-5',
      private: { ...run.private, nightShieldIds: ['ai-6'] },
    },
    'ai-2'
  )
  assert.equal(cocktail.phase, 'cocktail')
  const night = advanceDayAftermath(cocktail, commandToken(cocktail))
  const token = commandToken(night)
  const choice = recruitmentFor(night, 'human')
  assert.equal(choice.offerKind, 'ultimatum')
  assert.ok(choice.targetIds.includes('ai-6'))
  assert.ok(!choice.targetIds.some((id) => ['human', 'ai-0', 'ai-1', 'ai-2', 'ai-5'].includes(id)))
  assert.equal(getConclaveView(night, 'human'), null)
  assert.equal(resolveNight(night, token, []), night)
  assert.equal(resolveConclave(night, token, 'ai-5'), night)
  const resolved = reload(resolveConclave(night, token, 'ai-6'))
  assert.deepEqual(resolved.private.pendingNight, {
    targetId: null,
    blocked: true,
    recruitmentOutcome: 'blocked',
  })
  assert.equal(resolved.private.recruitment.ultimatumUsed, true)
  assert.equal(resolveConclave(resolved, token, 'ai-7'), resolved)
  const dawn = revealDawn(resolved, commandToken(resolved))
  assert.deepEqual(dawn.lastDawn, { day: 8, eliminatedId: null })
})

test('an anonymous invitation survives reload, and declining costs neither a Loyal nor a murder', () => {
  const start = { ...sendHome(season(), ['ai-2', 'ai-3']), phase: 'night', day: 7 }
  const [, offered] = seek(start, (run) => run.private.recruitment?.pending?.kind === 'invitation')
  const pending = reload(offered)
  const view = recruitmentFor(pending, 'human')
  assert.equal(view.offerKind, 'invitation')
  assert.equal(view.recruiterId, undefined)
  assert.equal(recruitmentFor(pending, 'ai-0'), undefined)
  assert.equal(recruitmentFor(pending, null), undefined)
  const token = commandToken(pending)
  const result = reload(answerRecruitment(pending, token, false))
  assert.equal(viewFor(result, 'human').role, 'loyal')
  assert.deepEqual(result.private.pendingNight, {
    targetId: null,
    blocked: false,
    recruitmentOutcome: 'declined',
    humanRecruitmentKind: 'invitation',
  })
  assert.equal(activeBetrayerIds(result).length, 2)
  assert.equal(answerRecruitment(result, token, true), result)
  const dawn = revealDawn(result, commandToken(result))
  assert.deepEqual(dawn.lastDawn, { day: 8, eliminatedId: null })
  assert.equal(dawn.private.recruitment.invitationUsed, true)
  const social = {
    ...dawn,
    phase: 'social',
    social: [{ day: 7, actorId: 'human', recipientId: 'ai-6', kind: 'alliance', accepted: true }],
  }
  assert.ok(recruitmentClaimFor(social).allies.includes('ai-6'))
  assert.equal(shareRecruitmentClaim(social, commandToken(social), 'ai-7'), social)
  const shared = reload(shareRecruitmentClaim(social, commandToken(social), 'ai-6'))
  assert.equal(recruitmentClaimFor(shared).sharedWith, 'ai-6')
  assert.equal(shareRecruitmentClaim(shared, commandToken(shared), 'ai-6'), shared)
  const solo = revealBanishment(dawn, 'ai-1')
  assert.ok(solo.private.recruitment.invitedIds.includes('human'))
  const [, next] = seek(solo, ({ phase }) => phase === 'night-resolved')
  assert.notEqual(next.private.recruitment.invitedIds.at(-1), 'human')

  const accepted = reload(answerRecruitment(pending, token, true))
  assert.deepEqual(new Set(viewFor(accepted, 'human').teammateIds), new Set(['ai-0', 'ai-1']))
  assert.equal(activeBetrayerIds(accepted).length, 3)
})

test('eight remaining guests allow an ultimatum, including a same-night murder vote after acceptance', () => {
  const night = withGuests(soloNight(), [
    'human',
    'ai-0',
    'ai-4',
    'ai-5',
    'ai-6',
    'ai-7',
    'ai-8',
    'ai-9',
  ])
  assert.equal(requiredRecruiterId(night), 'ai-0')
  const seven = sendHome(night, ['ai-9'])
  assert.equal(requiredRecruiterId(seven), undefined)
  const lastOrdinary = resolveConclave(seven, commandToken(seven))
  assert.equal(lastOrdinary.private.recruitment?.ultimatumUsed, undefined)
  assert.equal(lastOrdinary.phase, 'night-resolved')
  assert.equal(lastOrdinary.private.conclaveVote.nominations.length, 1)

  const [, offered] = seek(night, (run) => run.private.recruitment?.pending?.kind === 'ultimatum')
  const pending = reload(offered)
  assert.deepEqual(recruitmentFor(pending, 'human'), {
    kind: 'offer',
    offerKind: 'ultimatum',
    recruiterId: 'ai-0',
    shielded: false,
  })
  const token = commandToken(pending)
  const accepted = reload(answerRecruitment(pending, token, true))
  assert.equal(accepted.phase, 'night')
  assert.equal(viewFor(accepted, 'human').role, 'betrayer')
  assert.deepEqual(viewFor(accepted, 'human').teammateIds, ['ai-0'])
  assert.equal(recruitmentFor(accepted, 'human'), undefined)
  assert.equal(recruitmentAnswerFor(accepted, 'human').continueTonight, true)
  assert.equal(recruitmentAnswerFor(accepted, null), undefined)
  const restorableReply = reload({ ...accepted, presentation: ['recruitment-answer'] })
  assert.equal(resolveConclave(restorableReply, commandToken(restorableReply)), restorableReply)
  assert.equal(answerRecruitment(accepted, token, false), accepted)
  const log = recordGameActivity(pending, accepted)
  assert.equal(log.activity.at(-1).text, 'You joined the Betrayers.')

  const nomination = getConclaveView(accepted, 'human').targetIds[0]
  const vote = resolveConclave(accepted, commandToken(accepted), nomination)
  assert.deepEqual(
    new Set(vote.private.conclaveVote.nominations.map(({ voterId }) => voterId)),
    new Set(['human', 'ai-0'])
  )
  const resolved = reload(
    vote.phase === 'night'
      ? resolveConclave(vote, commandToken(vote), getConclaveView(vote, 'human').targetIds[0])
      : vote
  )
  assert.equal(resolved.day, night.day)
  assert.equal(resolved.phase, 'night-resolved')
  assert.notEqual(resolved.private.pendingNight.targetId, null)
  assert.equal(resolved.private.pendingNight.blocked, false)
  const dawnAfterMurder = reload(revealDawn(resolved, commandToken(resolved)))
  assert.equal(dawnAfterMurder.phase, 'dawn')
  assert.equal(dawnAfterMurder.seats.filter(({ exit }) => !exit).length, 7)
  assert.equal(dawnAfterMurder.private.recruitment.ultimatumAnswer, undefined)

  const declined = reload(answerRecruitment(pending, token, false))
  assert.equal(rewindOffer(declined), undefined)
  assert.equal(activeBetrayerIds(declined).length, 1)
  const dawn = reload(revealDawn(declined, commandToken(declined)))
  assert.equal(dawn.phase, 'dawn')
  assert.equal(dawn.lastDawn.eliminatedId, 'human')
  assert.equal(dawn.seats.find(({ id }) => id === 'human').exit.cause, 'ultimatum')
  assert.equal(viewFor(dawn, null).seats.find(({ id }) => id === 'human').exit.cause, 'night')
  assert.equal(recruitmentFor(dawn, 'human'), undefined)
})

test('an accepted ultimatum between two AI guests resolves without revealing their answer', () => {
  const [, resolved] = seek(
    soloNight(),
    (run) => run.private.recruitment?.ultimatumAnswer?.accepted
  )
  const answer = resolved.private.recruitment.ultimatumAnswer
  assert.equal(recruitmentAnswerFor(resolved, 'human'), undefined)
  assert.equal(resolved.phase, 'night-resolved')
  assert.deepEqual(
    new Set(resolved.private.conclaveVote.nominations.map(({ voterId }) => voterId)),
    new Set([answer.recruiterId, answer.targetId])
  )
  const night = reload(resolved)
  assert.ok(night.private.pendingNight.targetId)
})

test('an ultimatum already saved with six remaining retains its original terms', () => {
  const night = withGuests(soloNight(), ['human', 'ai-0', 'ai-4', 'ai-5', 'ai-6', 'ai-7'])
  const pending = reload({
    ...night,
    private: {
      ...night.private,
      recruitment: {
        ultimatumUsed: true,
        invitedIds: ['human'],
        pending: { kind: 'ultimatum', recruiterId: 'ai-0', targetId: 'human' },
      },
    },
  })
  const token = commandToken(pending)
  const accepted = reload(answerRecruitment(pending, token, true))
  assert.match(describeConclaveVerdict(accepted, 'human'), /Guest 0 is your teammate/)
  assert.equal(accepted.private.pendingNight.targetId, null)
  assert.equal(revealDawn(accepted, commandToken(accepted)).phase, 'dawn')
  const declined = reload(answerRecruitment(pending, token, false))
  assert.equal(revealDawn(declined, commandToken(declined)).phase, 'final-challenge')
})

test('a refused optional proposal returns to murder without spending the invitation', () => {
  const night = {
    ...withGuests(season(['human', 'ai-0', 'ai-1']), [
      'human',
      'ai-0',
      'ai-4',
      'ai-5',
      'ai-6',
      'ai-7',
      'ai-8',
    ]),
    phase: 'night',
    day: 7,
  }
  assert.equal(recruitmentFor(night, 'human').offerKind, 'invitation')
  assert.ok(getConclaveView(night, 'human').targetIds.includes('ai-4'))
  const [, rejected] = seek(
    night,
    (run) => run.private.recruitment?.rejectedProposalDay === 7,
    'ai-4',
    true
  )
  assert.equal(rejected.phase, 'night')
  assert.equal(rejected.private.recruitment.invitationUsed, undefined)
  assert.equal(recruitmentFor(rejected, 'human'), undefined)
  assert.notEqual(resolveConclave(rejected, commandToken(rejected), 'ai-4'), rejected)
  const [, agreed] = seek(night, (run) => run.private.recruitment?.invitationUsed, 'ai-4', true)
  assert.equal(agreed.phase, 'night-resolved')
  assert.equal(agreed.private.pendingNight.targetId, null)
  assert.deepEqual(agreed.private.recruitment.invitedIds, ['ai-4'])

  const six = sendHome(night, ['ai-8'])
  assert.equal(recruitmentFor(six, 'human'), undefined)
  const five = revealBanishment(six, 'ai-0')
  assert.equal(five.phase, 'final-challenge')
  assert.equal(recruitmentFor(five, 'human'), undefined)
})

test('old saves keep the terms of a pending invitation', () => {
  const saved = soloNight()
  const run = reload({
    ...saved,
    day: 4,
    private: { ...saved.private, nightShieldIds: ['human'], humanRecruitmentOffered: true },
  })
  assert.equal(recruitmentFor(run, 'human').offerKind, 'legacy')
  assert.equal(recruitmentFor(run, 'human').shielded, true)
  const declined = reload(answerRecruitment(run, commandToken(run), false))
  assert.equal(declined.private.pendingNight.blocked, true)
  assert.equal(viewFor(declined, 'human').role, 'loyal')
})

test('suspicion makes a small difference to targeting and strongly suspected guests remain eligible', () => {
  const night = soloNight()
  const tally = Object.fromEntries(
    night.seats.filter(({ id }) => id !== 'ai-4').map(({ id }) => [id, 10])
  )
  const pick = (seed, tally) => {
    const ready = {
      ...night,
      lastTable: { banishedId: 'ai-3', blind: false, tally, tiedByDraw: false },
      private: { ...night.private, recruitmentSeed: seed },
    }
    return resolveConclave(ready, commandToken(ready)).private.recruitment.invitedIds[0]
  }
  const samples = Array.from({ length: 512 }, (_, seed) => [pick(seed, {}), pick(seed, tally)])
  assert.ok(samples.filter(([a, b]) => a !== b).length < 24)
  const suspected = samples.map(([, id]) => id)
  assert.ok(suspected.filter((id) => id === 'ai-4').length < 50)
  assert.ok(suspected.includes('ai-23'))
  assert.ok(new Set(suspected).size > 15)
})
