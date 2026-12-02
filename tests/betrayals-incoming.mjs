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
