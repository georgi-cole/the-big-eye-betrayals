import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startRun } from '../src/betrayals/run.ts'
import { buildTableBallots } from '../src/betrayals/table.ts'

const cast = [
  'kaia',
  'rae',
  'lux',
  'finn',
  'mimi',
  'remy',
  'kai',
  'aria',
  'zed',
  'jax',
  'ivy',
  'kian',
  'vee',
  'dex',
  'blue',
  'noa',
  'ash',
  'bea',
  'nico',
  'quinn',
  'nova',
  'echo',
  'sol',
  'rune',
  'rey',
].map((id) => ({ id, name: id }))

function openingTable(seed) {
  const [human, ...guests] = cast
  const run = startRun(
    human,
    guests,
    { realityMode: 'tv' },
    { id: 'voting', roleSeed: seed * 13, publicSeed: seed }
  )
  return { ...run, phase: 'round-table' }
}

const firstCase = { targetId: 'rae', speakerId: 'finn', tone: 'careful', basis: 'impression' }
const secondCase = { ...firstCase, speakerId: 'mimi' }
const seeds = Array.from({ length: 80 }, (_, index) => index + 1)

const votesFor = (ballots, id) => ballots.filter(({ targetId }) => targetId === id).length
const votedFor = (ballots, voter) => ballots.find(({ voterId }) => voterId === voter)?.targetId

test('opening ballots usually cluster around a few names while still giving competing cases a chance', () => {
  let spread = 0
  let outrightMajorities = 0
  for (const seed of seeds) {
    const run = openingTable(seed)
    const ballots = buildTableBallots(run, 'lux')
    const accused = new Set(ballots.map(({ targetId }) => targetId))
    const leader = Math.max(...[...accused].map((id) => votesFor(ballots, id)))
    if (leader <= 3) spread++
    if (leader > ballots.length / 2) outrightMajorities++
  }
  assert.ok(spread < seeds.length / 10)
  assert.ok(outrightMajorities < seeds.length / 5)
})

test('independent Round Table cases gain traction while repeated claims and sealed votes stay separate', () => {
  let supportAfterOneCase = 0
  let supportAfterTwoCases = 0
  for (const seed of seeds) {
    const run = openingTable(seed)
    const one = buildTableBallots({ ...run, tableArguments: [firstCase] }, 'lux')
    const repeated = buildTableBallots({ ...run, tableArguments: [firstCase, firstCase] }, 'lux')
    const twoCases = { ...run, tableArguments: [firstCase, secondCase] }
    const two = buildTableBallots(twoCases, 'lux')
    const changedHumanVote = buildTableBallots(twoCases, 'rae')
    assert.deepEqual(one, repeated)
    assert.deepEqual(
      two.filter(({ voterId }) => voterId !== run.humanId),
      changedHumanVote.filter(({ voterId }) => voterId !== run.humanId)
    )
    supportAfterOneCase += votesFor(one, 'rae')
    supportAfterTwoCases += votesFor(two, 'rae')
  }
  assert.ok(supportAfterTwoCases > supportAfterOneCase)
  assert.ok(supportAfterTwoCases < seeds.length * cast.length * 0.6)
})

test('an ally or pressure to survive can move a vote toward a viable candidate', () => {
  let unaligned = 0
  let allied = 0
  let safe = 0
  let threatened = 0
  for (const seed of seeds) {
    const run = openingTable(seed)
    const castsVoteForRae = (tableArguments, social = []) =>
      votedFor(buildTableBallots({ ...run, tableArguments, social }, 'lux'), 'remy') === 'rae'
    const alliance = {
      actorId: 'finn',
      recipientId: 'remy',
      day: 1,
      kind: 'alliance',
      accepted: true,
    }
    const threat = { ...firstCase, targetId: 'remy', speakerId: 'kai', tone: 'forceful' }
    unaligned += Number(castsVoteForRae([firstCase]))
    allied += Number(castsVoteForRae([firstCase], [alliance]))
    safe += Number(castsVoteForRae([firstCase, secondCase]))
    threatened += Number(castsVoteForRae([firstCase, secondCase, threat]))
  }
  assert.ok(allied > unaligned)
  assert.ok(threatened > safe)
})
