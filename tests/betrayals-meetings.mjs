import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyGeneralSocialMove } from '../src/betrayals/generalSocial.ts'
import { getSocialView } from '../src/betrayals/perception.ts'
import { commandToken, startRun } from '../src/betrayals/run.ts'
import { socialWalletFor } from '../src/betrayals/socialResources.ts'
import { gameLogFor } from '../src/betrayals/gameLog.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'

function scenario() {
  const started = startRun(
    { id: 'human', name: 'Human' },
    Array.from({ length: 24 }, (_, index) => ({ id: 'guest-' + index, name: 'Guest ' + index })),
    { realityMode: 'tv' },
    { id: 'meetings', roleSeed: 11, publicSeed: 53 }
  )
  const [actor, first, second, outsider, pressure] = started.seats.map(({ id }) => id)
  const alliance = {
    id: 'lanterns',
    name: 'The Lanterns',
    leaderId: actor,
    memberIds: [actor, first, second],
  }
  const social = [
    {
      day: started.day,
      actorId: actor,
      recipientId: actor,
      kind: 'found-alliance',
      alliance,
      accepted: true,
    },
    ...[first, second].map((recipientId) => ({
      day: started.day,
      actorId: actor,
      recipientId,
      kind: 'alliance',
      accepted: true,
    })),
  ]
  return {
    actor,
    first,
    second,
    outsider,
    pressure,
    alliance,
    run: { ...started, social, phase: 'social' },
  }
}

function meet(run, kind, details) {
  return applyGeneralSocialMove(run, commandToken(run), kind, [], details)
}

test('alliance consultation records each voice privately and charges once without a vote pact', () => {
  const { run, actor, first, second, outsider, alliance } = scenario()
  const next = meet(run, 'consult-alliance', { allianceId: alliance.id })
  const replies = next.social.slice(run.social.length)
  assert.deepEqual(
    replies.map(({ recipientId }) => recipientId),
    [first, second]
  )
  assert.deepEqual(
    replies.map(({ kind }) => kind),
    ['consult-alliance', 'consult-alliance']
  )
  assert.deepEqual(replies[0].meeting, replies[1].meeting)
  assert.deepEqual(replies[0].meeting.participantIds, [actor, first, second])
  assert.equal(socialWalletFor(next, actor).energy, socialWalletFor(run, actor).energy - 1)
  assert.equal(getSocialView(next, first).filter(({ meeting }) => meeting).length, 2)
  assert.ok(!getSocialView(next, outsider).some(({ meeting }) => meeting))
  let saved
  const storage = {
    getItem: () => saved,
    setItem: (_key, value) => (saved = value),
  }
  saveRun(storage, 'test', next)
  const restored = restoreRun(storage, 'test')
  assert.equal(restored.status, 'ready')
  assert.deepEqual(
    restored.run.social.slice(run.social.length),
    JSON.parse(saved).social.slice(run.social.length)
  )
  assert.strictEqual(meet(next, 'consult-alliance', { allianceId: alliance.id }), next)
  const breakfast = { ...restored.run, phase: 'dawn' }
  const later = meet(breakfast, 'consult-alliance', { allianceId: alliance.id })
  assert.equal(later.social.at(-1).meeting.phase, 'dawn')
  assert.equal(later.social.at(-1).consultation, 'banishment')
  assert.equal(socialWalletFor(later, actor).energy, socialWalletFor(breakfast, actor).energy - 1)
  assert.strictEqual(meet(later, 'consult-alliance', { allianceId: alliance.id }), later)
  assert.strictEqual(
    applyGeneralSocialMove(next, commandToken(run), 'sway-alliance', [], {
      allianceId: alliance.id,
      subjectId: outsider,
    }),
    next
  )
})

test('alliance persuasion checks the target and records individual replies before a vote', () => {
  const { run, first, second, outsider, alliance } = scenario()

  const details = { allianceId: alliance.id, subjectId: outsider }
  const secured = { ...run, immunityId: outsider }
  assert.strictEqual(meet(secured, 'sway-alliance', details), secured)
  const table = { ...run, phase: 'round-table' }
  assert.strictEqual(meet(table, 'sway-alliance', details), table)

  const next = meet(run, 'sway-alliance', details)
  const replies = next.social.slice(run.social.length)
  assert.deepEqual(
    replies.map(({ recipientId }) => recipientId),
    [first, second]
  )
  assert.ok(
    replies.every(
      ({ kind, reaction }) =>
        kind === 'sway-alliance' && ['landed', 'unmoved', 'backfired'].includes(reaction)
    )
  )
  assert.deepEqual(replies, meet(run, 'sway-alliance', details).social.slice(run.social.length))
})

test('a secret campaign excludes the subject and needs another mutually introduced Betrayer', () => {
  const { run, actor, first, second, outsider, pressure } = scenario()
  const known = {
    ...run,
    private: {
      ...run.private,
      betrayers: [actor, first, second, pressure],
      hiddenBetrayerIds: [pressure],
      humanConclaveGuestIds: [first, second, pressure],
    },
  }
  assert.strictEqual(meet(run, 'secret-meeting', { agenda: 'cover' }), run)
  assert.strictEqual(
    meet(known, 'secret-meeting', { agenda: 'cut-loose', subjectId: pressure }),
    known
  )
  const divided = meet(known, 'secret-meeting', { agenda: 'cut-loose', subjectId: first })
  const [reply] = divided.social.slice(known.social.length)
  assert.equal(reply.kind, 'secret-meeting')
  assert.equal(reply.recipientId, second)
  assert.deepEqual(reply.meeting.participantIds, [actor, second])
  assert.equal(reply.suspectId, first)
  for (const id of [first, outsider, pressure])
    assert.ok(!getSocialView(divided, id).some(({ kind }) => kind === 'secret-meeting'))
  assert.deepEqual(gameLogFor(divided), gameLogFor(known))
})
