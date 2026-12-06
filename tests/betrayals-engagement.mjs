import assert from 'node:assert/strict'
import test from 'node:test'
import { challengeContestantIds, resolveChallenge } from '../src/betrayals/challenges.ts'
import { engagementRead, recordEngagement } from '../src/betrayals/engagement.ts'
import { settleOptionalContacts } from '../src/betrayals/incoming.ts'
import { commandToken, startRun } from '../src/betrayals/run.ts'

const player = { id: 'you', name: 'You' }
const cast = Array.from({ length: 24 }, (_, i) => ({ id: 'guest-' + i, name: 'Guest ' + i }))
const started = startRun(
  player,
  cast,
  { realityMode: 'off' },
  {
    id: 'engagement-tests',
    publicSeed: 11,
    roleSeed: 83,
  }
)

function scores(run) {
  return challengeContestantIds(run).map((contestantId, index) => ({
    contestantId,
    score: index,
    potContribution: 0.4,
    forfeited: contestantId === player.id,
  }))
}

test('only an explicit and observable forfeit leaves a public social observation', () => {
  const immunity = { ...started, phase: 'immunity' }
  assert.equal(
    resolveChallenge(immunity, commandToken(immunity), scores(immunity)).engagement,
    undefined
  )
  const resolved = resolveChallenge(
    immunity,
    commandToken(immunity),
    scores(immunity),
    'freefall',
    false,
    undefined,
    true
  )
  assert.deepEqual(resolved.engagement, [
    { source: 'challenge:1:immunity', day: 1, kind: 'forfeited' },
  ])
  assert.equal(resolveChallenge(resolved, commandToken(immunity), scores(immunity)), resolved)

  const safety = { ...resolved, phase: 'safety' }
  assert.deepEqual(
    resolveChallenge(
      safety,
      commandToken(safety),
      scores(safety),
      'freefall',
      false,
      undefined,
      true
    ).engagement,
    resolved.engagement
  )
})

test('only the guest who missed their contact can react and they can change their mind', () => {
  const observer = started.seats[1].id
  const other = started.seats[2].id
  const run = recordEngagement({ ...started, day: 3 }, [
    { source: '1:invite', day: 1, guestId: observer, kind: 'passed' },
    { source: '2:invite', day: 2, guestId: observer, kind: 'passed' },
  ])
  const seeds = Array.from({ length: 80 }, (_, publicSeed) => ({ ...run, publicSeed }))
  const curious = seeds.filter((sample) => engagementRead(sample, observer))
  assert(curious.length > 10 && curious.length < seeds.length)
  assert(curious.every((sample) => engagementRead(sample, observer).pressure <= 0.13))
  assert(seeds.every((sample) => engagementRead(sample, other) === undefined))
  const recovered = recordEngagement(curious[0], [
    { source: '3:reply', day: 3, guestId: observer, kind: 'talked' },
  ])
  assert.equal(engagementRead(recovered, observer), undefined)
  assert.equal(engagementRead({ ...curious[0], day: 6 }, observer), undefined)
})

test('ending an optional contact phase records each opportunity once', () => {
  const run = { ...started, phase: 'social' }
  const once = settleOptionalContacts(run)
  assert(once.engagement?.length > 0)
  assert.deepEqual(settleOptionalContacts(once).engagement, once.engagement)
})
