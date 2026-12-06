import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BETRAYER_CONFRONTATION_CHOICES,
  confrontationPitchFactor,
  judgeBetrayerReply,
} from '../src/betrayals/betrayerConfrontation.ts'
import { getIncomingInteractions, respondToIncomingInteraction } from '../src/betrayals/incoming.ts'
import { getConclaveView, rememberHumanConclave } from '../src/betrayals/night.ts'
import { relationship } from '../src/betrayals/perception.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import { commandToken, startRun } from '../src/betrayals/run.ts'
import { applySocialMove, hasSocialStrain } from '../src/betrayals/social.ts'
import { chooseTarget, resolutionPerspective } from '../src/betrayals/strategy.ts'
import {
  advanceTableRound,
  listenToTable,
  recordTableExchange,
  resolveTable,
  revealTable,
  tableDiscussion,
} from '../src/betrayals/table.ts'
import { tableObservation } from '../src/betrayals/tableObservations.ts'
import {
  publicTableMemory,
  tableAftermathFor,
  tableRevengeWeight,
} from '../src/betrayals/tableConsequences.ts'

const human = 'human'
const mimi = 'mimi'
const rival = 'guest-1'
const cast = [
  { id: mimi, name: 'Mimi' },
  ...Array.from({ length: 23 }, (_, index) => ({ id: `guest-${index}`, name: `Guest ${index}` })),
]

function atTable() {
  const run = startRun(
    { id: human, name: 'Player' },
    cast,
    { realityMode: 'off' },
    {
      id: 'public-pressure',
      roleSeed: 844,
      publicSeed: 823,
    }
  )
  return {
    ...run,
    phase: 'round-table',
    private: { ...run.private, betrayers: [human, mimi, 'guest-2', 'guest-3'] },
    social: [{ day: 1, actorId: human, recipientId: mimi, kind: 'rapport' }],
  }
}

function reloaded(run) {
  let value
  const storage = {
    getItem: () => value,
    setItem: (_, next) => {
      value = next
    },
  }
  saveRun(storage, 'public-pressure', run)
  const restored = restoreRun(storage, 'public-pressure')
  assert.equal(restored.status, 'ready')
  return restored.run
}

function pressure(run, tone = 'forceful', stance) {
  return recordTableExchange(run, commandToken(run), { targetId: mimi, tone, stance })
}

function spareMimi(run) {
  const ballots = run.seats.map(({ id }) => ({
    voterId: id,
    targetId: id === human || id === rival ? mimi : rival,
  }))
  const counted = resolveTable(run, commandToken(run), ballots)
  assert.equal(counted.phase, 'table-reveal')
  assert.deepEqual(counted.social, run.social)
  return revealTable(counted, commandToken(counted))
}

test('hard pressure strains a relationship more than a careful question, and the exposed ballot adds real fallout', () => {
  const run = atTable()
  const question = pressure(run, 'careful', 'question')
  const hard = pressure(run)
  const load = relationship(run.social, mimi, human).bond
  assert.ok(relationship(question.social, mimi, human).bond < load)
  assert.ok(
    relationship(hard.social, mimi, human).bond < relationship(question.social, mimi, human).bond
  )
  assert.deepEqual(pressure(hard), hard)
  const after = reloaded(spareMimi(hard))
  assert.equal(after.seats.find(({ id }) => id === mimi).exit, undefined)
  assert.ok(
    relationship(after.social, mimi, human).bond < relationship(hard.social, mimi, human).bond - 0.1
  )
  assert.equal(hasSocialStrain(after.social, human, mimi), true)
  const memory = publicTableMemory(after.social, human, mimi)
  assert.ok(Math.abs(memory.strain - 0.46) < 1e-10)
  assert.equal(memory.spoke, true)
  assert.equal(memory.voted, true)
})

test('Mimi challenges a teammate privately in the Conclave using the public case and ballot that she survived', () => {
  const run = spareMimi(pressure(atTable()))
  assert.equal(run.phase, 'night')
  const view = getConclaveView(run, human)
  assert.equal(view.discussion[0].speakerId, mimi)
  assert.match(view.discussion[0].argument, /made a case against me and wrote my name/)
  const closing = view.discussion.at(-1)
  assert.equal(closing.speakerId, human)
  assert.match(closing.argument, /act now|together|our choices|settle this/)
  assert.equal(
    getConclaveView(run, human, view.targetIds[0]).discussion.at(-1).argument,
    closing.argument
  )
  assert.ok(!view.targetIds.includes(mimi))
  assert.equal(getConclaveView(run, 'guest-4'), null)
  const legacyView = getConclaveView({ ...run, social: atTable().social }, human)
  assert.equal(legacyView.discussion[0].speakerId, mimi)
  assert.match(legacyView.discussion[0].argument, /made a case against me and wrote my name/)
  const hidden = { ...run, private: { ...run.private, hiddenBetrayerIds: [mimi] } }
  assert.ok(
    !getConclaveView(hidden, human).discussion.some(({ argument }) =>
      argument.includes('Was that cover')
    )
  )
})

test('a blind Final Five ballot adds no public fallout', () => {
  const blind = spareMimi({ ...atTable(), phase: 'final-banishment' })
  assert.equal(blind.lastTable.blind, true)
  assert.deepEqual(blind.social, atTable().social)
})

test('a public runoff records a vote when each count is shown but counts repeated votes once per target', () => {
  const run = atTable()
  const left = [
    human,
    ...run.seats
      .filter(({ id }) => id !== human && id !== mimi && id !== rival)
      .slice(0, 10)
      .map(({ id }) => id),
    rival,
  ]
  const third = run.seats.find(
    ({ id }) => id !== human && id !== mimi && id !== rival && !left.includes(id)
  )
  const firstVote = run.seats.map(({ id }) => ({
    voterId: id,
    targetId: left.includes(id) ? mimi : id === third.id ? human : rival,
  }))
  const tied = resolveTable(run, commandToken(run), firstVote)
  assert.ok(tied.runoffIds?.includes(mimi))
  assert.ok(!tied.social.some(({ tablePressure }) => tablePressure === 'ballot'))
  const runoff = advanceTableRound(tied, commandToken(tied))
  assert.ok(
    runoff.social.some(
      ({ tablePressure, actorId, recipientId }) =>
        tablePressure === 'ballot' && actorId === rival && recipientId === mimi
    )
  )
  const after = spareMimi(runoff)
  assert.equal(
    after.social.filter(
      ({ tablePressure, actorId, recipientId }) =>
        tablePressure === 'ballot' && actorId === human && recipientId === mimi
    ).length,
    1
  )
})

test('different guests can explain, keep their distance, or rarely seek payback the next day', () => {
  const night = rememberHumanConclave(spareMimi(pressure(atTable())))
  const next = { ...night, phase: 'social', day: night.day + 1 }
  const counts = { explain: 0, distance: 0, revenge: 0 }
  let openToTalk
  for (let publicSeed = 1; publicSeed <= 200; publicSeed++) {
    const run = { ...next, publicSeed }
    const reaction = tableAftermathFor(run, mimi)
    counts[reaction]++
    const payback = tableRevengeWeight(run.social, publicSeed, run.day, human, mimi)
    if (reaction === 'explain' && !openToTalk) openToTalk = run
    assert.equal(payback > 0, reaction === 'revenge')
  }
  assert.ok(
    counts.explain > counts.revenge && counts.distance > counts.revenge && counts.revenge > 0
  )
  const after = getIncomingInteractions(openToTalk).find(({ kind }) => kind === 'table-aftermath')
  assert.equal(after.speaker.id, mimi)
  assert.match(after.text, /need to watch my back with you/)
  const loyalPlayer = {
    ...openToTalk,
    private: {
      ...openToTalk.private,
      humanConclaveGuestIds: undefined,
      betrayers: [mimi, 'guest-2', 'guest-3', 'guest-4'],
    },
  }
  const otherGuest = getIncomingInteractions(loyalPlayer).find(
    ({ kind }) => kind === 'table-aftermath'
  )
  assert.match(otherGuest.text, /put my name down yesterday.*Loyal/)

  const resolved = reloaded(
    respondToIncomingInteraction(loyalPlayer, commandToken(loyalPlayer), after.id, 'engage')
  )
  assert.equal(resolved.incomingResponses[after.id], 'engage')
  assert.equal(hasSocialStrain(resolved.social, human, mimi), false)
  assert.ok(
    relationship(resolved.social, mimi, human).bond >
      relationship(openToTalk.social, mimi, human).bond
  )
  const mend = { actorId: human, recipientId: mimi, kind: 'mend-fences' }
  assert.strictEqual(applySocialMove(resolved, commandToken(resolved), mend), resolved)
})

test('known teammates remember four confrontation replies and their choices change later cooperation', () => {
  const night = rememberHumanConclave(spareMimi(pressure(atTable())))
  const run = { ...night, phase: 'social', day: night.day + 1, publicSeed: 28 }
  const message = (state) =>
    getIncomingInteractions(state).find(({ kind }) => kind === 'table-aftermath')
  const encounter = message(run)
  assert.equal(encounter.speaker.id, mimi)
  assert.deepEqual(encounter.confrontation, { reply: undefined })
  assert.strictEqual(
    respondToIncomingInteraction(run, commandToken(run), encounter.id, 'engage'),
    run
  )
  assert.strictEqual(
    respondToIncomingInteraction(run, commandToken(night), encounter.id, 'apologize'),
    run
  )
  const outcomes = []
  for (const choice of BETRAYER_CONFRONTATION_CHOICES) {
    const updated = reloaded(
      respondToIncomingInteraction(run, commandToken(run), encounter.id, choice)
    )
    const resolved = message(updated)
    assert.equal(resolved.response, 'engage')
    assert.deepEqual(resolved.confrontation.reply, {
      choice,
      outcome: judgeBetrayerReply(run, mimi, choice).outcome,
    })
    assert.strictEqual(
      respondToIncomingInteraction(updated, commandToken(updated), encounter.id, choice),
      updated
    )
    outcomes.push(resolved.confrontation.reply.outcome)
  }
  assert.ok(
    outcomes.includes('believed') &&
      outcomes.includes('pretended') &&
      outcomes.includes('retaliates'),
    outcomes.join(',')
  )

  const rejected = respondToIncomingInteraction(
    run,
    commandToken(run),
    encounter.id,
    'call-their-bluff'
  )
  const apologetic = respondToIncomingInteraction(run, commandToken(run), encounter.id, 'apologize')
  assert.ok(confrontationPitchFactor(rejected, mimi) < confrontationPitchFactor(apologetic, mimi))
  assert.equal(confrontationPitchFactor(rejected, 'guest-2'), 1)
  assert.equal(confrontationPitchFactor({ ...rejected, day: rejected.day + 3 }, mimi), 1)
  assert.ok(
    relationship(apologetic.social, mimi, human).bond >
      relationship(rejected.social, mimi, human).bond
  )
  const eligible = [human, 'guest-8']
  assert.equal(chooseTarget(resolutionPerspective(apologetic, mimi, eligible), 'case'), 'guest-8')
  assert.equal(chooseTarget(resolutionPerspective(rejected, mimi, eligible), 'case'), human)
  assert.equal(chooseTarget(resolutionPerspective(rejected, mimi, eligible), 'table'), human)
  assert.equal(resolutionPerspective(rejected, 'guest-4', eligible).confrontation, undefined)

  // Give Mimi the next unprompted turn, so her case is chosen independently of a cross-examination.
  const readyForMimi = {
    ...rejected,
    phase: 'round-table',
    tableArguments: rejected.seats
      .filter(({ id, exit }) => !exit && id !== human && id !== mimi)
      .map(({ id }) => ({
        speakerId: id,
        targetId: id === 'guest-4' ? 'guest-5' : 'guest-4',
        tone: 'careful',
        basis: 'impression',
        stance: 'question',
      })),
  }
  const debate = listenToTable(readyForMimi, commandToken(readyForMimi))
  const counterCase = tableDiscussion(debate).find(
    ({ speakerId, verb }) => speakerId === mimi && verb !== 'replies to'
  )
  assert.equal(counterCase.targetId, human)
  assert.deepEqual(tableObservation(debate, mimi, human), { kind: 'vote-against-me' })
  assert.doesNotMatch(counterCase.argument, /Conclave|fellow Betrayer|our team/i)

  const masked = { ...run, private: { ...run.private, hiddenBetrayerIds: [mimi] } }
  assert.ok(!message(masked)?.confrontation)
  assert.strictEqual(
    respondToIncomingInteraction(masked, commandToken(masked), encounter.id, 'claim-cover'),
    masked
  )
})
