import {
  buildChainOfGreedStandings,
  createChainOfGreedPlayers,
  rankSoloRushPlayers,
} from '../../components/ChainOfGreed/chainOfGreedLogic'
import { mulberry32 } from '../../store/rng'
import type { BetrayalsPlaytestSetup } from '../BetrayalsScreen'
import { challengePlayers, scoreField } from '../challengeRotation'
import { resolveChallenge } from '../challenges'
import { applyGeneralSocialMove } from '../generalSocial'
import { presentationAfter } from '../presentation'
import { commandToken, type Run, type SocialEntry } from '../run'
import { settleRun } from '../settlement'
import { recordSocialWallet } from '../socialResources'
import type { Dec9RetestId } from './dec9RetestChecks'
import { fixChallenge } from './fixRetestScenarios'
import { retestRun } from './retestScenarios'
import { prepareRolePlaytest } from './rolePlaytestScenarios'

function postVote(run: Run, guestId: string, voterId: string): Run {
  const vote = { voterId, targetId: guestId }
  return {
    ...run,
    phase: 'cocktail',
    seats: run.seats.map((seat) =>
      seat.id === guestId
        ? { ...seat, exit: { day: run.day, cause: 'banished', revealedRole: 'loyal' } }
        : seat
    ),
    lastTable: {
      banishedId: guestId,
      blind: false,
      tally: { [guestId]: 7 },
      tiedByDraw: false,
      revealedBallots: [vote],
    },
  }
}

function socialWallet(run: Run): Run {
  return {
    ...run,
    socialWallets: recordSocialWallet(run, run.humanId, {
      energy: 24,
      influence: 100,
      info: 350,
    }),
  }
}

function fondGuests(run: Run) {
  const allies = ['echo', 'mimi', 'noa', 'remy', 'ash', 'dex']
  const history: SocialEntry[] = allies.flatMap((id) =>
    [1, 2].flatMap((day) => [
      { day, actorId: run.humanId, recipientId: id, kind: 'rapport' },
      { day, actorId: id, recipientId: run.humanId, kind: 'rapport' },
      { day, actorId: id, recipientId: run.humanId, kind: 'alliance', accepted: true },
    ])
  )
  return socialWallet({
    ...run,
    phase: 'social',
    options: { ...run.options, realityMode: 'tv' },
    social: [
      ...history,
      { day: 2, actorId: 'bea', recipientId: run.humanId, kind: 'question' },
      {
        day: 2,
        actorId: 'bea',
        recipientId: 'mimi',
        kind: 'share-suspicion',
        suspectId: run.humanId,
        reaction: 'landed',
      },
    ],
  })
}

function loyalFinale(base: Run): Run {
  const winners = [base.humanId, 'mimi']
  const voting: Run = {
    ...base,
    day: 11,
    phase: 'end-vote',
    pot: 11_157,
    seats: base.seats.map((seat, index) =>
      winners.includes(seat.id)
        ? { ...seat, exit: undefined }
        : {
            ...seat,
            exit: { day: 1 + Math.floor(index / 3), cause: 'banished' },
          }
    ),
    private: { ...base.private, betrayers: ['sol', 'echo', 'bea', 'nico'] },
  }
  const settled = settleRun(voting, 'final-two')
  return { ...settled, presentation: presentationAfter(voting, settled) }
}

export function prepareDec9Season(
  base: Run,
  scenario: Dec9RetestId,
  take: string
): { run: Run; setup?: BetrayalsPlaytestSetup } {
  switch (scenario) {
    case 'dec9-dock': {
      const { run: prepared } = prepareRolePlaytest(base, 'illusionist-redirect')
      return { run: { ...prepared, phase: 'night', presentation: [] } }
    }
    case 'dec9-shield-inbox':
      return {
        run: socialWallet({
          ...base,
          phase: 'shield-deals',
          options: { ...base.options, realityMode: 'tv' },
          private: { ...base.private, nightShieldIds: [base.humanId] },
          social: [
            { day: 2, actorId: 'rune', recipientId: base.humanId, kind: 'rapport' },
            { day: base.day, actorId: 'rune', recipientId: base.humanId, kind: 'shield-gift' },
          ],
        }),
        setup: { panel: 'inbox' },
      }
    case 'dec9-debrief':
      return {
        run: socialWallet({
          ...postVote(base, 'kai', 'lux'),
          options: { ...base.options, realityMode: 'tv' },
          castleMoments: [
            {
              day: base.day,
              scene: 'back-of-the-room',
              contactId: 'lux',
              response: { choice: 'debrief', result: 'shared' },
            },
          ],
          social: [
            {
              day: base.day,
              actorId: base.humanId,
              recipientId: 'lux',
              kind: 'debrief',
              suspectId: 'kai',
              reaction: 'landed',
            },
          ],
        }),
        setup: { panel: 'inbox' },
      }
    case 'dec9-founder':
      return { run: fondGuests(base), setup: { panel: 'social' } }
    case 'dec9-gender':
      return {
        run: socialWallet({
          ...base,
          phase: 'dawn',
          options: { ...base.options, realityMode: 'tv' },
          castleMoments: [
            {
              day: base.day - 1,
              scene: 'first-kettle',
              contactId: 'rae',
              response: { choice: 'rapport', result: 'shared', confidence: true },
            },
            { day: base.day, scene: 'first-kettle', contactId: 'rae' },
          ],
        }),
        setup: { panel: 'inbox' },
      }
    case 'dec9-consult':
    case 'dec9-consult-later': {
      const allianceId = 'castle-alliance:0'
      const social = socialWallet(retestRun('social-alliance', take))
      const consulted = applyGeneralSocialMove(
        social,
        commandToken(social),
        'consult-alliance',
        [],
        {
          allianceId,
        }
      )
      return {
        run: scenario === 'dec9-consult-later' ? { ...consulted, phase: 'after-immunity' } : social,
        setup: { panel: 'social', allianceId },
      }
    }
    case 'dec9-finale-reveal':
      return { run: retestRun('finale', take) }
    case 'dec9-finale-home':
      return { run: loyalFinale(base) }
    default:
      return { run: base }
  }
}

export function dec9ShieldRun(base: Run, open: boolean): Run {
  return {
    ...postVote(base, 'kai', 'lux'),
    phase: open ? 'cocktail' : 'round-table',
    private: { ...base.private, betrayers: ['echo'], nightShieldIds: [] },
  }
}

export function dec9SoloResult(base: Run): Run {
  const { match, game } = fixChallenge(base, 'chainOfGreed', 4)
  const run: Run = { ...match, phase: 'safety' }
  const field = challengePlayers(run, game)
  const players = createChainOfGreedPlayers(
    field.map(({ avatar = '', ...player }) => ({ ...player, avatar })),
    mulberry32(28)
  )
  const [immune, leader, runnerUp, previous] = players
  previous.isEliminated = true
  const banks = { [immune.id]: 0, [leader.id]: 22_400, [runnerUp.id]: 21_200 }
  const final = rankSoloRushPlayers(banks, players, 3, [immune.id])
  const rawResults = { ...banks, [previous.id]: 4_450 }
  const standings = buildChainOfGreedStandings(
    players,
    rawResults,
    final.winnerIds,
    [[previous.id]],
    'solo'
  )
  const scores = scoreField(run, game, {
    score: rawResults[run.humanId],
    completion: {
      rawResults,
      authoritativeWinnerId: final.winnerIds[0],
      ...standings,
    },
  })
  return resolveChallenge(run, commandToken(run), scores, game.key)
}
