import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  aiChangeOfHeart,
  aiDepartureTarget,
  aiDoctorTarget,
  aiExtrasenseTarget,
  aiFatiguedTrial,
  aiSurveyGroup,
  aiWitchOrRedirect,
} from '../src/betrayals/castleRoleDecisions.ts'
import { createCastleJudgment } from '../src/betrayals/castleJudgment.ts'
import { CASTLE_ROLE_CATALOG, COLUMBUS_GROUP_SIZE } from '../src/betrayals/castleRoles.ts'
import { getSocialView } from '../src/betrayals/perception.ts'
import { applyRoleCoordinationMove, roleFollowUpFor } from '../src/betrayals/roleCoordination.ts'
import { roleConversationAdvice, validRoleAdvice } from '../src/betrayals/roleJudgment.ts'
import { roleAdviceCopy, roleJudgmentBg } from '../src/betrayals/roleJudgmentCopy.ts'
import { ROLE_STRATEGY_IDS, roleStrategyRole } from '../src/betrayals/roleStrategyRules.ts'
import { commandToken, startRun } from '../src/betrayals/run.ts'
import { resolutionPerspective } from '../src/betrayals/strategy.ts'

const player = { id: 'human', name: 'Human' }
const ids = [
  'mimi',
  'quinn',
  'rae',
  'zed',
  'dex',
  'remy',
  'jax',
  'ash',
  'sol',
  'vee',
  'bea',
  'lux',
  'kai',
]
const guests = [...ids, ...Array.from({ length: 11 }, (_, index) => 'guest-' + index)].map(
  (id) => ({ id, name: id })
)

function scene(role, { seed = 41, day = 5, advisor = 'mimi', otherRoles = [] } = {}) {
  const run = startRun(
    player,
    guests,
    { castleRoles: true },
    { id: 'role-judgment-qa', publicSeed: seed, roleSeed: 98 }
  )
  const betrayer = CASTLE_ROLE_CATALOG[role].faction === 'betrayer'
  const card = { guestId: 'human', roleId: role, status: 'ready' }
  if (role === 'dark-angel') card.boundBetrayerId = 'jax'
  return {
    ...run,
    day,
    phase: 'social',
    social: [
      pact(advisor, 'human'),
      ...(!betrayer
        ? [
            {
              day: 2,
              kind: 'reveal-castle-role',
              actorId: 'human',
              recipientId: advisor,
              disclosedRole: role,
            },
          ]
        : []),
    ],
    lastTable: { blind: false, tally: {}, banishedId: 'ash', tiedByDraw: false },
    private: {
      ...run.private,
      betrayers: betrayer ? ['human', advisor, 'ash', 'jax'] : ['ash', 'jax', 'vee', 'lux'],
      castleRoles: [card, ...otherRoles],
      humanConclaveGuestIds: betrayer ? [advisor] : undefined,
    },
  }
}

function pact(actorId, recipientId) {
  return { day: 2, kind: 'alliance', actorId, recipientId, accepted: true }
}

function attack(actorId, recipientId) {
  return { day: 4, kind: 'table-pressure', actorId, recipientId, tablePressure: 'campaign' }
}

function publicWitness(run, targetId) {
  return { ...run, lastTable: { ...run.lastTable, witnesses: [{ speakerId: 'rae', targetId }] } }
}

test('every Social role action records a private answer and every rendered line has Bulgarian copy', () => {
  for (const id of ROLE_STRATEGY_IDS) {
    const role = roleStrategyRole(id)
    let run = scene(role)
    if (role === 'medium') {
      run.seats = run.seats.map((seat) =>
        seat.id === 'remy' ? { ...seat, exit: { day: 4, cause: 'night' } } : seat
      )
    }
    if (id === 'columbus-share') {
      run.private.castleRoles[0] = {
        guestId: run.humanId,
        roleId: role,
        status: 'used',
        used: {
          roleId: role,
          day: 4,
          guestIds: ['remy', 'sol', 'jax', 'dex', 'zed'],
          hasBetrayer: true,
        },
      }
    }
    const option = roleFollowUpFor(run, 'mimi', true)?.strategies.find((idea) => idea.id === id)
    assert.ok(option, id)
    const result = applyRoleCoordinationMove(
      run,
      commandToken(run),
      'mimi',
      {
        kind: 'role-strategy',
        id,
        targetId: option.targetIds?.[0],
      },
      true
    )
    const receipt = result.social.at(-1)
    assert.equal(receipt.roleStrategyId, id)
    if (id === 'medium-consult') {
      assert.deepEqual(receipt.roleStrategyReturnReason, { kind: 'only' })
    } else {
      const advice = receipt.roleStrategyJudgment
      assert.ok(validRoleAdvice(advice, new Set(run.seats.map(({ id }) => id))), id)
      const output = roleAdviceCopy(id, advice, 'mimi')
      assert.ok(
        output.every((line) => roleJudgmentBg[line] && !line.includes('Discussed with')),
        id
      )
    }
    assert.deepEqual(getSocialView(result, 'mimi').at(-1), receipt, id)
    assert.equal(
      getSocialView(result, 'quinn').some(({ roleStrategyId }) => roleStrategyId === id),
      false,
      id
    )
    assert.deepEqual(result.private, run.private, id)
  }
})

test('credible evidence changes the real Last Will and Kamikaze decisions while connections can change advice', () => {
  const run = publicWitness(scene('last-will'), 'dex')
  assert.equal(aiDepartureTarget(run, 'mimi', ['dex', 'remy'], 'last-will'), 'dex')
  assert.equal(aiDepartureTarget(run, 'mimi', ['dex', 'remy'], 'kamikaze'), 'dex')
  const bonded = { ...run, social: [...run.social, pact('mimi', 'dex')] }
  assert.equal(roleConversationAdvice(bonded, 'mimi', 'will-reveal', 'dex').reaction, 'urge')
  const defense = roleConversationAdvice(bonded, 'mimi', 'kamikaze-pick', 'dex')
  assert.deepEqual([defense.reaction, defense.reason, defense.subjectId], ['hold', 'ally', 'dex'])
  assert.notEqual(aiDepartureTarget(bonded, 'mimi', ['dex', 'remy'], 'kamikaze'), 'dex')
})

test('a guest remembers a broken pact and can move a prior recommendation when a new account backs it', () => {
  const medium = scene('medium')
  const pledge = roleConversationAdvice(medium, 'mimi', 'medium-promise', 'mimi')
  assert.deepEqual([pledge.reaction, pledge.reason], ['urge', 'promise'])
  const breach = {
    day: 4,
    kind: 'vote-plan',
    actorId: 'human',
    recipientId: 'mimi',
    suspectId: 'jax',
    accepted: true,
    pledgeResult: { actor: false, recipient: true },
  }
  const betrayed = roleConversationAdvice(
    { ...medium, social: [...medium.social, breach] },
    'mimi',
    'medium-promise',
    'mimi'
  )
  assert.deepEqual([betrayed.reaction, betrayed.reason], ['hold', 'broken'])

  const extrasense = scene('extrasense')
  const acted = applyRoleCoordinationMove(
    extrasense,
    commandToken(extrasense),
    'mimi',
    { kind: 'role-strategy', id: 'extrasense-check', targetId: 'remy' },
    true
  )
  const changed = publicWitness({ ...acted, day: 6 }, 'dex')
  const advice = roleConversationAdvice(changed, 'mimi', 'extrasense-check', 'dex')
  assert.equal(advice.previousId, 'remy')
  assert.equal(advice.reason, 'witness')
  assert.equal(acted.social.at(-1).roleStrategyJudgment.subjectId, 'remy')
})

test('two observers can read the same rescue differently and the Witch can act on a threatened friend', () => {
  const run = scene('good-witch')
  const risk = {
    ...run,
    lastTable: { ...run.lastTable, campaigns: [{ speakerId: 'remy', targetId: 'quinn' }] },
    social: [...run.social, pact('mimi', 'remy')],
  }
  assert.equal(roleConversationAdvice(risk, 'mimi', 'good-witch-protect').subjectId, 'remy')
  assert.equal(roleConversationAdvice(risk, 'quinn', 'good-witch-protect').reaction, 'hold')
  assert.equal(aiWitchOrRedirect(risk, 'mimi', 'good-witch'), true)
  assert.equal(aiDoctorTarget(risk, 'mimi', ['remy', 'quinn']), 'remy')
})

test('Fatigued chooses for current danger and Change of Heart can stay for a dependable ally', () => {
  const tired = scene('fatigued')
  const campaign = {
    ...tired,
    lastTable: { ...tired.lastTable, campaigns: [{ speakerId: 'mimi', targetId: 'dex' }] },
  }
  assert.equal(aiFatiguedTrial(campaign, 'mimi'), 'safety')
  const cornered = { ...campaign, social: [...campaign.social, attack('rae', 'mimi')] }
  assert.equal(aiFatiguedTrial(cornered, 'mimi'), 'immunity')
  const change = scene('change-of-heart', { day: 7 })
  const defended = {
    ...change,
    social: [...change.social, { ...attack('human', 'mimi'), day: 6, tablePressure: 'defense' }],
  }
  assert.equal(aiChangeOfHeart(defended, 'mimi'), false)
})

test('Columbus proposes five distinct guests and Extrasense can recheck a stale reading with new evidence', () => {
  const run = publicWitness(scene('columbus'), 'dex')
  const group = aiSurveyGroup(
    run,
    'mimi',
    ids.filter((id) => id !== 'mimi')
  )
  assert.equal(group.length, COLUMBUS_GROUP_SIZE)
  assert.equal(new Set(group).size, COLUMBUS_GROUP_SIZE)
  assert.equal(group[0], 'dex')
  const reading = { roleId: 'extrasense', day: 2, targetId: 'dex', hasRole: false }
  const checked = {
    ...run,
    private: {
      ...run.private,
      castleRoles: [
        {
          guestId: 'mimi',
          roleId: 'extrasense',
          status: 'used',
          extrasenseReadings: [reading],
          used: reading,
        },
      ],
    },
  }
  assert.equal(aiExtrasenseTarget(checked, 'mimi', ['dex', 'remy']), 'dex')
})

test('unseen votes, shields, conversations, and private readings cannot affect a recommendation', () => {
  const base = scene('extrasense')
  const run = { ...base, lastTable: { ...base.lastTable, blind: true, tally: { ash: 4, remy: 2 } } }
  const reading = { roleId: 'extrasense', day: 4, targetId: 'remy', hasRole: true }
  const secret = {
    ...run,
    lastTable: {
      ...run.lastTable,
      tally: { ash: 4, dex: 2 },
      revealedBallots: [{ voterId: 'jax', targetId: 'dex' }],
    },
    private: {
      ...run.private,
      nightShieldIds: ['remy'],
      castleRoles: [
        {
          guestId: run.humanId,
          roleId: 'extrasense',
          status: 'used',
          used: reading,
          extrasenseReadings: [reading],
        },
      ],
    },
    social: [...run.social, pact('quinn', 'remy')],
  }
  assert.deepEqual(resolutionPerspective(secret, 'mimi', ['remy', 'dex']).publicTally, {})
  assert.equal(resolutionPerspective(secret, 'mimi', ['remy', 'dex']).revealedBallots, undefined)
  assert.deepEqual(
    createCastleJudgment(secret, 'mimi').rank('extrasense', ['remy', 'dex']),
    createCastleJudgment(run, 'mimi').rank('extrasense', ['remy', 'dex'])
  )
  assert.equal(
    roleFollowUpFor(secret, 'mimi', true).question.targetId,
    roleFollowUpFor(run, 'mimi', true).question.targetId
  )
})

test('a guest under pressure can act on a grudge but a verified cause has priority in a close vote', () => {
  const impulsiveResults = new Set()
  for (let seed = 0; seed < 80; seed++) {
    const run = scene('kamikaze', { seed })
    const pressured = { ...run, social: [...run.social, attack('remy', 'mimi')] }
    const judgment = createCastleJudgment(pressured, 'mimi')
    impulsiveResults.add(judgment.closeVote(['dex', 'remy']))
    const verified = {
      ...pressured,
      private: {
        ...pressured.private,
        castleRoles: [
          ...pressured.private.castleRoles,
          {
            roleId: 'last-will',
            guestId: 'sol',
            status: 'used',
            used: { roleId: 'last-will', day: run.day, targetId: 'dex', allegiance: 'betrayer' },
          },
        ],
      },
    }
    assert.equal(createCastleJudgment(verified, 'mimi').closeVote(['remy', 'dex']), 'dex')
  }
  assert.deepEqual(impulsiveResults, new Set(['remy', undefined]))
})

test('a Betrayer can steer attention away from a known teammate without exposing the alliance', () => {
  const run = publicWitness(scene('last-will', { advisor: 'quinn' }), 'dex')
  let holds = 0
  for (let seed = 0; seed < 40; seed++) {
    const deception = {
      ...run,
      publicSeed: seed,
      private: { ...run.private, betrayers: ['quinn', 'dex'] },
    }
    const reply = roleConversationAdvice(deception, 'quinn', 'will-reveal', 'dex')
    if (reply.reaction === 'hold') {
      holds++
      assert.equal(reply.reason, 'thin')
      assert.doesNotMatch(
        roleAdviceCopy('will-reveal', reply, 'quinn').join(' '),
        /teammate|Betrayer/
      )
    }
  }
  assert.ok(holds > 15 && holds < 40)
  const honest = roleConversationAdvice(run, 'quinn', 'will-reveal', 'dex')
  assert.equal(honest.reaction, 'urge')
})
