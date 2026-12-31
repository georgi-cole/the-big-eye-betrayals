import assert from 'node:assert/strict'
import { test } from 'node:test'
import { commandToken, startRun } from '../src/betrayals/run.ts'
import { resolveChallenge, challengeContestantIds } from '../src/betrayals/challenges.ts'
import { fireRulesFor, validFinaleHistory } from '../src/betrayals/fireRules.ts'
import { fireBallots, intendsToEnd, resolveEndVote } from '../src/betrayals/settlement.ts'
import { canRecordFinalePosition, recordFinalePosition } from '../src/betrayals/dayFlow.ts'
import { revealTable } from '../src/betrayals/table.ts'
import { canConvertCastleGuest } from '../src/betrayals/conversionRules.ts'
import {
  recruitmentFor,
  resolveRecruitment,
  requiredRecruiterId,
} from '../src/betrayals/recruitment.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'

function season() {
  const run = startRun(
    { id: 'human', name: 'Human' },
    Array.from({ length: 24 }, (_, i) => ({ id: 'ai-' + i, name: 'Player ' + i })),
    { realityMode: 'tv' },
    { id: 'balanced-endgame', roleSeed: 133, publicSeed: 1142, ruleset: 'balanced-v2' }
  )
  // Explicit known allegiance layout so tests have a predictable mixed finale.
  return {
    ...run,
    day: 8,
    dayFlow: { day: 8 },
    private: { ...run.private, betrayers: run.seats.slice(0, 3).map(({ id }) => id) },
  }
}

function active(run, ids, phase) {
  return {
    ...run,
    phase,
    seats: run.seats.map((seat) =>
      ids.includes(seat.id) ? seat : { ...seat, exit: { cause: 'banished', day: run.day - 1 } }
    ),
  }
}

function finalChallenge(run) {
  return resolveChallenge(
    run,
    commandToken(run),
    challengeContestantIds(run).map((id, index) => ({
      contestantId: id,
      score: 100 - index,
      potContribution: 0.5,
    }))
  )
}

function banish(run, id, blind = true) {
  const vote = {
    ...run,
    phase: 'table-reveal',
    private: {
      ...run.private,
      pendingTable: { banishedId: id, blind, tally: { [id]: 3 }, tiedByDraw: false },
    },
  }
  return revealTable(vote, commandToken(vote))
}

function roundTrip(run) {
  let payload
  const storage = {
    getItem: () => payload,
    setItem: (_key, value) => (payload = value),
  }
  saveRun(storage, 'test', run)
  const restored = restoreRun(storage, 'test')
  assert.equal(restored.status, 'ready')
  return restored.run
}

test('mixed Final Five starts with a mandatory blind ballot, not a losing vote to end', () => {
  const run = season()
  const b = run.private.betrayers[0]
  const finalists = [b, ...run.seats.slice(3, 7).map(({ id }) => id)]
  const five = active(run, finalists, 'final-challenge')
  const first = roundTrip(finalChallenge(five))
  assert.equal(first.phase, 'final-banishment')
  const injected = { ...first, phase: 'end-vote' }
  assert.equal(validFinaleHistory(injected), false)
  assert.strictEqual(
    resolveEndVote(injected, commandToken(injected), fireBallots(injected, 'end')),
    injected
  )
  const four = roundTrip(banish(first, b))
  assert.equal(four.phase, 'end-vote')
  assert.equal(four.loyalSweep, undefined)
  assert.deepEqual(four.finalBanishments, [b])
  assert.equal(four.seats.find(({ id }) => id === b).exit.revealedRole, undefined)
  assert.equal(fireRulesFor(four), 'standard')
  const votes = fireBallots(four, 'end').map((vote) => ({ ...vote, choice: 'end' }))
  const settled = roundTrip(resolveEndVote(four, commandToken(four), votes))
  assert.equal(settled.result.winningRole, 'loyal')
  assert.deepEqual(settled.fireRounds[0].votes, votes)
})

test('final statements can be made once per blind ballot or fire round and reset at the next exile', () => {
  const run = season()
  const finalists = [run.humanId, ...run.seats.slice(3, 7).map(({ id }) => id)]
  const first = finalChallenge(active(run, finalists, 'final-challenge'))
  const named = finalists[1]
  assert.equal(canRecordFinalePosition(first), true)
  const spoken = recordFinalePosition(first, commandToken(first), named, 'trust')
  assert.equal(spoken.dayFlow.finale.guestId, named)
  assert.strictEqual(recordFinalePosition(spoken, commandToken(spoken), named, 'doubt'), spoken)
  const four = roundTrip(banish(spoken, finalists[4]))
  assert.equal(four.dayFlow.finale, undefined)
  assert.equal(canRecordFinalePosition(four), true)
  const challenged = recordFinalePosition(four, commandToken(four), named, 'doubt')
  assert.equal(challenged.dayFlow.finale.stance, 'doubt')
  const next = resolveEndVote(
    challenged,
    commandToken(challenged),
    fireBallots(challenged, 'banish')
  )
  assert.equal(next.phase, 'final-banishment')
  assert.deepEqual(next.fireRounds[0].remainingIds, finalists.slice(0, 4))
  assert.equal(canRecordFinalePosition(next), false)
  const three = roundTrip(banish(next, named))
  assert.equal(canRecordFinalePosition(three), true)
  assert.equal(three.fireRounds.length, 1)
  assert.equal(validFinaleHistory(three), true)
  assert.equal(
    validFinaleHistory({ ...three, fireRounds: [{ remainingIds: [named], votes: [] }] }),
    false
  )
})

test('only Betrayers preserve the share, steal or burn ceremony', () => {
  const run = season()
  const three = active(run, run.private.betrayers, 'end-vote')
  assert.equal(fireRulesFor(three), 'betrayers-only')
  const votes = three.private.betrayers.map((voterId) => ({ voterId, choice: 'banish' }))
  assert.equal(resolveEndVote(three, commandToken(three), votes).result.winningRole, 'none')
  const share = votes.map((vote) => ({ ...vote, choice: 'end' }))
  assert.equal(resolveEndVote(three, commandToken(three), share).result.winningRole, 'betrayer')
})

test('a publicly won sweep ends after one confirmation and awards every survivor without false fire votes', () => {
  const run = season()
  const ids = run.seats.slice(3, 12).map(({ id }) => id)
  const sweep = { ...active(run, ids, 'final-challenge'), loyalSweep: {} }
  const done = roundTrip(finalChallenge(sweep))
  assert.equal(done.phase, 'end-vote')
  const settled = roundTrip(resolveEndVote(done, commandToken(done), fireBallots(done, 'end')))
  assert.equal(settled.result.reason, 'last-betrayer')
  assert.equal(settled.fireVotes, undefined)
  assert.equal(settled.fireRounds, undefined)
  assert.deepEqual(new Set(Object.keys(settled.result.payouts)), new Set(ids))
})

test('one extra conversion, early single-Betrayer ultimatum and no replacements at nine', () => {
  const run = season()
  const [sole] = run.private.betrayers
  const loyals = run.seats.slice(3, 14).map(({ id }) => id)
  const early = active(run, [sole, ...loyals], 'night')
  assert.equal(canConvertCastleGuest(early), true)
  assert.equal(requiredRecruiterId(early), sole)
  assert.equal(recruitmentFor(early, sole).offerKind, 'ultimatum')
  const two = active(run, [...run.private.betrayers.slice(0, 2), ...loyals], 'night')
  assert.equal(requiredRecruiterId(two), undefined)
  assert.equal(recruitmentFor(two, sole), undefined)
  const late = active(run, [sole, ...loyals.slice(0, 8)], 'night')
  assert.equal(canConvertCastleGuest(late), false)
  assert.equal(recruitmentFor(late, sole), undefined)
  // Previous converted guest is already out, but the shared historical conversion cap is spent.
  const convertedOut = loyals.at(-1)
  const capped = active(
    {
      ...early,
      private: { ...early.private, betrayers: [...run.private.betrayers, convertedOut] },
    },
    [sole, ...loyals.slice(0, -1)],
    'night'
  )
  assert.equal(canConvertCastleGuest(capped), false)
  assert.equal(requiredRecruiterId(capped), undefined)
  assert.strictEqual(resolveRecruitment(capped, commandToken(capped), loyals[0]), capped)
})

test('Loyal finale judgment is deterministic and ignores hidden rival role changes', () => {
  const run = season()
  const voter = run.seats[3].id
  const finalists = [voter, ...run.seats.slice(0, 3).map(({ id }) => id)]
  const four = active(run, finalists, 'end-vote')
  const hiddenSwap = {
    ...four,
    private: { ...four.private, betrayers: [run.seats[8].id, run.seats[9].id, run.seats[2].id] },
  }
  assert.equal(intendsToEnd(four, voter), intendsToEnd(hiddenSwap, voter))
  assert.equal(
    intendsToEnd(four, voter),
    intendsToEnd({ ...four, revision: four.revision + 99 }, voter)
  )
})
