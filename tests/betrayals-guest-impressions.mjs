import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  archiveInvestigationVotes,
  investigationFor,
} from '../src/betrayals/investigationRecords.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import { profileForGuest } from '../src/betrayals/pulseView.ts'
import { startRun } from '../src/betrayals/run.ts'

function season() {
  const cast = Array.from({ length: 24 }, (_, index) => ({
    id: `guest-${index}`,
    name: `Guest ${index}`,
  }))
  return startRun(
    { id: 'human', name: 'Player' },
    cast,
    { realityMode: 'tv' },
    {
      id: 'guest-impressions',
      roleSeed: 73,
      publicSeed: 823,
    }
  )
}

function restored(run) {
  const storage = new Map()
  const adapter = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  }
  saveRun(adapter, 'impressions', run)
  const result = restoreRun(adapter, 'impressions')
  assert.equal(result.status, 'ready')
  return result.run
}

function reading(run, guestId, trait) {
  return profileForGuest(run, guestId).metrics.find(({ id }) => id === trait)
}

test('guests have provisional, varied trait bands by dawn of day two on older saves', () => {
  const opening = season()
  const guestId = opening.seats[1].id
  assert.ok(profileForGuest(opening, guestId).metrics.every(({ level }) => level === undefined))
  const dawn = restored({ ...opening, day: 2, phase: 'dawn', investigation: undefined })
  const profiles = dawn.seats.slice(1).map(({ id }) => profileForGuest(dawn, id))
  assert.ok(
    profiles.every(({ metrics }) => metrics.every(({ level }) => [22, 50, 78].includes(level)))
  )
  assert.ok(
    new Set(profiles.map(({ metrics }) => metrics.map(({ level }) => level).join(','))).size > 1
  )
  assert.deepEqual(profileForGuest(restored(dawn), guestId), profileForGuest(dawn, guestId))
  const differentRole = { ...dawn, private: { ...dawn.private, betrayers: [guestId] } }
  assert.deepEqual(
    profileForGuest(differentRole, guestId).metrics,
    profileForGuest(dawn, guestId).metrics
  )
})

test('seen incidents and private conversations with the player change the profile', () => {
  const run = { ...season(), phase: 'social' }
  const [, guest, target] = run.seats
  const claim = { day: 1, mood: 'hurried', behavior: 'lobbied', topicId: target.id }
  const seen = {
    ...run,
    investigation: {
      ...investigationFor(run),
      reports: [
        { id: 'intel:1', day: 1, method: 'observe', access: 'observed', guestId: guest.id, claim },
      ],
    },
    social: [
      {
        day: 1,
        actorId: guest.id,
        recipientId: run.humanId,
        kind: 'vote-plan',
        suspectId: target.id,
        accepted: true,
      },
    ],
  }
  assert.equal(reading(seen, guest.id, 'strategy').value, 'Plans ahead')
  assert.equal(reading(seen, guest.id, 'influence').value, 'Persuasive')
  assert.equal(reading(seen, guest.id, 'composure').value, 'Easily rattled')
  assert.equal(reading(seen, guest.id, 'impulsiveness').value, 'Quick to act')
  const hidden = {
    ...seen,
    investigation: {
      ...seen.investigation,
      reports: [
        {
          ...seen.investigation.reports[0],
          access: 'hearsay',
          method: 'ask',
          speakerId: target.id,
        },
      ],
    },
    social: [{ ...seen.social[0], recipientId: target.id }],
    private: { ...seen.private, betrayers: [guest.id] },
  }
  assert.deepEqual(
    profileForGuest(hidden, guest.id).metrics,
    profileForGuest(run, guest.id).metrics
  )
})

test('public Round Table remarks affect impressions and are retained across days and reloads', () => {
  const dawn = { ...season(), day: 2, phase: 'dawn' }
  const [, { id: guestId }, { id: targetId }] = dawn.seats
  const careful = {
    speakerId: guestId,
    targetId,
    tone: 'careful',
    basis: 'record',
    stance: 'question',
  }
  const open = { ...dawn, phase: 'round-table', tableArguments: [careful] }
  const heated = {
    ...open,
    tableArguments: [{ ...careful, tone: 'forceful', basis: 'impression' }],
  }
  assert.ok(reading(open, guestId, 'composure').level > reading(heated, guestId, 'composure').level)
  assert.ok(reading(open, guestId, 'strategy').level > reading(heated, guestId, 'strategy').level)
  const investigation = archiveInvestigationVotes(open, false, [{ voterId: guestId, targetId }])
  assert.deepEqual(investigation.votes[0].remarks, [
    { speakerId: guestId, tone: 'careful', basis: 'record', stance: 'question' },
  ])
  const next = { ...dawn, day: 3, investigation }
  assert.ok(
    reading(next, guestId, 'strategy').level >=
      reading({ ...dawn, day: 3 }, guestId, 'strategy').level
  )
  assert.deepEqual(profileForGuest(restored(next), guestId), profileForGuest(next, guestId))
  assert.equal(archiveInvestigationVotes(open, true, [{ voterId: guestId, targetId }]), undefined)
})
