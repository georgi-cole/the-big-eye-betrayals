import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  canRevealSafetyWinners,
  challengeContestantIds,
  resolveChallenge,
  revealSafetyWinners,
  safetyResultsFor,
} from '../src/betrayals/challenges.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import { commandToken, startRun, viewFor } from '../src/betrayals/run.ts'

test('safety standings show rank and score while hiding private identities and shields', () => {
  const started = startRun(
    { id: 'human', name: 'Player' },
    Array.from({ length: 24 }, (_, i) => ({ id: 'bot-' + i, name: 'Bot ' + i })),
    { realityMode: 'off' },
    { id: 'safety-privacy', roleSeed: 11, publicSeed: 41 }
  )
  const [human, known, hidden, loyal, immunity, ally] = started.seats.map(({ id }) => id)
  const name = (id) => started.seats.find((seat) => seat.id === id).name
  const safety = {
    ...started,
    phase: 'safety',
    immunityId: immunity,
    private: {
      ...started.private,
      betrayers: [human, known, hidden, ally],
      hiddenBetrayerIds: [hidden],
    },
  }
  const points = { [hidden]: 92, [known]: 85, [human]: 68, [loyal]: 40 }
  const scores = challengeContestantIds(safety).map((contestantId) => ({
    contestantId,
    score: points[contestantId] ?? 1,
    potContribution: 0.5,
    forfeited: contestantId === ally,
  }))
  const resolved = resolveChallenge(safety, commandToken(safety), scores)
  const storage = new Map()
  const adapter = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  }
  saveRun(adapter, 'edition-local', {
    ...resolved,
    presentation: ['safety-results', 'round-table'],
  })
  const restored = restoreRun(adapter, 'edition-local')
  assert.equal(restored.status, 'ready')
  const rows = safetyResultsFor(restored.run, human)
  assert.deepEqual(
    rows.map(({ place }) => place),
    Array.from({ length: scores.length }, (_, index) => index + 1)
  )
  assert.deepEqual(
    rows.slice(0, 4).map(({ score, name, shield }) => [score, name, shield]),
    [
      [92, null, undefined],
      [85, name(known), true],
      [68, name(human), false],
      [40, null, undefined],
    ]
  )
  assert.deepEqual(
    rows.filter(({ name }) => name !== null).map((row) => row.name),
    [name(known), name(human)]
  )
  assert.deepEqual(rows[0], {
    name: null,
    own: false,
    score: 92,
    place: 1,
    forfeited: false,
    shield: undefined,
  })
  assert.equal(rows[2].own, true)
  assert.equal(rows.at(-1).forfeited, true)
  assert.deepEqual(viewFor(restored.run, human).knownNightShieldIds, [known])

  const loyalRows = safetyResultsFor(restored.run, loyal)
  assert.deepEqual(
    loyalRows.filter(({ name }) => name !== null).map((row) => row.name),
    [name(loyal)]
  )
  assert.equal(safetyResultsFor(restored.run, hidden)[0].name, name(hidden))
  const spectatorRows = safetyResultsFor(restored.run, null)
  assert.ok(
    spectatorRows.every(({ name, own, shield }) => name === null && !own && shield === undefined)
  )
  assert.deepEqual(
    spectatorRows.map(({ place, score }) => [place, score]),
    rows.map(({ place, score }) => [place, score])
  )

  const result = restored.run
  assert.equal(canRevealSafetyWinners(result, human), true)
  assert.equal(canRevealSafetyWinners(result, null), false)
  assert.equal(canRevealSafetyWinners(result, loyal), false)
  assert.equal(canRevealSafetyWinners(resolved, human), false)
  const teammatesKnown = {
    ...result,
    private: { ...result.private, hiddenBetrayerIds: undefined },
  }
  assert.equal(canRevealSafetyWinners(teammatesKnown, human), false)
  assert.strictEqual(revealSafetyWinners(result, commandToken(safety)), result)

  const revealed = revealSafetyWinners(result, commandToken(result))
  assert.equal(revealed.phase, result.phase)
  assert.strictEqual(revealed.presentation, result.presentation)
  assert.deepEqual(revealed.private.nightShieldIds, result.private.nightShieldIds)
  assert.deepEqual(viewFor(revealed, human).knownNightShieldIds, [known])
  assert.deepEqual(safetyResultsFor(revealed, loyal), loyalRows)
  assert.equal(canRevealSafetyWinners(revealed, human), false)
  assert.strictEqual(revealSafetyWinners(revealed, commandToken(revealed)), revealed)

  saveRun(adapter, 'edition-local', revealed)
  const reloaded = restoreRun(adapter, 'edition-local')
  assert.equal(reloaded.status, 'ready')
  const visible = safetyResultsFor(reloaded.run, human)
  assert.deepEqual(visible[0], { ...rows[0], name: name(hidden), shield: true })
  assert.deepEqual(visible.slice(1), rows.slice(1))

  const publicResult = {
    ...resolveChallenge(safety, commandToken(safety), scores, undefined, true),
    presentation: result.presentation,
  }
  assert.equal(canRevealSafetyWinners(publicResult, human), false)
  assert.strictEqual(revealSafetyWinners(publicResult, commandToken(publicResult)), publicResult)
})
