import { getBetrayalsPortrait } from '../betrayalsAppearance'
import { BETRAYALS_AI_POOL } from '../cast'
import { investigationFor } from '../investigationRecords'
import { rememberHumanConclave } from '../night'
import { presentationAfter } from '../presentation'
import { recruitmentPlaytestNight } from '../recruitmentPlaytest'
import { CAST_SIZE, startRun, type Run } from '../run'
import { settleRun } from '../settlement'

export const challengeRetests = {
  percentage: 'percentagePanic',
  darkness: 'houseOfDarkness',
  chamber: 'gridOfLuck',
} as const

const requiredGuests = new Set([
  'echo',
  'dex',
  'ash',
  'jax',
  'mimi',
  'nico',
  'quinn',
  'rae',
  'remy',
  'sol',
])
const cast = [
  ...BETRAYALS_AI_POOL.filter(({ id }) => requiredGuests.has(id)),
  ...BETRAYALS_AI_POOL.filter(({ id }) => !requiredGuests.has(id)),
].slice(0, CAST_SIZE - 1)

type RetestSeason =
  | keyof typeof challengeRetests
  | 'finale'
  | 'round-table'
  | 'receive-ultimatum'
  | 'send-ultimatum'
  | 'shared-conclave'
  | 'solo-conclave'
  | 'social-alliance'
  | 'social-betrayer'

export type RetestScenario = RetestSeason | 'short-break'

export function retestRun(scenario: RetestSeason, take: string): Run {
  if (scenario === 'receive-ultimatum') return recruitmentPlaytestNight('ultimatum', take)

  if (
    scenario === 'send-ultimatum' ||
    scenario === 'shared-conclave' ||
    scenario === 'solo-conclave'
  ) {
    const night = recruitmentPlaytestNight('ultimatum', take)
    const shared = scenario === 'shared-conclave'
    const solo = scenario === 'solo-conclave'
    const seats = solo
      ? night.seats.map((seat) =>
          seat.id === 'finn'
            ? { ...seat, exit: { day: night.day - 1, cause: 'banished' as const } }
            : seat
        )
      : night.seats
    const run: Run = {
      ...night,
      seats,
      private: {
        ...night.private,
        betrayers: [night.humanId, 'lux', 'jax', ...(shared ? ['echo', 'ivy'] : [])],
      },
    }
    return shared ? rememberHumanConclave(run) : run
  }

  const run = startRun(
    { id: 'human', name: 'Georgi', portrait: getBetrayalsPortrait('pc-025') },
    cast,
    { realityMode: 'off' },
    { id: 'qa-retest-' + take, roleSeed: 32, publicSeed: 28 }
  )

  if (scenario === 'social-alliance' || scenario === 'social-betrayer') {
    const betrayer = scenario === 'social-betrayer'
    const { humanId } = run
    const recentVote = { voterId: 'mimi', targetId: 'dex' }
    const prepared: Run = {
      ...run,
      day: 2,
      phase: 'night',
      options: { ...run.options, realityMode: 'tv' },
      social: [
        {
          day: 1,
          kind: 'found-alliance',
          actorId: humanId,
          recipientId: 'mimi',
          accepted: true,
          alliance: {
            id: 'castle-alliance:0',
            name: 'Gallery Circle',
            memberIds: [humanId, 'mimi', 'echo'],
            leaderId: humanId,
          },
        },
        { day: 1, kind: 'rapport', actorId: humanId, recipientId: 'mimi' },
        { day: 1, kind: 'rapport', actorId: humanId, recipientId: 'echo' },
      ],
      private: {
        ...run.private,
        betrayers: betrayer ? [humanId, 'echo', 'dex', 'quinn'] : ['ash', 'jax', 'rae', 'quinn'],
      },
    }
    const known = betrayer ? rememberHumanConclave(prepared) : prepared
    return {
      ...known,
      phase: 'social',
      seats: run.seats.map((seat) =>
        seat.id === 'sol' ? { ...seat, exit: { day: 1, cause: 'banished' as const } } : seat
      ),
      investigation: {
        ...investigationFor(run),
        votes: [{ day: 1, ballots: [recentVote] }],
      },
      lastTable: {
        banishedId: 'sol',
        blind: false,
        tally: { sol: 3, dex: 1 },
        tiedByDraw: false,
        revealedBallots: [recentVote],
      },
    }
  }

  if (scenario === 'finale') {
    const finalists = run.seats.slice(0, 5).map(({ id }) => id)
    const voting: Run = {
      ...run,
      day: 10,
      phase: 'end-vote',
      pot: 24_101,
      seats: run.seats.map((seat, index) =>
        index < finalists.length
          ? seat
          : { ...seat, exit: { day: 1 + Math.floor(index / 3), cause: 'banished' } }
      ),
      private: { ...run.private, betrayers: [finalists[1], finalists[2], run.seats[5].id] },
    }
    const settled = settleRun(voting, 'unanimous')
    return { ...settled, presentation: presentationAfter(voting, settled) }
  }

  if (scenario === 'round-table') {
    const recentVote = { voterId: 'mimi', targetId: 'quinn' }
    return {
      ...run,
      phase: 'round-table',
      day: 3,
      seats: run.seats.map((seat) =>
        seat.id === 'sol' ? { ...seat, exit: { day: 2, cause: 'banished' } } : seat
      ),
      investigation: {
        ...investigationFor(run),
        votes: [
          { day: 1, ballots: [{ voterId: 'mimi', targetId: 'ash' }] },
          { day: 2, ballots: [recentVote] },
        ],
      },
      lastTable: {
        banishedId: 'sol',
        blind: false,
        tally: { sol: 3, quinn: 1 },
        tiedByDraw: false,
        revealedBallots: [recentVote],
      },
      tableArguments: [
        { speakerId: 'remy', targetId: 'jax', tone: 'careful', basis: 'impression' },
        {
          speakerId: 'nico',
          targetId: 'jax',
          tone: 'careful',
          basis: 'impression',
          stance: 'question',
        },
        { speakerId: 'rae', targetId: 'mimi', tone: 'forceful', basis: 'record' },
      ],
    }
  }

  const living = scenario === 'chamber' ? 6 : scenario === 'percentage' ? 8 : CAST_SIZE
  return {
    ...run,
    day: living === CAST_SIZE ? 3 : 10,
    phase: 'immunity',
    seats: run.seats.map((seat, index) =>
      index < living
        ? seat
        : { ...seat, exit: { day: 1 + Math.floor(index / 3), cause: 'banished' } }
    ),
  }
}
