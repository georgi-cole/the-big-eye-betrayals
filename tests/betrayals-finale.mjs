import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  acknowledgeRole,
  advancePreparation,
  commandToken,
  startRun,
} from '../src/betrayals/run.ts'
import { fireBallots, resolveEndVote } from '../src/betrayals/settlement.ts'
import { fireRulesFor } from '../src/betrayals/fireRules.ts'
import { resolveChallenge } from '../src/betrayals/challenges.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import { awardPublicShield } from '../src/betrayals/publicShield.ts'
import { applySocialMove, getSocialView } from '../src/betrayals/social.ts'
import { recordSocialWallet, socialWalletFor } from '../src/betrayals/socialResources.ts'
import { revealTable, tableTargets } from '../src/betrayals/table.ts'

function createRun() {
  const run = startRun(
    { id: 'human', name: 'Human' },
    Array.from({ length: 24 }, (_, i) => ({ id: 'ai-' + i, name: 'Player ' + i })),
    { publicMode: true, realityMode: 'tv' },
    { id: 'endgame', roleSeed: 133, publicSeed: 1142 }
  )
  const dawn = acknowledgeRole(run, commandToken(run))
  return advancePreparation(dawn, commandToken(dawn))
}

test('private social activity has a budget and accepted deals require rapport', () => {
  let run = createRun()
  const [actor, peer, suspect, bystander] = run.seats
  run = { ...run, socialWallets: recordSocialWallet(run, actor.id, { influence: 50, info: 100 }) }
  const rapport = { actorId: actor.id, recipientId: peer.id, kind: 'rapport' }
  const deal = { ...rapport, kind: 'vote-plan', suspectId: suspect.id }
  run = applySocialMove(run, commandToken(run), deal)
  assert.equal(getSocialView(run, peer.id)[0].accepted, false)
  run = applySocialMove(run, commandToken(run), rapport)
  run = applySocialMove(run, commandToken(run), deal)
  assert.equal(getSocialView(run, peer.id)[2].accepted, true)
  assert.deepEqual(getSocialView(run, bystander.id), [])
  assert.equal(socialWalletFor(run, actor.id).energy, 0)
  assert.strictEqual(applySocialMove(run, commandToken(run), deal), run)
})

test('full immunity and yesterday’s Public Shield both advance the award down the approval ranking', () => {
  const base = createRun()
  const [immune, priorWinner, nextWinner, other] = base.seats
  const run = {
    ...base,
    day: 2,
    phase: 'round-table',
    immunityId: immune.id,
    publicShield: { id: priorWinner.id, day: 1 },
  }
  const settled = awardPublicShield(run, commandToken(run), {
    [immune.id]: 100,
    [priorWinner.id]: 99,
    [nextWinner.id]: 98,
  })
  assert.equal(settled.publicShield.id, nextWinner.id)
  assert.ok(!tableTargets(settled, other.id).includes(nextWinner.id))
  assert.ok(tableTargets(settled, nextWinner.id).includes(other.id))
  assert.strictEqual(awardPublicShield(settled, commandToken(settled), {}), settled)
})

test('one banish vote continues and a unanimous mixed finish pays only the surviving Betrayers', () => {
  const base = createRun()
  const betrayers = base.private.betrayers.slice(0, 2)
  const loyals = base.seats.filter(({ id }) => !base.private.betrayers.includes(id)).slice(0, 2)
  const active = [...betrayers, ...loyals.map(({ id }) => id)]
  const endgame = {
    ...base,
    phase: 'end-vote',
    pot: 1451,
    seats: base.seats.map((seat) =>
      active.includes(seat.id) ? seat : { ...seat, exit: { cause: 'banished', day: 1 } }
    ),
  }
  const token = commandToken(endgame)
  const votes = active.map((voterId) => ({ voterId, choice: 'end' }))
  const continued = resolveEndVote(endgame, token, [
    { ...votes[0], choice: 'banish' },
    ...votes.slice(1),
  ])
  assert.equal(continued.phase, 'final-banishment')
  const settled = resolveEndVote(endgame, token, votes)
  assert.equal(settled.result.winningRole, 'betrayer')
  assert.deepEqual(new Set(Object.keys(settled.result.payouts)), new Set(betrayers))
  assert.equal(
    Object.values(settled.result.payouts).reduce((sum, payout) => sum + payout, 0),
    1451
  )
  assert.strictEqual(resolveEndVote(settled, token, votes), settled)
})

function finaleWithActive(base, active) {
  return {
    ...base,
    phase: 'end-vote',
    pot: 1451,
    seats: base.seats.map((seat) =>
      active.includes(seat.id) ? seat : { ...seat, exit: { cause: 'banished', day: 1 } }
    ),
  }
}

function roundTrip(run) {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
  saveRun(storage, 'test', run)
  const restored = restoreRun(storage, 'test')
  assert.equal(restored.status, 'ready')
  return restored.run
}

test('Betrayers alone share, steal, or burn the full pot in one final pour', () => {
  const base = createRun()
  const betrayers = base.private.betrayers.slice(0, 3)
  const final = finaleWithActive(base, betrayers)
  assert.equal(fireRulesFor(final), 'betrayers-only')
  for (const [fuel, expected, role] of [
    [[], betrayers, 'betrayer'],
    [[betrayers[0]], [betrayers[0]], 'betrayer'],
    [betrayers.slice(0, 2), betrayers.slice(0, 2), 'betrayer'],
    [betrayers, [], 'none'],
  ]) {
    const votes = betrayers.map((voterId) => ({
      voterId,
      choice: fuel.includes(voterId) ? 'banish' : 'end',
    }))
    const result = roundTrip(resolveEndVote(final, commandToken(final), votes))
    assert.equal(result.phase, 'settled')
    assert.equal(result.result.reason, 'betrayers-only')
    assert.equal(result.result.winningRole, role)
    assert.deepEqual(new Set(Object.keys(result.result.payouts)), new Set(expected))
    assert.equal(
      Object.values(result.result.payouts).reduce((a, b) => a + b, 0),
      expected.length ? final.pot : 0
    )
    assert.strictEqual(resolveEndVote(result, commandToken(final), votes), result)
  }
})

test('the last blind vote can leave two Betrayers who still get to make their final pours', () => {
  const base = createRun()
  const pair = base.private.betrayers.slice(0, 2)
  const loyal = base.seats.find(({ id }) => !base.private.betrayers.includes(id))
  const final = finaleWithActive(base, [...pair, loyal.id])
  const vote = {
    ...final,
    phase: 'table-reveal',
    private: {
      ...final.private,
      pendingTable: {
        banishedId: loyal.id,
        blind: true,
        tally: { [loyal.id]: 2 },
        tiedByDraw: false,
      },
    },
  }
  const fire = revealTable(vote, commandToken(vote))
  assert.equal(fire.phase, 'end-vote')
  assert.equal(fire.seats.find(({ id }) => id === loyal.id).exit.revealedRole, undefined)
  const votes = pair.map((voterId) => ({ voterId, choice: 'banish' }))
  const same = resolveEndVote(fire, commandToken(fire), [votes[0], votes[0]])
  assert.strictEqual(same, fire)
  const settled = roundTrip(resolveEndVote(fire, commandToken(fire), votes))
  assert.deepEqual(settled.result, { reason: 'betrayers-only', winningRole: 'none', payouts: {} })
})

test('a Loyal sweep ranks five for the fire and awards a share to every surviving Loyal', () => {
  const base = createRun()
  const traitor = base.private.betrayers[0]
  const loyals = base.seats.filter(({ id }) => !base.private.betrayers.includes(id)).slice(0, 8)
  const final = finaleWithActive(base, [traitor, ...loyals.map(({ id }) => id)])
  const vote = {
    ...final,
    phase: 'table-reveal',
    private: {
      ...final.private,
      pendingTable: {
        banishedId: traitor,
        blind: false,
        tally: { [traitor]: 8 },
        tiedByDraw: false,
      },
    },
  }
  const sweep = roundTrip(revealTable(vote, commandToken(vote)))
  assert.equal(sweep.phase, 'final-challenge')
  assert.equal(sweep.result, undefined)
  const ranked = roundTrip(
    resolveChallenge(
      sweep,
      commandToken(sweep),
      loyals.map(({ id }, index) => ({
        contestantId: id,
        score: 100 - index,
        potContribution: 0.5,
      }))
    )
  )
  assert.equal(ranked.pot, final.pot + 1000)
  assert.deepEqual(
    ranked.loyalSweep.finalists,
    loyals.slice(0, 5).map(({ id }) => id)
  )
  const votes = fireBallots(ranked, 'banish')
  assert.ok(votes.every(({ choice }) => choice === 'end'))
  assert.equal(votes.length, 5)
  const settled = roundTrip(resolveEndVote(ranked, commandToken(ranked), votes))
  assert.equal(settled.result.winningRole, 'loyal')
  assert.deepEqual(
    new Set(Object.keys(settled.result.payouts)),
    new Set(loyals.map(({ id }) => id))
  )
  assert.equal(
    Object.values(settled.result.payouts).reduce((a, b) => a + b, 0),
    ranked.pot
  )
})
