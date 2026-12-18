import { describe, expect, it } from 'vitest'
import { answerLiveBallotQuestion, buildLiveBallotMemory } from './betrayalsLiveBallots'
import { prepareBetrayalsLiveTurn } from './betrayalsLiveClient'
import { buildBetrayalsLivePrivateRoom } from './betrayalsLivePrivate'
import { BETRAYALS_AI_POOL } from './cast'
import { investigationFor } from './investigationRecords'
import { startRun, type Run } from './run'

const guests = new Set(['pax', 'rey', 'kian', 'lux'])
const cast = [
  ...BETRAYALS_AI_POOL.filter(({ id }) => guests.has(id)),
  ...BETRAYALS_AI_POOL.filter(({ id }) => !guests.has(id)),
].slice(0, 24)
const initial = startRun(
  { id: 'human', name: 'Georgi' },
  cast,
  { realityMode: 'off' },
  { id: 'public-ballots', publicSeed: 12, roleSeed: 22 }
)
const voter = { voterId: 'human', targetId: 'rey' }
const secondVoter = { voterId: 'lux', targetId: 'rey' }
const socialRun: Run = {
  ...initial,
  day: 3,
  phase: 'social',
  seats: initial.seats.map((seat) =>
    seat.id === 'rey' ? { ...seat, exit: { cause: 'banished', day: 2 } } : seat
  ),
  investigation: {
    ...investigationFor(initial),
    votes: [
      { day: 1, ballots: [{ voterId: 'kian', targetId: 'rey', weight: 2 }] },
      { day: 2, ballots: [voter, secondVoter] },
    ],
  },
}

describe('Live public vote memory', () => {
  it('uses the requested day and distinguishes the number of votes from the number of voters', () => {
    const room = buildBetrayalsLivePrivateRoom(socialRun, 'pax', 'en')!
    expect(answerLiveBallotQuestion(room, [], 'Who voted against Rey yesterday?', 'pax')).toBe(
      'On Day 2, the votes for Rey came from you and Lux.'
    )
    expect(answerLiveBallotQuestion(room, [], 'How many votes did Rey get on Day 1?', 'pax')).toBe(
      'On Day 1, Rey got 2 votes.'
    )
    expect(answerLiveBallotQuestion(room, [], 'Who voted for Rey on Day 1?', 'pax')).toBe(
      'On Day 1, the votes for Rey came from Kian.'
    )
    expect(answerLiveBallotQuestion(room, [], 'Who voted for Rey today?', 'pax')).toMatch(
      /don't have a public record/
    )
    expect(
      answerLiveBallotQuestion(room, [], 'What do you think about who voted for Rey?', 'pax')
    ).toBeUndefined()
    expect(
      answerLiveBallotQuestion(room, [], 'How many votes do I need to banish Rey?', 'pax')
    ).toBeUndefined()
    const turn = prepareBetrayalsLiveTurn(room, [], 'Why were there two votes for Rey?', false)
    expect(turn.context).toContain('Rey <- Georgi, Lux')
    expect(turn.context).not.toContain('Rey <- Kian')
  })

  it('can use an older save’s public receipt and withholds sealed ballots and unrevealed counts', () => {
    const publicReceipt: Run = {
      ...socialRun,
      investigation: undefined,
      lastTable: {
        banishedId: 'rey',
        blind: false,
        tiedByDraw: false,
        tally: { rey: 2 },
        revealedBallots: [voter, secondVoter],
      },
    }
    const room = buildBetrayalsLivePrivateRoom(publicReceipt, 'pax', 'en')!
    expect(answerLiveBallotQuestion(room, [], 'Who voted for Rey?', 'pax')).toContain('you and Lux')
    const secretReceipt: Run = {
      ...publicReceipt,
      lastTable: { ...publicReceipt.lastTable!, blind: true },
      tableCount: { round: 1, ballots: [secondVoter], tiedIds: [] },
    }
    expect(buildLiveBallotMemory(secretReceipt, (_id, name) => name).tables).toEqual([
      { day: 2, blind: true },
    ])
    const secretRoom = buildBetrayalsLivePrivateRoom(secretReceipt, 'pax', 'en')!
    expect(answerLiveBallotQuestion(secretRoom, [], 'Who voted for Rey?', 'pax')).toMatch(
      /secret ballot/
    )
    expect(
      prepareBetrayalsLiveTurn(secretRoom, [], 'Who voted for Rey?', false).context
    ).not.toContain('Rey <-')
  })

  it('answers in Bulgarian using the season’s localized guest names', () => {
    const room = buildBetrayalsLivePrivateRoom(socialRun, 'pax', 'bg')!
    const target = room.ballotMemory?.guests.find(({ id }) => id === 'rey')?.name
    const second = room.ballotMemory?.guests.find(({ id }) => id === 'lux')?.name
    expect(
      answerLiveBallotQuestion(room, [], 'Кой е гласувал за ' + target + ' вчера?', 'pax')
    ).toBe('На ден 2 гласовете за ' + target + ' дойдоха от теб и ' + second + '.')
  })
})
