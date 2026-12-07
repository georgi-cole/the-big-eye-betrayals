import { getBetrayalsPortrait } from '../betrayalsAppearance'
import type { BetrayalsPlaytestSetup } from '../BetrayalsScreen'
import { BETRAYALS_AI_POOL } from '../cast'
import { bankChallengePrize, challengeContestantIds, resolveChallenge } from '../challenges'
import { applyGeneralSocialMove } from '../generalSocial'
import { investigationFor } from '../investigationRecords'
import { rememberHumanConclave } from '../night'
import { CAST_SIZE, commandToken, startRun, type Run } from '../run'
import { socialWalletFor } from '../socialResources'
import { recordTableExchange, resolveTable, revealTable } from '../table'

const privateAllianceId = 'qa-conclave-cards'

export const followupScenarios = {
  'energy-social': { title: 'Energy in Social', setup: { panel: 'social' } },
  'energy-inbox': { title: 'Energy in Inbox', setup: { panel: 'inbox' } },
  'trap-auction': { title: 'Trap Auction', setup: { challengeKey: 'trapAuction' } },
  'number-trivia': { title: 'Number Trivia', setup: { challengeKey: 'threeDigitsQuiz' } },
  'timing-bar': { title: 'Timing Bar', setup: { challengeKey: 'timingBar' } },
  'betrayer-social': {
    title: 'Private Betrayer moves',
    setup: { panel: 'social', guestId: 'mimi' },
  },
  'round-table': { title: 'Mimi at the Round Table', setup: {} },
  'inbox-reply': { title: 'Kian’s follow-up', setup: { panel: 'inbox' } },
  conclave: { title: 'Mimi at the Conclave', setup: {} },
  aftermath: { title: 'The next day with Mimi', setup: { panel: 'inbox' } },
  'aftermath-trust': { title: 'Mimi after working together', setup: { panel: 'inbox' } },
  consultation: { setup: { panel: 'social' } },
  'lunch-context': { setup: { panel: 'inbox' } },
  'cocktail-context': { setup: { panel: 'inbox' } },
  'table-pace': { setup: {} },
  'conclave-cards': { setup: { panel: 'social', allianceId: privateAllianceId } },
  'conclave-replan': { setup: { panel: 'social', allianceId: privateAllianceId } },
  'conclave-allies': { setup: { panel: 'social' } },
  'mixed-allies': { setup: { panel: 'social' } },
  'shield-witness': { setup: { panel: 'inbox' } },
  revisions: { title: 'Social revisions', setup: { panel: 'social', guestId: 'kian' } },
} as const satisfies Record<string, { title?: string; setup: BetrayalsPlaytestSetup }>

export type FollowupScenario = keyof typeof followupScenarios

export function isFollowupScenario(value: string | null): value is FollowupScenario {
  return value !== null && Object.hasOwn(followupScenarios, value)
}

const requiredGuests = new Set([
  'mimi',
  'ash',
  'quinn',
  'sol',
  'kian',
  'dex',
  'echo',
  'pax',
  'finn',
  'remy',
  'bea',
  'rey',
  'blue',
  'noa',
])
const playtestCast = [
  ...BETRAYALS_AI_POOL.filter(({ id }) => requiredGuests.has(id)),
  ...BETRAYALS_AI_POOL.filter(({ id }) => !requiredGuests.has(id)),
].slice(0, CAST_SIZE - 1)

function makeRun(take: string): Run {
  const run = startRun(
    { id: 'human', name: 'Georgi', portrait: getBetrayalsPortrait('pc-025') },
    playtestCast,
    { realityMode: 'off' },
    { id: `qa-followup-${take}`, roleSeed: 844, publicSeed: 28 }
  )
  return { ...run, day: 3, phase: 'social' }
}

function withWallet(run: Run, energy: number): Run {
  return {
    ...run,
    socialWallets: {
      ...run.socialWallets,
      [run.humanId]: { ...socialWalletFor(run, run.humanId), energy, influence: 100, info: 350 },
    },
  }
}

function withKnownTeammates(run: Run): Run {
  const night = rememberHumanConclave({
    ...run,
    phase: 'night',
    private: { ...run.private, betrayers: [run.humanId, 'mimi', 'dex', 'echo'] },
  })
  return { ...night, phase: run.phase }
}

function mimiVoteHistory(run: Run): Run {
  const ash = { voterId: 'mimi', targetId: 'ash' }
  const quinn = { voterId: 'mimi', targetId: 'quinn' }
  return {
    ...run,
    seats: run.seats.map((seat) =>
      seat.id === 'sol'
        ? { ...seat, exit: { day: 2, cause: 'banished', revealedRole: 'loyal' } }
        : seat
    ),
    investigation: {
      ...investigationFor(run),
      votes: [
        { day: 1, ballots: [ash] },
        { day: 2, ballots: [quinn] },
      ],
    },
    lastTable: {
      banishedId: 'sol',
      blind: false,
      tally: { sol: 3, quinn: 1 },
      tiedByDraw: false,
      revealedBallots: [quinn],
    },
  }
}

function cocktails(run: Run, alreadyTalked: boolean): Run {
  return {
    ...mimiVoteHistory(run),
    phase: 'cocktail',
    castleMoments: [
      { day: run.day, scene: 'back-of-the-room', contactId: 'kian', subjectId: 'mimi' },
    ],
    social: alreadyTalked
      ? [
          {
            day: run.day,
            actorId: run.humanId,
            recipientId: 'kian',
            kind: 'debrief',
            reaction: 'landed',
          },
          {
            day: run.day,
            actorId: run.humanId,
            recipientId: 'kian',
            kind: 'question',
            suspectId: 'mimi',
          },
        ]
      : [],
  }
}

function afterMimiSurvives(run: Run): Run {
  const table = { ...withKnownTeammates(run), phase: 'round-table' as const }
  const pressed = recordTableExchange(table, commandToken(table), {
    targetId: 'mimi',
    tone: 'forceful',
  })
  const ballots = pressed.seats.map(({ id }) => ({
    voterId: id,
    targetId: id === run.humanId || id === 'sol' ? 'mimi' : 'sol',
  }))
  const count = resolveTable(pressed, commandToken(pressed), ballots)
  return revealTable(count, commandToken(count))
}

export function followupRun(scenario: FollowupScenario, take: string): Run {
  const run = makeRun(take)
  switch (scenario) {
    case 'consultation': {
      const group = [run.humanId, 'dex', 'bea', 'rey']
      return withWallet(
        {
          ...mimiVoteHistory(run),
          publicSeed: 1,
          social: [
            {
              day: 1,
              actorId: run.humanId,
              recipientId: run.humanId,
              kind: 'found-alliance',
              accepted: true,
              alliance: {
                id: 'qa-alliance',
                leaderId: run.humanId,
                name: "Georgi's alliance",
                memberIds: group,
              },
            },
            {
              day: 2,
              actorId: 'dex',
              recipientId: run.humanId,
              kind: 'question',
              suspectId: 'pax',
            },
            {
              day: 2,
              actorId: 'bea',
              recipientId: run.humanId,
              kind: 'question',
              suspectId: 'quinn',
            },
            {
              day: 2,
              actorId: 'rey',
              recipientId: run.humanId,
              kind: 'question',
              suspectId: 'finn',
            },
            ...[1, 1, 1, 2, 2, 2].map((day) => ({
              day,
              actorId: 'rey',
              recipientId: 'pax',
              kind: 'rapport' as const,
            })),
          ],
        },
        12
      )
    }
    case 'lunch-context':
      return withWallet(
        {
          ...run,
          phase: 'after-immunity',
          immunityId: 'mimi',
          castleMoments: [
            { day: run.day, scene: 'behind-the-applause', contactId: 'ash', subjectId: 'mimi' },
          ],
        },
        10
      )
    case 'cocktail-context': {
      const afterVote = cocktails(run, false)
      const blueBallot = { voterId: 'blue', targetId: 'pax' }
      return withWallet(
        {
          ...afterVote,
          lastTable: afterVote.lastTable && {
            ...afterVote.lastTable,
            tally: { ...afterVote.lastTable.tally, pax: 1 },
            revealedBallots: [...(afterVote.lastTable.revealedBallots ?? []), blueBallot],
          },
          castleMoments: [
            { day: run.day, scene: 'back-of-the-room', contactId: 'blue', subjectId: 'pax' },
          ],
        },
        10
      )
    }
    case 'table-pace': {
      const tableRun = mimiVoteHistory(run)
      const paxToFinn = { voterId: 'pax', targetId: 'finn' }
      return {
        ...tableRun,
        day: 5,
        phase: 'round-table',
        seats: tableRun.seats.map((seat) =>
          seat.id === 'sol' && seat.exit ? { ...seat, exit: { ...seat.exit, day: 4 } } : seat
        ),
        lastTable: {
          ...tableRun.lastTable!,
          revealedBallots: [paxToFinn],
          tally: { finn: 1, sol: 3 },
        },
        investigation: {
          ...investigationFor(tableRun),
          votes: [
            { day: 3, ballots: [{ voterId: 'pax', targetId: 'remy' }] },
            { day: 4, ballots: [paxToFinn] },
          ],
        },
      }
    }
    case 'conclave-cards':
      return withWallet(
        {
          ...withKnownTeammates(run),
          social: [
            {
              day: run.day - 1,
              kind: 'found-alliance',
              actorId: run.humanId,
              recipientId: run.humanId,
              accepted: true,
              alliance: {
                id: privateAllianceId,
                name: 'Conclave',
                leaderId: run.humanId,
                memberIds: [run.humanId, 'mimi', 'dex'],
                conclave: true,
              },
            },
          ],
        },
        18
      )
    case 'conclave-replan': {
      const first = followupRun('conclave-cards', take)
      const plan = (state: Run, subjectId: string) =>
        applyGeneralSocialMove(state, commandToken(state), 'secret-meeting', [], {
          agenda: 'banish',
          allianceId: privateAllianceId,
          subjectId,
        })
      const revised = plan(plan(first, 'pax'), 'ash')
      return { ...revised, phase: 'after-immunity', immunityId: 'ash' }
    }
    case 'conclave-allies':
    case 'mixed-allies':
      return withWallet(
        {
          ...withKnownTeammates(run),
          social: [1, 1, 1, 2, 2, 2].map((day) => ({
            day,
            actorId: run.humanId,
            recipientId: 'kian',
            kind: 'rapport',
          })),
        },
        18
      )
    case 'shield-witness': {
      const safety: Run = {
        ...run,
        phase: 'safety',
        social: [
          {
            day: run.day,
            actorId: run.humanId,
            recipientId: 'ash',
            kind: 'alliance',
            accepted: true,
          },
        ],
      }
      const scores = challengeContestantIds(safety).map((contestantId) => ({
        contestantId,
        score: contestantId === safety.humanId ? 100 : contestantId === 'ash' ? 0 : 50,
        potContribution: 0,
      }))
      const result = resolveChallenge(safety, commandToken(safety), scores, 'timingBar')
      return withWallet(bankChallengePrize(result, commandToken(result)), 10)
    }
    case 'energy-social':
      return withWallet(run, 0)
    case 'energy-inbox':
      return withWallet(cocktails(run, false), 0)
    case 'trap-auction':
    case 'number-trivia':
    case 'timing-bar':
      return { ...run, phase: 'safety' }
    case 'betrayer-social':
      return withWallet(withKnownTeammates(run), 12)
    case 'round-table':
      return { ...mimiVoteHistory(run), phase: 'round-table' }
    case 'inbox-reply':
      return withWallet(cocktails(run, true), 4)
    case 'conclave':
      return afterMimiSurvives(run)
    case 'aftermath':
    case 'aftermath-trust': {
      const before =
        scenario === 'aftermath-trust'
          ? {
              ...run,
              social: [1, 1, 2, 2, 3].map((day) => ({
                day,
                actorId: run.humanId,
                recipientId: 'mimi',
                kind: 'rapport' as const,
              })),
            }
          : run
      const after = afterMimiSurvives(before)
      return { ...after, phase: 'social', publicSeed: 15, day: after.day + 1 }
    }
    case 'revisions':
      return withWallet(
        {
          ...run,
          social: [1, 2].map((day) => ({
            day,
            actorId: run.humanId,
            recipientId: 'kian',
            kind: 'rapport',
          })),
        },
        18
      )
  }
}
