import assert from 'node:assert/strict'
import { test } from 'node:test'
import { banishmentOpinion } from '../src/betrayals/banishmentOpinion.ts'
import { applyGeneralSocialMove } from '../src/betrayals/generalSocial.ts'
import { getIncomingInteractions } from '../src/betrayals/incoming.ts'
import { commandToken, startRun } from '../src/betrayals/run.ts'
import { getSocialView } from '../src/betrayals/perception.ts'
import { applySocialMove } from '../src/betrayals/social.ts'
import { prepareVotePlans } from '../src/betrayals/votePlans.ts'

const start = () => ({
  ...startRun(
    { id: 'human', name: 'Human' },
    Array.from({ length: 24 }, (_, i) => ({ id: 'ai-' + i, name: 'Guest ' + i })),
    { realityMode: 'tv' },
    { id: 'opinions', roleSeed: 514, publicSeed: 319 }
  ),
  phase: 'social',
})

function remembers(actorId, recipientId, suspectId) {
  return { day: 1, actorId, recipientId, kind: 'question', suspectId }
}

test('alliance opinions preserve personal priorities and sometimes find a compromise', () => {
  const opening = start()
  const [actor, first, second, third, target, alternative, other] = opening.seats.map(
    ({ id }) => id
  )
  const group = {
    id: 'group',
    name: 'The Lanterns',
    leaderId: actor,
    memberIds: [actor, first, second, third],
  }
  const social = [
    {
      day: 1,
      actorId: actor,
      recipientId: actor,
      kind: 'found-alliance',
      accepted: true,
      alliance: group,
    },
    remembers(first, actor, target),
    remembers(second, actor, alternative),
    remembers(third, actor, other),
    ...[1, 2, 3].flatMap((day) =>
      Array.from({ length: 3 }, () => ({
        day,
        actorId: third,
        recipientId: target,
        kind: 'rapport',
      }))
    ),
  ]
  const compromises = new Set()
  for (let seed = 0; seed < 32; seed++) {
    const run = { ...opening, day: 3, publicSeed: seed, social }
    const after = applyGeneralSocialMove(run, commandToken(run), 'consult-alliance', [], {
      allianceId: group.id,
    })
    const replies = after.social.slice(social.length)
    assert.deepEqual(
      replies.map(({ suspectId }) => suspectId),
      [target, alternative, other]
    )
    assert.equal(replies[2].voteOpinion.compromiseId, undefined)
    assert.equal(replies[2].voteOpinion.opposedId, target)
    compromises.add(replies[1].voteOpinion.compromiseId)
    assert.ok(getSocialView(after, target).every(({ kind }) => kind !== 'consult-alliance'))
  }
  assert.deepEqual(compromises, new Set([undefined, target]))
})

test('inbox and private conversations keep an opinion or explain a change', () => {
  const opening = start()
  const [actor, ally, target, alternative] = opening.seats.map(({ id }) => id)
  const social = [
    { day: 1, actorId: actor, recipientId: ally, kind: 'alliance', accepted: true },
    remembers(ally, actor, target),
  ]
  let run = { ...opening, day: 2, social, phase: 'after-immunity' }
  assert.equal(prepareVotePlans(run).votePlans.contacts[0].targetId, target)

  run = prepareVotePlans({ ...run, immunityId: target })
  const contact = run.votePlans.contacts.find(({ speakerId }) => speakerId === ally)
  assert.ok(contact && contact.targetId && contact.targetId !== target)
  assert.equal(contact.voteOpinion.previousId, target)
  assert.equal(contact.voteOpinion.change, 'immunity')
  const incoming = getIncomingInteractions(run).find(({ speaker }) => speaker.id === ally)
  assert.equal(incoming.target.id, contact.targetId)
  assert.match(incoming.text, new RegExp(opening.seats[2].name))
  const consulted = applyGeneralSocialMove(run, commandToken(run), 'consult-alliance', [], {
    allianceId: 'pact:' + ally,
  })
  const advice = consulted.social.at(-1)
  assert.equal(advice.suspectId, incoming.target.id)
  assert.equal(advice.voteOpinion.change, 'immunity')
  const asked = applySocialMove(consulted, commandToken(consulted), {
    actorId: actor,
    recipientId: ally,
    kind: 'question',
    suspectId: incoming.target.id,
  })
  assert.equal(asked.social.at(-1).voteOpinion.change, 'immunity')

  const newEvidence = {
    ...opening,
    day: 1,
    social: [
      ...social,
      {
        day: 1,
        actorId: actor,
        recipientId: ally,
        kind: 'share-suspicion',
        suspectId: alternative,
        reaction: 'landed',
      },
    ],
  }
  const opinion = banishmentOpinion(newEvidence, ally, [target, alternative])
  assert.equal(opinion.suspectId, alternative)
  assert.equal(opinion.voteOpinion.previousId, target)
  assert.equal(opinion.voteOpinion.change, 'account')
})
