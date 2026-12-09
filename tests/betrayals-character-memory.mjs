import assert from 'node:assert/strict'
import { test } from 'node:test'
import { castleSocialMoment, playCastleChoice } from '../src/betrayals/castleLife.ts'
import { getCastleCharacter, getCastlePersonality } from '../src/betrayals/characterPersonality.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import { commandToken, startRun } from '../src/betrayals/run.ts'

test('a guest confides after a genuine exchange and recalls it in a later scene', () => {
  const opening = startRun(
    { id: 'human', name: 'Human' },
    [
      { id: 'echo', name: 'Echo' },
      ...Array.from({ length: 23 }, (_, i) => ({ id: 'guest-' + i, name: 'Guest ' + i })),
    ],
    { realityMode: 'off' },
    { id: 'character-memory', roleSeed: 11, publicSeed: 17 }
  )
  const run = {
    ...opening,
    day: 2,
    phase: 'dawn',
    dayFlow: { day: 2, castleDay: true },
    castleMoments: [{ day: 2, scene: 'window-seat', contactId: 'echo' }],
    social: [{ actorId: 'human', recipientId: 'echo', kind: 'rapport', day: 1 }],
  }

  assert.equal(castleSocialMoment(run).personalDetail, undefined)
  const replied = playCastleChoice(run, commandToken(run), 'rapport')
  assert.equal(replied.castleMoments[0].response.confidence, true)
  assert.equal(castleSocialMoment(replied).personalDetail, getCastleCharacter('echo').confidence.en)

  let serialized
  const storage = {
    getItem: () => serialized,
    setItem: (_key, value) => (serialized = value),
  }
  saveRun(storage, 'character-memory', replied)
  const saved = restoreRun(storage, 'character-memory')
  assert.equal(saved.status, 'ready')
  const later = {
    ...saved.run,
    day: 3,
    castleMoments: [
      ...saved.run.castleMoments,
      { day: 3, scene: 'burnt-toast', contactId: 'echo' },
    ],
  }
  assert.equal(
    castleSocialMoment(later).callback,
    'Echo remembers that you made time to listen to her.'
  )
  assert.equal(castleSocialMoment(later).personalDetail, undefined)
})

test('a guest remembers their ballot without proposing to vote for someone who has left', () => {
  const start = startRun(
    { id: 'human', name: 'Human' },
    [
      { id: 'lux', name: 'Lux' },
      { id: 'kai', name: 'Kai' },
      ...Array.from({ length: 22 }, (_, i) => ({ id: 'guest-' + i, name: 'Guest ' + i })),
    ],
    { realityMode: 'off' },
    { id: 'cocktail-debrief', roleSeed: 11, publicSeed: 17 }
  )
  const cocktail = {
    ...start,
    phase: 'cocktail',
    social: [{ day: 1, actorId: 'human', recipientId: 'lux', kind: 'debrief', suspectId: 'kai' }],
    castleMoments: [
      {
        day: 1,
        scene: 'back-of-the-room',
        contactId: 'lux',
        response: { choice: 'debrief', result: 'shared' },
      },
    ],
  }
  assert.match(castleSocialMoment(cocktail).reply, /carry that vote into tomorrow/)
  const afterBanishment = {
    ...cocktail,
    seats: cocktail.seats.map((seat) =>
      seat.id === 'kai' ? { ...seat, exit: { day: 1, cause: 'banished' } } : seat
    ),
  }
  assert.equal(
    castleSocialMoment(afterBanishment).reply,
    'I wrote Kai. Now I want to hear how the others see the guests who are still here.'
  )
})

test('authored characters respond to different social pressures', () => {
  const echo = getCastlePersonality('echo')
  const rae = getCastlePersonality('rae')
  assert.ok(echo.loyalty > rae.loyalty)
  assert.ok(rae.publicConflictComfort > echo.publicConflictComfort)
  assert.ok(rae.assertiveness > echo.assertiveness)
})
