import { generateSecretCode } from '../../components/CodeBreakerComp/codeBreakerLogic'
import { retestRun } from './retestScenarios'
import { prepareRolePlaytest } from './rolePlaytestScenarios'
import { commandToken, type Run } from '../run'
import { revealCastleRole } from '../roleDisclosure'
import { recordSocialWallet } from '../socialResources'
import { challengeGame, challengeSeed } from '../challengeRotation'
import { mulberry32 } from '../../store/rng'
import {
  createRowStream,
  rollMysteryEffect,
} from '../../minigames/crystalPathShattered/shatteredLogic'
import {
  settleHandoffs,
  spinAbyss,
  startAbyss,
} from '../../minigames/socialChallenges/abyss/abyssRules'

export const fixRetestChecks = [
  {
    title: 'Season intro portraits',
    steps:
      'Watch the faces appear and crack in the Haunting intro. The art should keep moving smoothly.',
    cases: [['intro-portraits', 'Watch the portrait reveal']],
  },
  {
    title: 'Victorian Skip',
    steps:
      'Compare Skip in the credits and intro portrait preview. Both use the same Victorian plaque and exit the scene when pressed.',
    cases: [['credits-skip', 'Open the credits']],
  },
  {
    title: 'Forest banishment',
    steps:
      'Watch Dex walk away. His portrait should turn grayscale and receive a Banished stamp while his role stays sealed.',
    cases: [['forest-exile', 'Watch a forest banishment']],
  },
  {
    title: 'Crystal Path',
    steps:
      'Pick the first turn and use a hint to see the +10s penalty. Make a wrong move, then watch the camera follow the next guest and try the spectator speed control.',
    cases: [['crystal-standard', 'Play Crystal Path']],
  },
  {
    title: 'Vault Cracker',
    steps:
      'The combination is shown in this preview. Submit it and check that the vault opens before the rankings appear.',
    cases: [['vault-opening', 'Crack the vault']],
  },
  {
    title: 'Reverse Time',
    steps:
      'Start at a completed last-place result. Keep the score or claim one replay with the simulated reward.',
    cases: [['challenge-rewind', 'Open a last-place result']],
  },
  {
    title: 'Deck of Darkness',
    steps:
      'In Endless, play a few rounds and compare the AI field’s lives and scores. Opponents should remember pairs and survive much longer.',
    cases: [['darkness-endless', 'Play Deck of Darkness Endless']],
  },
  {
    title: 'Finale roster',
    steps:
      'Check the final Betrayer names on the TV and the matching role badges on their portraits.',
    cases: [['finale-roster', 'Open the settled finale']],
  },
  {
    title: 'Extrasense',
    steps:
      'Choose Share Extrasense reading, pick Dex, and execute. You can also answer the question Mimi asks. Open My Pulse and look under Intel for both dated readings.',
    cases: [['extrasense-intel', 'Open Extrasense in Social']],
  },
  {
    title: 'Doctor requests',
    steps:
      'Choose Ask for protection, pick yourself or another guest, and execute. Sol has claimed to be the Doctor. His claim appears in Intel.',
    cases: [['doctor-claim', 'Ask Sol for protection']],
  },
  {
    title: 'Private role strategy',
    steps:
      'As Medium, ask who should return and read Mimi’s opinion in Castle Wire, or pledge to revive her if she is murdered. As Illusionist, open the Inbox and answer Mimi’s request to redirect the letter. Your reply should move to History.',
    cases: [
      ['medium-strategy', 'Open Medium planning cards'],
      ['illusionist-inbox', 'Read an Illusionist request'],
    ],
  },
  {
    title: 'Opening challenge rotation',
    steps:
      'Open the first Immunity Challenge with the full cast. Then try Hold the Wall in its earliest eligible slot on Day 4.',
    cases: [
      ['day-one-challenge', 'Open Day 1 Majority Rules'],
      ['day-four-wall', 'Open Day 4 Hold the Wall'],
    ],
  },
  {
    title: 'Risk Wheel Abyss',
    steps:
      'The first spin leads straight to a handoff. Pass the balance to the first guest, then scroll the transfers and start the playoff. The wheel should wait for you.',
    cases: [['abyss-playoff', 'Play a seeded Abyss tie']],
  },
  {
    title: 'Chain of Greed',
    steps:
      'This preview uses 12-second Solo Rush rounds. At the recaps, check the Out markers and the three-round schedule.',
    cases: [['chain-solo', 'Play three short Solo Rush rounds']],
  },
  {
    title: 'Hold for a profile',
    steps:
      'Go back to the castle, then hold a guest portrait. Check the full name, age, city and occupation. Your vote selection should stay as it was.',
    cases: [['roster-hold', 'Open the Round Table roster']],
  },
  {
    title: 'QuickTap Seasons',
    steps:
      'Tap quickly and try dragging around the target. Score, season, time and the tap area should stay put.',
    cases: [['quicktap-stable', 'Play QuickTap Seasons']],
  },
  {
    title: 'Counter from the Inbox',
    steps:
      'Quinn wants to vote for Dex. Choose Counter in Social, pitch another guest, then reopen Inbox to check the original offer moved to history.',
    cases: [['inbox-counter', 'Open Quinn’s vote offer']],
  },
  {
    title: 'Capitalization familiarity',
    steps:
      'Compare the same field on France, Kenya, Guyana, Mozambique, or an Oceania country. See each wrong guess, each hint elimination and the final reply. Play an actual match to check that the country draw changes.',
    cases: [
      ['capitalization-ai', 'Compare rival guesses'],
      ['capitalization-live', 'Play a fresh Capitalization match'],
    ],
  },
  {
    title: 'Crystal Path Infinity',
    steps:
      'Follow the preview steps to a guaranteed Shield tile. Check that steps react quickly and the five-second shield starts after the reveal closes.',
    cases: [['infinity-shield', 'Try an Infinity Shield tile']],
  },
] as const

export type FixRetestId = (typeof fixRetestChecks)[number]['cases'][number][0]

export const seasonFixes = {
  'extrasense-intel': { panel: 'social', guestId: 'mimi' },
  'doctor-claim': { panel: 'social', guestId: 'sol' },
  'medium-strategy': { panel: 'social', guestId: 'mimi' },
  'illusionist-inbox': { panel: 'inbox' },
  'day-one-challenge': {},
  'day-four-wall': { challengeKey: 'holdWall' },
  'inbox-counter': { panel: 'inbox' },
  'roster-hold': {},
  'finale-roster': {},
} as const

export function isSeasonFix(id: FixRetestId): id is keyof typeof seasonFixes {
  return Object.hasOwn(seasonFixes, id)
}

export function prepareSeasonFix(run: Run, id: keyof typeof seasonFixes): Run {
  if (id === 'roster-hold') return run
  if (id === 'finale-roster') return { ...run, presentation: [] }
  if (id === 'day-one-challenge' || id === 'day-four-wall')
    return { ...run, day: id === 'day-one-challenge' ? 1 : 4, phase: 'immunity' }
  const day = 4
  const social: Run = {
    ...run,
    day,
    phase: 'social',
    options: { ...run.options, castleRoles: true, realityMode: 'tv' },
    private: { ...run.private, betrayers: ['ash', 'jax', 'rae', 'quinn'], castleRoles: [] },
  }
  social.socialWallets = recordSocialWallet(social, run.humanId, {
    energy: 15,
    influence: 100,
    info: 200,
  })
  if (id === 'inbox-counter') {
    return {
      ...social,
      phase: 'after-immunity',
      dayFlow: { day, castleDay: true },
      votePlans: { day, kind: 'offers', contacts: [{ speakerId: 'quinn', targetId: 'dex' }] },
    }
  }
  if (id === 'doctor-claim') {
    return {
      ...social,
      private: {
        ...social.private,
        castleRoles: [{ guestId: 'sol', roleId: 'doctor', status: 'ready' }],
      },
      social: [
        { day: 1, kind: 'rapport', actorId: run.humanId, recipientId: 'sol' },
        {
          day,
          kind: 'ask-special-role',
          actorId: run.humanId,
          recipientId: 'sol',
          roleClaim: 'doctor',
        },
      ],
    }
  }
  if (id === 'medium-strategy') return prepareRolePlaytest(run, 'medium-record').run
  if (id === 'illusionist-inbox') return prepareRolePlaytest(run, 'illusionist-inbox').run
  const reading = {
    roleId: 'extrasense',
    day: 3,
    targetId: 'dex',
    hasRole: false,
  } as const
  const withRole: Run = {
    ...social,
    private: {
      ...social.private,
      castleRoles: [
        {
          guestId: run.humanId,
          roleId: 'extrasense',
          status: 'used',
          used: reading,
          extrasenseReadings: [reading, { ...reading, day: 2, hasRole: true }],
        },
      ],
    },
    social: [
      { day, kind: 'vote-plan', actorId: 'mimi', recipientId: run.humanId, suspectId: 'dex' },
    ],
  }
  return revealCastleRole(withRole, commandToken(withRole), 'mimi', true)
}

export function fixChallenge(run: Run, key: string, field: number) {
  const match: Run = {
    ...run,
    phase: 'immunity',
    seats: run.seats.map((seat, index) =>
      index < field
        ? { ...seat, exit: undefined }
        : { ...seat, exit: { day: 1, cause: 'banished' } }
    ),
  }
  const game = challengeGame(match, key)
  if (game?.key !== key) throw new Error('Unplayable retest challenge: ' + key)
  return { match, game }
}

export function abyssPlaytestSeed(ids: string[]) {
  const [human, recipient] = ids
  for (let seed = 1; seed <= 4000; seed += 1) {
    const afterSpin = spinAbyss(startAbyss(ids, seed, human))
    if (afterSpin.phase !== 'handoff') continue
    const verdict = settleHandoffs(afterSpin, () => 0, recipient)
    if (verdict.playoff.includes(human)) return seed
  }
  throw new Error('Abyss playtest tie could not be seeded')
}

export function infinityShieldPlaytest() {
  for (let seed = 1; seed <= 200; seed += 1) {
    if (rollMysteryEffect(mulberry32(seed ^ 0x9e3779b9)) !== 'shield_5s') continue
    const rows = createRowStream(mulberry32(seed)).take(8)
    const mysteryIndex = rows.findIndex(({ hasMystery }) => hasMystery)
    if (mysteryIndex >= 0)
      return { seed, steps: rows.slice(0, mysteryIndex).map(({ safeSide }) => safeSide) }
  }
  throw new Error('Infinity playtest shield could not be seeded')
}

export function fixCaseNote(scenario: FixRetestId, take: string) {
  if (scenario === 'vault-opening') {
    const { match } = fixChallenge(retestRun('darkness', take), 'logicLocks', 8)
    return 'Preview combination ' + generateSecretCode(challengeSeed(match)).join('')
  }
  if (scenario === 'infinity-shield') {
    const { steps } = infinityShieldPlaytest()
    return 'Step ' + steps.join(', ') + ', then tap the center tile for Shield.'
  }
}
