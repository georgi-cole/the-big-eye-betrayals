import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildIntelConnections } from '../src/betrayals/intelConnections.ts'
import { investigationFor } from '../src/betrayals/investigationRecords.ts'
import { pulseView } from '../src/betrayals/pulseView.ts'
import { startRun } from '../src/betrayals/run.ts'

const player = { id: 'human', name: 'Georgi' }
const cast = Array.from({ length: 24 }, (_, i) => ({ id: `guest-${i}`, name: `Guest ${i}` }))

function season() {
  const run = startRun(
    player,
    cast,
    { realityMode: 'off' },
    {
      id: 'intel-connections',
      roleSeed: 11,
      publicSeed: 5,
    }
  )
  return { ...run, day: 3, phase: 'social' }
}

const defense = { day: 2, behavior: 'defended', topicId: 'guest-1' }
const first = {
  id: 'intel:1',
  day: 2,
  guestId: 'guest-0',
  access: 'hearsay',
  method: 'ask',
  speakerId: 'guest-2',
  sourceId: 'guest-4',
  claim: defense,
}
const second = { ...first, id: 'intel:2', speakerId: 'guest-3' }
const facts = {
  day: 3,
  humanId: player.id,
  accounts: [],
  votes: [],
  agreements: [],
  publicDefenses: [],
}

test('sources are evaluated using disclosed links and uncertainty', () => {
  const shared = buildIntelConnections({ ...facts, accounts: [first, second] })
  assert.equal(shared[0].kind, 'shared-source')
  assert.deepEqual(shared[0].reportIds, [first.id, second.id])

  const unresolved = { ...second, sourceId: undefined }
  const unknown = buildIntelConnections({ ...facts, accounts: [first, unresolved] })
  assert.deepEqual(unknown[0].followUp, { kind: 'source', reportId: second.id })

  const denial = { ...second, access: 'statement', claim: { ...defense, denies: true } }
  assert.equal(buildIntelConnections({ ...facts, accounts: [first, denial] })[0].kind, 'conflict')
  assert.deepEqual(buildIntelConnections({ ...facts, day: 5, accounts: [first, second] }), [])
  assert.deepEqual(
    buildIntelConnections({
      ...facts,
      accounts: [
        { ...first, sourceId: undefined },
        { ...unresolved, speakerId: first.speakerId },
      ],
    }),
    []
  )
})

test('links a known defense and a changed promise only to an archived vote', () => {
  const votes = [{ day: 2, ballots: [{ voterId: 'guest-0', targetId: 'guest-1' }] }]
  const agreement = { day: 2, guestId: 'guest-0', targetId: 'guest-5', changed: true }
  const report = { ...first, access: 'observed', method: 'observe' }
  const input = { ...facts, votes, accounts: [report], agreements: [agreement] }
  const cards = buildIntelConnections(input)
  assert.deepEqual(
    cards.map(({ kind }) => kind),
    ['changed-agreement', 'changed-position']
  )
  assert.deepEqual(cards[1].followUp, { kind: 'confront', reportId: report.id })
  assert.deepEqual(buildIntelConnections({ ...input, votes: [] }), [])
  assert.deepEqual(buildIntelConnections({ ...input, accounts: [first], agreements: [] }), [])
  assert.deepEqual(
    buildIntelConnections({
      ...facts,
      votes,
      agreements: [{ ...agreement, changed: false }],
    }),
    []
  )
})

test('hidden roles, offers, and ballots do not change the read while own disclosed role adjusts framing', () => {
  const base = season()
  const votes = [
    {
      day: 2,
      ballots: [
        { voterId: 'guest-0', targetId: player.id },
        { voterId: 'guest-1', targetId: player.id },
      ],
    },
  ]
  const visible = {
    ...base,
    private: { ...base.private, betrayers: ['guest-1', 'guest-2'] },
    investigation: { ...investigationFor(base), reports: [first, second], votes },
  }
  const view = pulseView(visible)
  const hidden = {
    ...visible,
    private: {
      ...visible.private,
      betrayers: ['guest-3', 'guest-4'],
      hiddenBetrayerIds: ['guest-4'],
      humanConclaveGuestIds: ['guest-3'],
      nightShieldIds: ['guest-7'],
      pendingTable: { blind: true, revealedBallots: [{ voterId: 'guest-8', targetId: player.id }] },
    },
    lastTable: {
      blind: true,
      revealedBallots: [{ voterId: 'guest-9', targetId: player.id }],
      defenses: [{ speakerId: 'guest-0', targetId: player.id }],
    },
    investigation: {
      ...visible.investigation,
      reports: [{ ...first, incidentId: 'secret-incident' }, second],
    },
  }
  assert.deepEqual(pulseView(hidden), view)
  assert.equal(view.connections[0].kind, 'public-pressure')
  assert.equal(view.coverFocus, false)

  const known = {
    ...hidden,
    private: { ...hidden.private, betrayers: [player.id, 'guest-4'] },
  }
  const covert = pulseView(known)
  assert.equal(covert.coverFocus, true)
  assert.deepEqual(covert.connections, view.connections)
  assert.equal(pulseView({ ...known, phase: 'role-reveal' }).coverFocus, false)
  assert.equal(
    pulseView({
      ...known,
      private: {
        ...known.private,
        castleRoles: [{ guestId: player.id, roleId: 'secret-betrayer' }],
        hiddenBetrayerIds: [player.id],
      },
    }).coverFocus,
    false
  )
})
