import assert from 'node:assert/strict'
import test from 'node:test'
import { getIncomingInteractions, respondToIncomingInteraction } from '../src/betrayals/incoming.ts'
import { castleGlance } from '../src/betrayals/castleLife.ts'
import { rememberHumanConclave } from '../src/betrayals/night.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import { commandToken, startRun } from '../src/betrayals/run.ts'
import { getSocialView } from '../src/betrayals/social.ts'
import { socialWalletFor } from '../src/betrayals/socialResources.ts'
import { recordTableSway } from '../src/betrayals/table.ts'

const human = { id: 'you', name: 'You' }
const cast = Array.from({ length: 24 }, (_, index) => ({
  id: 'guest-' + index,
  name: 'Guest ' + index,
}))

function season(phase = 'social', realityMode = 'off') {
  return {
    ...startRun(
      human,
      cast,
      { realityMode },
      {
        id: 'incoming',
        publicSeed: 953,
        roleSeed: 813,
      }
    ),
    phase,
  }
}

test('only an informed ally at risk requests an Illusionist redirect in the Inbox', () => {
  const ordinary = season()
  const [ally, otherAlly, nextVictim] = cast
  const run = {
    ...ordinary,
    day: 3,
    options: { ...ordinary.options, castleRoles: true },
    lastTable: {
      banishedId: cast[10].id,
      blind: false,
      tally: {},
      tiedByDraw: false,
      campaigns: [ally, otherAlly].map(({ id: speakerId }) => ({
        speakerId,
        targetId: nextVictim.id,
        tone: 'careful',
        basis: 'impression',
      })),
    },
    private: {
      ...ordinary.private,
      betrayers: [cast[3].id, cast[4].id, cast[10].id],
      nightShieldIds: [],
      castleRoles: [
        { guestId: human.id, roleId: 'illusionist', status: 'ready' },
        { guestId: cast[5].id, roleId: 'doctor', status: 'ready' },
        { guestId: cast[6].id, roleId: 'mayor', status: 'ready' },
      ],
    },
    social: [ally, otherAlly].map(({ id: actorId }) => ({
      day: 2,
      actorId,
      recipientId: human.id,
      kind: 'alliance',
      accepted: true,
    })),
  }
  const roleRequests = (current) =>
    getIncomingInteractions(current).filter(({ kind }) => kind === 'castle-role-request')
  assert.deepEqual(roleRequests(run), [])

  const disclosure = ({ id: recipientId }) => ({
    day: 2,
    actorId: human.id,
    recipientId,
    kind: 'reveal-castle-role',
    disclosedRole: 'illusionist',
  })
  const informed = { ...run, social: [...run.social, disclosure(ally), disclosure(otherAlly)] }
  const shielded = {
    ...informed,
    private: { ...informed.private, nightShieldIds: [ally.id, otherAlly.id] },
  }
  assert.deepEqual(roleRequests(shielded), [])
  assert.deepEqual(roleRequests({ ...informed, phase: 'round-table' }), [])
  assert.equal(roleRequests(informed).length, 1)
  const [request] = roleRequests(informed)
  assert.equal(request.speaker.id, ally.id)
  assert.equal(request.required, undefined)
  assert.equal(request.id, `3:castle-role-request:${ally.id}:illusionist-redirect`)
  assert.match(request.text, /redirect/)
  assert.equal(
    respondToIncomingInteraction(informed, commandToken(run), request.id, 'agree'),
    informed
  )

  const promised = respondToIncomingInteraction(
    informed,
    commandToken(informed),
    request.id,
    'engage'
  )
  assert.equal(promised.revision, informed.revision + 1)
  assert.deepEqual(promised.private, informed.private)
  assert.deepEqual(promised.social.at(-1), {
    day: 3,
    actorId: human.id,
    recipientId: ally.id,
    kind: 'castle-role-strategy',
    roleStrategyId: 'illusionist-redirect',
    roleStrategyJudgment: {
      reaction: 'question',
      reason: 'exposed',
      subjectId: ally.id,
      voice: 'careful',
    },
    roleStrategyReply: 'promise',
    suspectId: ally.id,
  })
  assert.equal(
    respondToIncomingInteraction(promised, commandToken(promised), request.id, 'dismiss'),
    promised
  )
  const history = roleRequests(promised)
  assert.equal(history.length, 1)
  assert.equal(history[0].response, 'engage')
  assert.equal(history[0].text, request.text)
  assert.equal(history[0].roleRequestReply, 'promise')

  const storage = {
    results: new Map(),
    setItem(key, value) {
      this.results.set(key, value)
    },
    getItem(key) {
      return this.results.get(key) ?? null
    },
  }
  saveRun(storage, 'profile', promised)
  const restored = restoreRun(storage, 'profile')
  assert.equal(restored.status, 'ready')
  assert.deepEqual(roleRequests(restored.run), history)
})

test('an accepted confidence updates private rapport without using a move or allowing duplicate replies', () => {
  const run = season()
  const [encounter] = getIncomingInteractions(run)
  assert.equal(encounter.kind, 'confidence')
  const next = respondToIncomingInteraction(run, commandToken(run), encounter.id, 'engage')
  assert.deepEqual(getSocialView(next, run.humanId), [
    {
      day: 1,
      actorId: encounter.speaker.id,
      recipientId: run.humanId,
      kind: 'rapport',
    },
  ])
  assert.deepEqual(socialWalletFor(next, run.humanId), socialWalletFor(run, run.humanId))
  assert.deepEqual(getIncomingInteractions(next), [{ ...encounter, response: 'engage' }])
  assert.equal(respondToIncomingInteraction(next, commandToken(next), encounter.id, 'engage'), next)
  assert.equal(respondToIncomingInteraction(next, commandToken(run), encounter.id, 'dismiss'), next)
})

test('private Inbox approaches and replies stay closed throughout the Round Table', () => {
  const run = season('round-table')
  assert.deepEqual(getIncomingInteractions(run), [])
  const formerId = '1:round-table:1'
  assert.equal(respondToIncomingInteraction(run, commandToken(run), formerId, 'engage'), run)

  const closed = recordTableSway(run, commandToken(run), null)
  assert.deepEqual(getIncomingInteractions(closed), [])
  assert.equal(
    respondToIncomingInteraction(closed, commandToken(closed), formerId, 'engage'),
    closed
  )
})

test('private approaches recognize fellow Betrayers only after the human meets them', () => {
  const ordinary = season()
  const [approach] = getIncomingInteractions(ordinary)
  const { id: contactId } = approach.speaker
  const supportId = ordinary.seats.find(({ id }) => id !== human.id && id !== contactId).id
  const run = {
    ...ordinary,
    private: { ...ordinary.private, betrayers: [human.id, contactId, supportId] },
  }
  assert.deepEqual(getIncomingInteractions(run), [approach])

  const attended = rememberHumanConclave({ ...run, phase: 'night' })
  const met = { ...attended, phase: 'social' }
  const [privateApproach] = getIncomingInteractions(met)
  assert.equal(privateApproach.id, approach.id)
  assert.equal(privateApproach.kind, approach.kind)
  assert.match(privateApproach.text, /know about us|close to our names/)

  for (const hidden of [contactId, human.id]) {
    const concealed = { ...met, private: { ...met.private, hiddenBetrayerIds: [hidden] } }
    assert.deepEqual(getIncomingInteractions(concealed), [approach])
  }
})

test('a known Betrayer talks strategy before the Table without changing the public castle glance', () => {
  const ordinary = season('shield-deals')
  const contactId = cast[0].id
  const run = {
    ...ordinary,
    day: 2,
    castleMoments: [{ day: 2, scene: 'end-of-the-bench', contactId }],
    private: { ...ordinary.private, betrayers: [human.id, contactId, cast[1].id] },
  }
  const talk = getIncomingInteractions(run).find(({ kind }) => kind === 'castle-moment')
  assert.match(talk.text, /easier to say what I meant/)
  const attended = rememberHumanConclave({ ...run, phase: 'night' })
  const met = { ...attended, phase: 'shield-deals' }
  const privateTalk = getIncomingInteractions(met).find(({ kind }) => kind === 'castle-moment')
  assert.match(privateTalk.text, /compare plans before the bell/)
  assert.equal(privateTalk.title, talk.title)
  assert.deepEqual(privateTalk.castleMoment.options, talk.castleMoment.options)
  assert.equal(castleGlance(met), castleGlance(run))
})

test('incoming encounters survive a save and never depend on undisclosed roles or Night Shields', () => {
  const run = season('social', 'tv')
  const encounters = getIncomingInteractions(run)
  const otherRoles = {
    ...run,
    private: {
      ...run.private,
      betrayers: run.seats.slice(1, 4).map(({ id }) => id),
      hiddenBetrayerIds: [run.seats[1].id],
      nightShieldIds: [run.seats[1].id],
    },
  }
  assert.deepEqual(getIncomingInteractions(otherRoles), encounters)
  assert.equal(encounters.length, 2)
  const next = respondToIncomingInteraction(run, commandToken(run), encounters[0].id, 'dismiss')
  assert.equal(next.social, run.social)
  const storage = {
    data: new Map(),
    getItem(key) {
      return this.data.get(key) ?? null
    },
    setItem(key, value) {
      this.data.set(key, value)
    },
  }
  saveRun(storage, 'profile', next)
  const restored = restoreRun(storage, 'profile')
  assert.equal(restored.status, 'ready')
  assert.deepEqual(getIncomingInteractions(restored.run), [
    { ...encounters[0], response: 'dismiss' },
    encounters[1],
  ])
})
