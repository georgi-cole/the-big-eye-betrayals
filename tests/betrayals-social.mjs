import assert from 'node:assert/strict'
import { test } from 'node:test'
import { castleSocialMoment, playCastleChoice } from '../src/betrayals/castleLife.ts'
import { advanceDayBeat } from '../src/betrayals/daySocial.ts'
import { backgroundFollowUp } from '../src/betrayals/backgroundConversation.ts'
import { resolveChallenge } from '../src/betrayals/challenges.ts'
import {
  applyCastleAllianceChange,
  applyGeneralSocialMove,
} from '../src/betrayals/generalSocial.ts'
import { castleAlliances } from '../src/betrayals/allianceRecords.ts'
import { allianceConsultationReply } from '../src/betrayals/allianceConsultation.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import {
  acknowledgeRole,
  advancePreparation,
  commandToken,
  eligibleBanishmentTargets,
  PHASES,
  startRun,
} from '../src/betrayals/run.ts'
import { intendsToEnd } from '../src/betrayals/settlement.ts'
import {
  applySocialMove,
  betrayerSocialContacts,
  getSocialView,
  hasAlliance,
  hasSocialStrain,
  latestPact,
  latestPublicCover,
  rapport,
} from '../src/betrayals/social.ts'
import {
  CASTLE_EXPLORATION_INFO,
  EAVESDROP_INFO,
  rechargeSocialEnergy,
  recordSocialWallet,
  socialWalletFor,
} from '../src/betrayals/socialResources.ts'
import {
  chooseTarget,
  rankedTargets,
  resolutionPerspective,
  strongestCase,
} from '../src/betrayals/strategy.ts'
import { buildTableBallots, listenToTable, resolveTable } from '../src/betrayals/table.ts'

function createRun(realityMode = 'tv') {
  const run = startRun(
    { id: 'human', name: 'Human' },
    Array.from({ length: 24 }, (_, index) => ({ id: 'ai-' + index, name: 'Player ' + index })),
    { realityMode },
    { id: 'social', roleSeed: 514, publicSeed: 319 }
  )
  const dawn = acknowledgeRole(run, commandToken(run))
  return advancePreparation(dawn, commandToken(dawn))
}

function exchange(run, actorId, recipientId, kind, suspectId) {
  return applySocialMove(run, commandToken(run), { actorId, recipientId, kind, suspectId })
}

test('known Betrayers can privately coordinate before an open Round Table', () => {
  const start = createRun('off')
  const [actor, peer, hidden, ...loyals] = start.seats.map(({ id }) => id)
  const withTeam = {
    ...start,
    private: {
      ...start.private,
      betrayers: [actor, peer, hidden],
      hiddenBetrayerIds: [hidden],
      humanConclaveGuestIds: [actor, hidden],
    },
  }
  assert.deepEqual(betrayerSocialContacts(withTeam), [])
  assert.strictEqual(exchange(withTeam, actor, peer, 'keep-distance'), withTeam)
  const known = {
    ...withTeam,
    private: { ...withTeam.private, humanConclaveGuestIds: [actor, peer, hidden] },
  }
  const funded = { ...known, socialWallets: recordSocialWallet(known, actor, { influence: 8 }) }
  assert.deepEqual(betrayerSocialContacts(funded), [peer])
  for (const kind of ['question', 'ask-about', 'share-suspicion', 'defend-guest']) {
    assert.strictEqual(exchange(funded, actor, peer, kind, loyals[0]), funded)
    assert.strictEqual(exchange(funded, peer, actor, kind, loyals[0]), funded)
  }
  assert.notStrictEqual(exchange(funded, actor, hidden, 'question', loyals[0]), funded)
  const night = { ...funded, phase: 'night' }
  assert.deepEqual(betrayerSocialContacts(night), [peer])
  assert.strictEqual(exchange(night, actor, peer, 'arrange-cover'), night)
  const cocktail = {
    ...funded,
    phase: 'cocktail',
    castleMoments: [
      { day: funded.day, scene: 'back-of-the-room', contactId: peer, subjectId: loyals[0] },
    ],
    lastTable: { blind: false, revealedBallots: [] },
  }
  assert.deepEqual(
    castleSocialMoment(cocktail).options.map(({ action }) => action),
    ['debrief']
  )
  assert.strictEqual(playCastleChoice(cocktail, commandToken(cocktail), 'question'), cocktail)
  assert.strictEqual(exchange(funded, actor, hidden, 'keep-distance'), funded)
  assert.strictEqual(exchange(funded, actor, loyals[0], 'keep-distance'), funded)
  assert.strictEqual(exchange(funded, peer, actor, 'keep-distance'), funded)

  const ranked = rankedTargets(resolutionPerspective(funded, peer, loyals), 'case')
  const [usualSuspect, diversion] = ranked
  const planned = exchange(funded, actor, peer, 'plan-diversion', diversion)
  assert.equal(planned.social.at(-1)?.accepted, true)
  assert.equal(socialWalletFor(planned, actor).influence, 0)
  assert.equal(
    chooseTarget(resolutionPerspective(planned, peer, [usualSuspect, diversion]), 'case'),
    diversion
  )
  assert.deepEqual(getSocialView(planned, diversion), [])
  const distant = exchange(planned, actor, peer, 'keep-distance')
  assert.equal(distant.social.at(-1)?.accepted, true)
  assert.strictEqual(exchange(distant, actor, peer, 'keep-distance'), distant)

  const covered = exchange(funded, actor, peer, 'arrange-cover')
  assert.equal(covered.social.at(-1)?.accepted, true)
  assert.equal(socialWalletFor(covered, actor).influence, 3)
  assert.equal(latestPublicCover(covered.social, actor, peer, funded.day), 'arrange-cover')
  const openCase = (run) => ({
    ...run,
    phase: 'round-table',
    tableArguments: [
      { speakerId: loyals[0], targetId: actor, tone: 'careful', basis: 'impression' },
    ],
  })
  const table = openCase(covered)
  const defense = listenToTable(table, commandToken(table)).tableArguments[1]
  assert.equal(defense.speakerId, peer)
  assert.equal(defense.targetId, actor)
  assert.equal(defense.stance, 'defend')
  assert.deepEqual(getSocialView(covered, loyals[0]), [])
  const switched = exchange(covered, actor, peer, 'keep-distance')
  assert.equal(latestPublicCover(switched.social, actor, peer, funded.day), 'keep-distance')
  const newTable = openCase(switched)
  const remaining = listenToTable(newTable, commandToken(newTable)).tableArguments
  assert.ok(
    !remaining.some(
      ({ speakerId, targetId, stance }) =>
        speakerId === peer && targetId === actor && stance === 'defend'
    )
  )
  const retaliation = (run) => ({
    ...run,
    private: {
      ...run.private,
      betrayerConfrontations: [
        { guestId: peer, day: run.day, choice: 'call-their-bluff', outcome: 'retaliates' },
      ],
    },
  })
  const strained = retaliation(funded)
  assert.equal(exchange(strained, actor, peer, 'arrange-cover').social.at(-1)?.accepted, false)
  assert.equal(
    exchange(strained, actor, peer, 'plan-diversion', diversion).social.at(-1)?.accepted,
    false
  )
  assert.equal(exchange(strained, actor, peer, 'keep-distance').social.at(-1)?.accepted, true)
  const canceledCover = retaliation(table)
  assert.ok(
    !listenToTable(canceledCover, commandToken(canceledCover)).tableArguments.some(
      ({ speakerId, targetId, stance }) =>
        speakerId === peer && targetId === actor && stance === 'defend'
    )
  )
  const saved = new Map()
  const storage = {
    getItem: (key) => saved.get(key),
    setItem: (key, value) => saved.set(key, value),
  }
  saveRun(storage, 'test', distant)
  const resumed = restoreRun(storage, 'test')
  assert.equal(resumed.status, 'ready')
  assert.equal(resumed.run.social.at(-1)?.kind, 'keep-distance')
})

test('the castle actions spend or conserve Energy, improve group rapport, and save with the run', () => {
  const run = createRun()
  const [actor, first, second, outsider] = run.seats.map(({ id }) => id)
  const token = commandToken(run)
  assert.strictEqual(applyGeneralSocialMove(run, token, 'group-chat', [first, first]), run)
  assert.strictEqual(applyGeneralSocialMove(run, token, 'group-chat', [first]), run)
  const group = applyGeneralSocialMove(run, token, 'group-chat', [first, second])
  assert.equal(socialWalletFor(group, actor).energy, socialWalletFor(run, actor).energy - 2)
  assert.equal(socialWalletFor(group, actor).influence, 4)
  assert.ok(rapport(group.social, actor, first) > 0 && rapport(group.social, second, actor) > 0)
  assert.equal(getSocialView(group, outsider).length, 0)
  assert.strictEqual(
    applyGeneralSocialMove(group, commandToken(group), 'group-chat', [first, outsider]),
    group
  )
  assert.strictEqual(applyGeneralSocialMove(group, token, 'lay-low'), group)
  const quiet = applyGeneralSocialMove(group, commandToken(group), 'lay-low')
  assert.deepEqual(socialWalletFor(quiet, actor), socialWalletFor(group, actor))
  const explored = applyGeneralSocialMove(quiet, commandToken(quiet), 'explore-castle')
  assert.equal(socialWalletFor(explored, actor).info, CASTLE_EXPLORATION_INFO)
  assert.equal(socialWalletFor(explored, actor).energy, socialWalletFor(quiet, actor).energy - 1)
  const sealed = { ...explored, phase: 'table-reveal' }
  assert.strictEqual(applyGeneralSocialMove(sealed, commandToken(sealed), 'lay-low'), sealed)
  let raw = ''
  const storage = {
    setItem: (_key, value) => {
      raw = value
    },
    getItem: () => raw,
  }
  saveRun(storage, 'test', explored)
  assert.deepEqual(restoreRun(storage, 'test'), { status: 'ready', run: JSON.parse(raw) })
})

test('trusted guests can agree to a personal pact during preparation', () => {
  const run = createRun()
  const [actor, peer] = run.seats.map(({ id }) => id)
  const bonded = exchange(run, actor, peer, 'rapport')
  const allied = exchange(bonded, actor, peer, 'alliance')
  assert.ok(hasAlliance(allied.social, actor, peer))
  const sealed = { ...bonded, phase: 'round-table' }
  assert.strictEqual(exchange(sealed, actor, peer, 'alliance'), sealed)
})

test('alliance groups require consent, keep advice private, and let the leader manage membership', () => {
  const run = createRun()
  const [actor, first, second, prospect, outsider] = run.seats.map(({ id }) => id)
  const startGroup = (state) =>
    applyGeneralSocialMove(state, commandToken(state), 'found-alliance', [first, second])
  const refused = startGroup(run)
  assert.deepEqual(refused.social.at(-1).declinedIds, [first, second])
  assert.equal(castleAlliances(refused.social).length, 0)
  assert.equal(getSocialView(refused, first).length, 0)
  let ready = [first, second, prospect].reduce(
    (state, guest) => exchange(state, actor, guest, 'rapport'),
    run
  )
  ready = exchange(ready, first, prospect, 'rapport')
  const group = startGroup(ready)
  const [{ id }] = castleAlliances(group.social)
  assert.ok(hasAlliance(getSocialView(group, second), first, second))
  assert.ok(!getSocialView(group, outsider).some((entry) => entry.alliance))
  const consult = (state) =>
    applyGeneralSocialMove(state, commandToken(state), 'consult-alliance', [], {
      allianceId: id,
      subjectId: outsider,
    })
  const advice = consult(group)
  assert.equal(advice.social.filter(({ kind }) => kind === 'consult-alliance').length, 2)
  assert.ok(!getSocialView(advice, outsider).length)
  const table = { ...group, phase: 'round-table' }
  assert.strictEqual(consult(table), table)
  assert.strictEqual(startGroup({ ...table }).social, table.social)
  const renamed = applyCastleAllianceChange(
    advice,
    commandToken(advice),
    id,
    'rename',
    'The Gallery'
  )
  assert.equal(castleAlliances(renamed.social)[0].name, 'The Gallery')
  const joined = applyCastleAllianceChange(renamed, commandToken(renamed), id, 'invite', prospect)
  assert.ok(hasAlliance(getSocialView(joined, prospect), prospect, second))
  const removed = applyCastleAllianceChange(joined, commandToken(joined), id, 'remove', second)
  assert.ok(!hasAlliance(getSocialView(removed, second), actor, second))
  assert.ok(hasAlliance(removed.social, actor, first))
  const dissolved = applyCastleAllianceChange(removed, commandToken(removed), id, 'dissolve')
  assert.equal(castleAlliances(getSocialView(dissolved, first)).length, 0)
})

test('known teammates found a private Conclave alliance and plan a public banishment', () => {
  const run = createRun()
  const [actor, first, second, outsider, concealed] = run.seats.map(({ id }) => id)
  const ready = {
    ...run,
    phase: 'social',
    private: {
      ...run.private,
      betrayers: [actor, first, second, concealed],
      hiddenBetrayerIds: [concealed],
      humanConclaveGuestIds: [actor, first, second],
    },
  }
  const founding = applyGeneralSocialMove(ready, commandToken(ready), 'found-alliance', [first])
  const [group] = castleAlliances(founding.social)
  assert.ok(group.conclave)
  assert.deepEqual(group.memberIds, [actor, first])
  assert.equal(getSocialView(founding, second).length, 0)
  assert.strictEqual(
    applyCastleAllianceChange(founding, commandToken(founding), group.id, 'invite', outsider),
    founding
  )
  const joined = applyCastleAllianceChange(
    founding,
    commandToken(founding),
    group.id,
    'invite',
    second
  )
  assert.deepEqual(castleAlliances(joined.social)[0].memberIds, [actor, first, second])
  assert.strictEqual(
    applyGeneralSocialMove(joined, commandToken(joined), 'consult-alliance', [], {
      allianceId: group.id,
    }),
    joined
  )
  const plan = (run, subjectId, allianceId) =>
    applyGeneralSocialMove(run, commandToken(run), 'secret-meeting', [], {
      agenda: 'banish',
      allianceId,
      subjectId,
    })
  assert.strictEqual(plan(joined, first, group.id), joined)
  assert.strictEqual(plan(joined, outsider), joined)
  const planned = plan(joined, outsider, group.id)
  const entries = planned.social.filter(({ kind }) => kind === 'secret-meeting')
  assert.deepEqual(
    entries.map(({ recipientId }) => recipientId),
    [first, second]
  )
  assert.ok(
    entries.every(({ suspectId, meeting }) => suspectId === outsider && meeting.agenda === 'banish')
  )
  assert.ok(!getSocialView(planned, outsider).some(({ meeting, alliance }) => meeting || alliance))
  assert.ok(!getSocialView(planned, concealed).some(({ meeting, alliance }) => meeting || alliance))
  const saved = new Map()
  const storage = {
    getItem: (key) => saved.get(key),
    setItem: (key, value) => saved.set(key, value),
  }
  saveRun(storage, 'test', planned)
  const restored = restoreRun(storage, 'test')
  assert.equal(restored.status, 'ready')
  assert.ok(castleAlliances(restored.run.social)[0].conclave)
  assert.deepEqual(
    restored.run.social.filter(({ kind }) => kind === 'secret-meeting'),
    entries
  )
})

test('Conclave agendas stack with a vote plan, with one revision and an immunity replacement', () => {
  const run = createRun()
  const [actor, first, second, target, alternate, reserve] = run.seats.map(({ id }) => id)
  const group = {
    ...run,
    phase: 'social',
    private: {
      ...run.private,
      betrayers: [actor, first, second],
      humanConclaveGuestIds: [actor, first, second],
    },
    social: [
      {
        kind: 'found-alliance',
        day: run.day,
        actorId: actor,
        recipientId: actor,
        accepted: true,
        alliance: {
          id: 'group',
          name: 'Conclave',
          conclave: true,
          leaderId: actor,
          memberIds: [actor, first, second],
        },
      },
      ...Array.from({ length: 5 }, () => ({
        kind: 'rapport',
        day: run.day,
        actorId: actor,
        recipientId: first,
      })),
    ],
    socialWallets: recordSocialWallet(run, actor, { energy: 15 }),
  }
  const meet = (state, agenda, subjectId, allianceId = 'group') =>
    applyGeneralSocialMove(state, commandToken(state), 'secret-meeting', [], {
      agenda,
      allianceId,
      subjectId,
    })
  const plan = meet(group, 'banish', target)
  assert.notStrictEqual(plan, group)
  assert.strictEqual(meet(plan, 'banish', target), plan)

  let combined = plan
  for (const agenda of ['warn', 'cover', 'night']) {
    const next = meet(combined, agenda)
    assert.notStrictEqual(next, combined, agenda)
    assert.strictEqual(meet(next, agenda), next, agenda)
    assert.strictEqual(
      meet(next, agenda, undefined, ''),
      next,
      'public scope cannot reset the limit'
    )
    combined = next
  }
  assert.equal(socialWalletFor(combined, actor).energy, socialWalletFor(group, actor).energy - 4)
  assert.equal(latestPublicCover(combined.social, actor, first, run.day), 'arrange-cover')

  // Test which meeting can influence the ballot even when every pitch is accepted.
  const caseFor = (state, id) => {
    const perspective = resolutionPerspective(state, first, [id])
    return strongestCase({
      ...perspective,
      ownConversations: perspective.ownConversations.map((entry) =>
        entry.kind === 'secret-meeting' ? { ...entry, accepted: true } : entry
      ),
      evidence: new Map(),
    })
  }
  assert.equal(caseFor(combined, target), 0.34)
  const revised = meet(combined, 'cut-loose', second)
  assert.notStrictEqual(revised, combined)
  assert.equal(caseFor(revised, target), 0)
  assert.equal(caseFor(revised, second), 0.34)
  assert.strictEqual(meet(revised, 'banish', alternate), revised)

  const afterImmunity = { ...revised, phase: 'after-immunity', immunityId: second }
  assert.strictEqual(meet(afterImmunity, 'banish', target), afterImmunity)
  const replaced = meet(afterImmunity, 'banish', reserve)
  assert.notStrictEqual(replaced, afterImmunity)
  assert.equal(caseFor(replaced, second), 0)
  assert.equal(caseFor(replaced, reserve), 0.34)
  const again = { ...replaced, immunityId: reserve }
  assert.strictEqual(meet(again, 'banish', alternate), again)

  const tomorrow = { ...replaced, phase: 'social', day: run.day + 1, immunityId: undefined }
  assert.notStrictEqual(meet(tomorrow, 'warn'), tomorrow)
  assert.notStrictEqual(meet(tomorrow, 'banish', target), tomorrow)
})

test('an alliance forms with consenting guests and a second group can form the same day', () => {
  const start = createRun()
  const [actor, one, two, three, four, refused, five, six] = start.seats.map(({ id }) => id)
  const ready = {
    ...start,
    social: [one, two, three, four, five, six].map((recipientId) => ({
      actorId: actor,
      recipientId,
      day: start.day,
      kind: 'rapport',
    })),
    socialWallets: recordSocialWallet(start, actor, { energy: 15 }),
  }
  const found = (state, guests) =>
    applyGeneralSocialMove(state, commandToken(state), 'found-alliance', guests)
  const first = found(ready, [one, two, three, four, refused])
  assert.deepEqual(castleAlliances(first.social)[0].memberIds, [actor, one, two, three, four])
  assert.deepEqual(first.social.at(-1).declinedIds, [refused])
  assert.equal(getSocialView(first, refused).length, 0)
  assert.equal(socialWalletFor(first, actor).energy, socialWalletFor(ready, actor).energy - 5)
  assert.strictEqual(found(first, [one, two, three, four, refused]), first)

  const second = found(first, [five, six])
  assert.equal(second.day, first.day)
  assert.deepEqual(castleAlliances(second.social)[1].memberIds, [actor, five, six])
  assert.equal(socialWalletFor(second, actor).energy, socialWalletFor(first, actor).energy - 2)
  assert.strictEqual(found(second, [one, six]), second)
})

test('mixed alliances keep ordinary actions and only known teammates auto-accept', () => {
  const run = createRun()
  const [actor, first, concealed, outsider] = run.seats.map(({ id }) => id)
  const ready = {
    ...run,
    private: {
      ...run.private,
      betrayers: [actor, first, concealed],
      hiddenBetrayerIds: [concealed],
      humanConclaveGuestIds: [actor, first],
    },
  }
  const makeGroup = (run, invitee) =>
    applyGeneralSocialMove(run, commandToken(run), 'found-alliance', [first, invitee])
  assert.deepEqual(makeGroup(ready, outsider).social.at(-1).declinedIds, [outsider])
  assert.deepEqual(makeGroup(ready, concealed).social.at(-1).declinedIds, [concealed])
  const trusted = exchange(ready, actor, outsider, 'rapport')
  const mixed = makeGroup(trusted, outsider)
  const [group] = castleAlliances(mixed.social)
  assert.equal(group.conclave, undefined)
  assert.deepEqual(group.memberIds, [actor, first, outsider])
  assert.deepEqual(getSocialView(mixed, outsider).at(-1).alliance, group)
  const consult = applyGeneralSocialMove(mixed, commandToken(mixed), 'consult-alliance', [], {
    allianceId: group.id,
  })
  assert.equal(
    getSocialView(consult, outsider).filter(({ kind }) => kind === 'consult-alliance').length,
    2
  )
  assert.strictEqual(
    applyGeneralSocialMove(mixed, commandToken(mixed), 'secret-meeting', [], {
      agenda: 'cover',
      allianceId: group.id,
    }),
    mixed
  )
})

test('alliance officers need consent and cannot use a power reserved for the leader', () => {
  const start = createRun()
  const [actor, deputy, member] = start.seats.map(({ id }) => id)
  let bonded = exchange(exchange(start, actor, deputy, 'rapport'), actor, member, 'rapport')
  bonded = applyGeneralSocialMove(bonded, commandToken(bonded), 'found-alliance', [deputy, member])
  const [group] = castleAlliances(bonded.social)
  const change = (run, move, value) =>
    applyCastleAllianceChange(run, commandToken(run), group.id, move, value)
  const appointed = change(bonded, 'appoint', deputy)
  assert.equal(castleAlliances(appointed.social)[0].coLeaderId, deputy)
  const deputyView = { ...appointed, humanId: deputy }
  assert.strictEqual(change(deputyView, 'rename', 'New name'), deputyView)
  assert.strictEqual(change(deputyView, 'remove', actor), deputyView)
  assert.strictEqual(change(deputyView, 'transfer', member), deputyView)
  const suggested = change(deputyView, 'suggest-rename', 'New name')
  assert.equal(castleAlliances(suggested.social)[0].name, 'New name')
  assert.equal(castleAlliances(change(deputyView, 'remove', member).social)[0].memberIds.length, 2)

  const transferred = change(appointed, 'transfer', member)
  assert.equal(castleAlliances(transferred.social)[0].leaderId, member)
  assert.equal(castleAlliances(transferred.social)[0].coLeaderId, undefined)
  assert.strictEqual(change(transferred, 'dissolve'), transferred)
  const promoted = castleAlliances(change(appointed, 'leave').social)[0]
  assert.equal(promoted.leaderId, deputy)
  assert.equal(promoted.coLeaderId, undefined)
})

test('consultations discuss Round Table candidates and only draw on visible evidence', () => {
  const start = createRun()
  const [actor, ally, subject, departed] = start.seats.map(({ id }) => id)
  const run = {
    ...start,
    social: [
      { day: start.day, actorId: actor, recipientId: ally, kind: 'alliance', accepted: true },
    ],
    lastTable: { blind: false, tally: { [subject]: 2 }, banishedId: departed, tiedByDraw: false },
  }
  const consult = (phase, overrides = {}) => {
    const state = { ...run, ...overrides, phase }
    return applyGeneralSocialMove(state, commandToken(state), 'consult-alliance', [], {
      allianceId: 'pact:' + ally,
      subjectId: subject,
    })
  }
  for (const phase of [
    'dawn',
    'immunity',
    'social',
    'after-immunity',
    'safety',
    'shield-deals',
    'cocktail',
  ]) {
    const next = consult(phase)
    const advice = next.social.at(-1)
    assert.equal(advice.kind, 'consult-alliance')
    assert.equal(advice.consultation, 'banishment')
    assert.equal(advice.reaction, 'wary')
    assert.equal(advice.meeting.phase, phase)
    assert.match(allianceConsultationReply(advice), /Round Table/)
    assert.ok(!getSocialView(next, subject).some(({ kind }) => kind === 'consult-alliance'))
  }

  const blindTable = { ...run.lastTable, blind: true }
  const confidential = consult('shield-deals', {
    lastTable: blindTable,
    private: { ...run.private, nightShieldIds: [subject] },
  }).social.at(-1)
  assert.equal(confidential.consultation, 'banishment')
  assert.equal(confidential.reaction, 'uncertain')
  assert.match(allianceConsultationReply(confidential), /evidence/)

  const protectedSubject = consult('after-immunity', { immunityId: subject }).social.at(-1)
  assert.equal(protectedSubject.consultation, 'full-immunity')
  assert.match(allianceConsultationReply(protectedSubject), /Full Immunity/)

  const exitedSeats = run.seats.map((seat) =>
    seat.id === subject ? { ...seat, exit: { day: run.day, cause: 'banished' } } : seat
  )
  assert.strictEqual(consult('cocktail', { seats: exitedSeats }).social, run.social)
  assert.strictEqual(consult('round-table').social, run.social)
})

test('Eavesdrop records uncertain intel and never exposes a private shield handoff', () => {
  const run = createRun()
  const [actor, first, second, subject] = run.seats.map(({ id }) => id)
  const sealed = { ...run, phase: 'round-table' }
  assert.strictEqual(applyGeneralSocialMove(sealed, commandToken(sealed), 'eavesdrop'), sealed)
  const onlyShield = {
    ...run,
    social: [{ day: run.day, actorId: first, recipientId: second, kind: 'shield-gift' }],
  }
  const quiet = applyGeneralSocialMove(onlyShield, commandToken(onlyShield), 'eavesdrop')
  assert.equal(quiet.social.at(-1).suspectId, undefined)
  const whisper = {
    day: run.day,
    actorId: first,
    recipientId: second,
    kind: 'question',
    suspectId: subject,
  }
  const outcomes = Array.from({ length: 20 }, (_, publicSeed) => {
    const pending = { ...run, publicSeed, social: [whisper] }
    return applyGeneralSocialMove(pending, commandToken(pending), 'eavesdrop')
  })
  assert.ok(
    outcomes.some(
      (outcome) =>
        outcome.social.at(-1).suspectId === subject &&
        socialWalletFor(outcome, actor).info === EAVESDROP_INFO
    )
  )
})

test('private questions can be asked once per direction per day with current commands', () => {
  const original = createRun()
  const [actor, peer, suspect, witness] = original.seats.map(({ id }) => id)
  const token = commandToken(original)
  const first = exchange(original, actor, peer, 'question', suspect)
  assert.notStrictEqual(first, original)
  assert.strictEqual(exchange(first, actor, peer, 'question', witness), first)
  assert.strictEqual(
    applySocialMove(first, token, { actorId: actor, recipientId: witness, kind: 'rapport' }),
    first
  )
  const peerReply = exchange(first, peer, actor, 'question', witness)
  assert.equal(getSocialView(peerReply, actor).length, 2)
  assert.equal(getSocialView(peerReply, peer).length, 2)
  assert.deepEqual(getSocialView(peerReply, witness), [])
  assert.deepEqual(getSocialView(peerReply, null), [])
  assert.deepEqual(socialWalletFor(peerReply, actor), {
    day: 1,
    energy: 5,
    energySpent: 2,
    influence: 1,
    info: 100,
  })

  const nextDay = { ...peerReply, day: peerReply.day + 1 }
  assert.notStrictEqual(exchange(nextDay, actor, peer, 'question', witness), nextDay)
})

test('private check-ins use the same Energy balance and stay closed at the Round Table', () => {
  const original = createRun()
  const [actor, peer] = original.seats.map(({ id }) => id)
  for (const phase of PHASES.filter((phase) => phase !== 'settled')) {
    const changed = { ...original, phase }
    if (phase === 'round-table')
      assert.strictEqual(exchange(changed, actor, peer, 'rapport'), changed)
    else assert.notStrictEqual(exchange(changed, actor, peer, 'rapport'), changed, phase)
  }
  const finished = { ...original, phase: 'settled' }
  assert.strictEqual(exchange(finished, actor, peer, 'rapport'), finished)

  const morning = exchange({ ...original, phase: 'dawn' }, actor, peer, 'rapport')
  const afternoon = exchange({ ...morning, phase: 'safety' }, actor, peer, 'rapport')
  let evening = { ...afternoon, phase: 'night' }
  for (let step = 0; step < 5; step++) evening = exchange(evening, actor, peer, 'rapport')
  assert.equal(evening.social.length, 7)
  assert.equal(socialWalletFor(evening, actor).energy, 0)
  assert.equal(socialWalletFor(evening, actor).influence, 13)
  assert.ok(Math.abs(rapport(evening.social, actor, peer) - 0.42) < 1e-9)
  assert.strictEqual(exchange(evening, actor, peer, 'rapport'), evening)
  const nextDay = { ...evening, phase: 'dawn', day: evening.day + 1 }
  assert.equal(socialWalletFor(nextDay, actor).energy, 7)
  const renewed = exchange(nextDay, actor, peer, 'rapport')
  assert.equal(socialWalletFor(renewed, actor).influence, 16)
  assert.ok(Math.abs(rapport(renewed.social, actor, peer) - 0.54) < 1e-9)
  assert.equal(socialWalletFor({ ...morning, day: 2 }, actor).energy, 13)
  assert.equal(socialWalletFor({ ...morning, day: 7 }, actor).energy, 30)
  assert.equal(socialWalletFor({ ...original, day: 2 }, actor).energy, 14)
})

test('a guest accepts at most one changed vote plan and can stand by the original pact', () => {
  const start = createRun()
  const [actor, peer, first, second, third] = start.seats.map(({ id }) => id)
  const friendly = exchange(start, actor, peer, 'rapport')
  const ready = {
    ...friendly,
    socialWallets: recordSocialWallet(friendly, actor, { energy: 7, influence: 40, info: 100 }),
  }
  const plan = exchange(ready, actor, peer, 'vote-plan', first)
  assert.equal(latestPact(plan.social, actor, peer, plan.day)?.suspectId, first)
  assert.strictEqual(exchange(plan, actor, peer, 'vote-plan', first), plan)

  const refused = exchange(plan, actor, peer, 'vote-plan', second)
  assert.equal(refused.social.at(-1)?.reaction, 'held-back')
  assert.equal(latestPact(refused.social, actor, peer, refused.day)?.suspectId, first)
  assert.strictEqual(exchange(refused, actor, peer, 'vote-plan', third), refused)
  assert.ok(socialWalletFor(refused, actor).energy < socialWalletFor(plan, actor).energy)

  const betterKnown = exchange(plan, actor, peer, 'rapport')
  const revised = exchange(betterKnown, actor, peer, 'vote-plan', second)
  assert.equal(latestPact(revised.social, actor, peer, revised.day)?.suspectId, second)
  assert.strictEqual(exchange(revised, actor, peer, 'vote-plan', first), revised)
  assert.strictEqual(exchange(revised, actor, peer, 'vote-plan', third), revised)
})

test('one revised suspicion replaces the earlier theory in the listener’s decision', () => {
  const start = createRun()
  const [actor, peer, first, second, third] = start.seats.map(({ id }) => id)
  let friendly = start
  for (let count = 0; count < 4; count++) friendly = exchange(friendly, actor, peer, 'rapport')
  const ready = {
    ...friendly,
    socialWallets: recordSocialWallet(friendly, actor, { energy: 7, influence: 40, info: 160 }),
  }
  const original = exchange(ready, actor, peer, 'share-suspicion', first)
  assert.equal(original.social.at(-1)?.reaction, 'landed')
  assert.ok(strongestCase(resolutionPerspective(original, peer, [first])) > 0)
  assert.strictEqual(exchange(original, actor, peer, 'share-suspicion', first), original)
  const revised = exchange(original, actor, peer, 'share-suspicion', second)
  assert.equal(revised.social.at(-1)?.reaction, 'landed')
  assert.equal(strongestCase(resolutionPerspective(revised, peer, [first])), 0)
  assert.ok(strongestCase(resolutionPerspective(revised, peer, [second])) > 0)
  assert.strictEqual(exchange(revised, actor, peer, 'share-suspicion', third), revised)
})

test('private vote plans close at the Round Table and only target publicly eligible guests', () => {
  const original = createRun()
  const [actor, peer, immune, hiddenShield, other] = original.seats.map(({ id }) => id)
  const first = exchange(original, actor, peer, 'rapport')
  const table = {
    ...first,
    phase: 'safety',
    immunityId: immune,
    private: { ...first.private, nightShieldIds: [hiddenShield] },
    socialWallets: recordSocialWallet(first, actor, { influence: 40, info: 100, energy: 3 }),
  }
  assert.strictEqual(exchange(first, actor, peer, 'vote-plan', other), first)
  assert.strictEqual(exchange(table, actor, peer, 'vote-plan', immune), table)
  const planned = exchange(table, actor, peer, 'vote-plan', hiddenShield)
  assert.equal(latestPact(planned.social, actor, peer, table.day)?.suspectId, hiddenShield)
  assert.equal(socialWalletFor(planned, actor).influence, 31)
  assert.equal(socialWalletFor(planned, actor).info, 50)
  const atTable = { ...planned, phase: 'round-table' }
  assert.strictEqual(exchange(atTable, actor, peer, 'vote-plan', other), atTable)

  const runoff = { ...planned, runoffIds: [hiddenShield, other] }
  assert.strictEqual(exchange(runoff, actor, peer, 'vote-plan', other), runoff)
  const ballots = { round: 1, ballots: [{ voterId: actor, targetId: other }], tiedIds: [] }
  const counted = { ...planned, phase: 'table-reveal', tableCount: ballots }
  assert.strictEqual(exchange(counted, actor, peer, 'vote-plan', other), counted)
  const talked = exchange(counted, actor, peer, 'rapport')
  assert.strictEqual(talked.tableCount, ballots)
  assert.notStrictEqual(talked, counted)

  const night = { ...first, phase: 'night' }
  assert.strictEqual(exchange(night, actor, peer, 'question', other), night)
  assert.strictEqual(exchange(night, actor, peer, 'alliance'), night)
  const finale = { ...first, phase: 'final-banishment' }
  assert.strictEqual(exchange(finale, actor, peer, 'vote-plan', other), finale)
  assert.notStrictEqual(exchange(finale, actor, peer, 'question', other), finale)
})

test('alliances persist and each pair can replace one daily vote pact', () => {
  const original = createRun()
  const [actor, peer, first, second] = original.seats.map(({ id }) => id)
  const rapport = exchange(original, peer, actor, 'rapport')
  const allied = exchange(rapport, actor, peer, 'alliance')
  assert.ok(hasAlliance(allied.social, peer, actor))
  assert.strictEqual(exchange(allied, peer, actor, 'alliance'), allied)
  const fundedActor = {
    ...allied,
    socialWallets: recordSocialWallet(allied, actor, { energy: 3, influence: 25, info: 100 }),
  }
  const funded = {
    ...fundedActor,
    socialWallets: recordSocialWallet(fundedActor, peer, { influence: 25, info: 50 }),
  }
  const agreed = exchange(funded, actor, peer, 'vote-plan', first)
  assert.strictEqual(exchange(agreed, peer, actor, 'vote-plan', first), agreed)
  const changed = exchange(agreed, peer, actor, 'vote-plan', second)
  assert.equal(latestPact(changed.social, actor, peer, changed.day).suspectId, second)
  assert.equal(latestPact(changed.social, actor, peer, changed.day + 1), undefined)
  assert.equal(socialWalletFor(changed, actor).energy, 5)
  assert.equal(socialWalletFor(changed, peer).energy, 3)
})

test('second wind and podium Energy are awarded once and saved with the balances', () => {
  const original = createRun()
  const [actor, peer] = original.seats.map(({ id }) => id)
  let run = { ...original, phase: 'immunity' }
  for (let index = 0; index < 4; index++) run = exchange(run, actor, peer, 'rapport')
  const field = run.seats.map(({ id }) => ({
    contestantId: id,
    score: id === actor ? 2 : 1,
    potContribution: 0,
  }))
  const token = commandToken(run)
  const next = resolveChallenge(run, token, field)
  assert.equal(next.phase, 'after-immunity')
  assert.equal(socialWalletFor(next, actor).energy, 11)
  assert.equal(socialWalletFor(next, actor).influence, 27)
  assert.strictEqual(resolveChallenge(next, token, field), next)
  const storage = {
    value: null,
    getItem() {
      return this.value
    },
    setItem(_key, value) {
      this.value = value
    },
  }
  saveRun(storage, 'test', next)
  const restored = restoreRun(storage, 'test')
  assert.equal(restored.status, 'ready')
  assert.deepEqual(restored.run.socialWallets, next.socialWallets)
  saveRun(storage, 'test', { ...original, day: 8, socialWallets: undefined })
  const legacy = restoreRun(storage, 'test').run
  assert.equal(socialWalletFor(legacy, actor).energy, 7)
  assert.equal(socialWalletFor({ ...legacy, day: 9 }, actor).energy, 14)
})

for (const preset of ['off', 'casual', 'tv', 'adult']) {
  test('the first day funds a vote plan outside the podium with the ' + preset + ' preset', () => {
    let run = createRun(preset)
    const [actor, peer, suspect] = run.seats.map(({ id }) => id)
    for (let step = 0; step < 4; step++) run = exchange(run, actor, peer, 'rapport')
    run = exchange(run, actor, peer, 'question', suspect)
    assert.equal(socialWalletFor(run, actor).influence, 13)
    assert.equal(socialWalletFor(run, actor).info, 100)
    const immunity = { ...run, phase: 'immunity' }
    const standings = immunity.seats.map(({ id }) => ({
      contestantId: id,
      score: id === actor ? 0 : 1,
      potContribution: 0,
    }))
    run = resolveChallenge(immunity, commandToken(immunity), standings)
    assert.equal(socialWalletFor(run, actor).energy, preset === 'off' ? 3 : 4)
    const planned = exchange(run, actor, peer, 'vote-plan', suspect)
    assert.equal(latestPact(planned.social, actor, peer, run.day)?.suspectId, suspect)
    assert.deepEqual(socialWalletFor(planned, actor), {
      day: 1,
      energy: 1,
      energySpent: preset === 'off' ? 7 : 9,
      influence: 1,
      info: 50,
    })
    const table = {
      ...planned,
      phase: 'round-table',
      socialWallets: recordSocialWallet(planned, actor, { energy: -1, influence: -1, info: -50 }),
    }
    const counted = resolveTable(table, commandToken(table), buildTableBallots(table, suspect))
    assert.notStrictEqual(counted, table)
    assert.deepEqual(socialWalletFor(counted, actor), socialWalletFor(table, actor))
  })
}

test('a held-back answer charges only the listed Energy and Influence', () => {
  const original = createRun()
  const [actor, peer, suspect] = original.seats.map(({ id }) => id)
  const funded = {
    ...original,
    socialWallets: recordSocialWallet(original, actor, { influence: 5 }),
  }
  const read = exchange(funded, actor, peer, 'ask-about', suspect)
  assert.equal(read.social.at(-1).reaction, 'held-back')
  assert.deepEqual(socialWalletFor(read, actor), {
    day: 1,
    energy: 6,
    energySpent: 1,
    influence: 3,
    info: 0,
  })
})

test('rewarded recharge adds exactly six Energy to the exhausted season wallet', () => {
  const original = createRun()
  const { humanId: actor } = original
  const ready = {
    ...original,
    socialWallets: recordSocialWallet(original, actor, { energy: -7, influence: 5, info: 25 }, 7),
  }
  const recharged = rechargeSocialEnergy(ready)
  assert.deepEqual(socialWalletFor(recharged, actor), {
    day: 1,
    energy: 6,
    energySpent: 7,
    influence: 5,
    info: 25,
  })
  assert.strictEqual(rechargeSocialEnergy(recharged), recharged)
  const finished = { ...ready, phase: 'settled' }
  assert.strictEqual(rechargeSocialEnergy(finished), finished)
})

test('asking about a guest gives a private opinion and spends Influence', () => {
  const original = createRun()
  const [actor, peer, subject, witness] = original.seats.map(({ id }) => id)
  let run = exchange(original, actor, peer, 'rapport')
  run = exchange(run, peer, subject, 'rapport')
  run = exchange(run, peer, subject, 'rapport')
  const read = exchange(run, actor, peer, 'ask-about', subject)
  assert.equal(getSocialView(read, actor).at(-1).reaction, 'trusts')
  assert.equal(getSocialView(read, actor).at(-1).suspectId, subject)
  assert.deepEqual(getSocialView(read, witness), [])
  assert.equal(socialWalletFor(read, actor).info, 50)
  assert.equal(socialWalletFor(read, actor).influence, 1)
  assert.strictEqual(exchange(read, actor, peer, 'ask-about', subject), read)
  assert.strictEqual(exchange(run, actor, peer, 'ask-about', peer), run)
})

test('accusing a close ally backfires and mending fences can restore trust', () => {
  const original = createRun()
  const [actor, peer, subject] = original.seats.map(({ id }) => id)
  let run = exchange(original, actor, peer, 'rapport')
  run = exchange(run, peer, subject, 'rapport')
  run = exchange(run, peer, subject, 'alliance')
  run = { ...run, socialWallets: recordSocialWallet(run, actor, { info: 50 }) }
  const accused = exchange(run, actor, peer, 'share-suspicion', subject)
  assert.equal(getSocialView(accused, actor).at(-1).reaction, 'backfired')
  assert.ok(rapport(accused.social, peer, actor) < rapport(run.social, peer, actor))
  assert.ok(hasSocialStrain(accused.social, actor, peer))
  assert.equal(socialWalletFor(accused, actor).info, 25)
  const patched = exchange({ ...accused, phase: 'night' }, actor, peer, 'mend-fences')
  assert.equal(getSocialView(patched, actor).at(-1).reaction, 'repaired')
  assert.ok(rapport(patched.social, actor, peer) > 0)
  assert.ok(!hasSocialStrain(patched.social, actor, peer))
  assert.strictEqual(exchange(patched, actor, peer, 'mend-fences'), patched)
})

test('suspicions and defenses affect the listener’s vote', () => {
  const original = createRun()
  const [actor, listener, subject, alternate, witness] = original.seats.map(({ id }) => id)
  const friendly = exchange(original, actor, listener, 'rapport')
  const funded = {
    ...friendly,
    socialWallets: recordSocialWallet(friendly, actor, { info: 100, influence: 10 }),
  }
  const shared = exchange(funded, actor, listener, 'share-suspicion', subject)
  assert.equal(shared.social.at(-1).reaction, 'landed')
  const defended = exchange(shared, actor, listener, 'defend-guest', subject)
  assert.equal(defended.social.at(-1).reaction, 'landed')
  const vote = (run, actorId, seed) =>
    chooseTarget(
      {
        actorId,
        role: 'loyal',
        teammates: [],
        day: run.day,
        phase: 'round-table',
        seed,
        ownConversations: getSocialView(run, actorId),
        publicTally: {},
        eligibleIds: [subject, alternate],
      },
      'table'
    )
  const seed = Array.from({ length: 40 }, (_, index) => index).find(
    (index) =>
      vote(funded, listener, index) === alternate &&
      vote(shared, listener, index) === subject &&
      vote(defended, listener, index) === alternate
  )
  assert.notEqual(seed, undefined)
  assert.equal(vote(shared, witness, seed), vote(funded, witness, seed))
})

test('a public vote can be debriefed and a trusted finalist shares their intent', () => {
  const original = createRun()
  const [actor, peer, banished] = original.seats.map(({ id }) => id)
  const night = {
    ...original,
    phase: 'night',
    lastTable: { banishedId: banished, tally: { [banished]: 3 }, blind: false, tiedByDraw: true },
  }
  const familiar = exchange(night, actor, peer, 'rapport')
  assert.equal(exchange(familiar, actor, peer, 'debrief').social.at(-1).reaction, 'wary')
  const sealed = { ...familiar, lastTable: { ...familiar.lastTable, blind: true } }
  assert.strictEqual(exchange(sealed, actor, peer, 'debrief'), sealed)
  const ending = { ...familiar, phase: 'end-vote' }
  assert.equal(exchange(ending, actor, peer, 'ask-end').social.at(-1).reaction, 'held-back')
  const trusted = exchange(ending, actor, peer, 'rapport')
  const answer = exchange(trusted, actor, peer, 'ask-end')
  assert.equal(answer.social.at(-1).reaction, intendsToEnd(trusted, peer) ? 'end' : 'banish')
})

test('only a voter’s latest private pact can influence a regular table ballot', () => {
  const common = {
    actorId: 'voter',
    role: 'loyal',
    teammates: [],
    day: 4,
    phase: 'round-table',
    seed: 12,
    eligibleIds: ['first', 'second'],
    publicTally: {},
  }
  const ballot = (ownConversations, changes = {}) =>
    chooseTarget({ ...common, ownConversations, ...changes }, 'table')
  const baseline = ballot([])
  const other = common.eligibleIds.find((id) => id !== baseline)
  const pact = { day: 4, actorId: 'voter', recipientId: 'ally', kind: 'vote-plan', accepted: true }
  const allied = { ...pact, kind: 'alliance' }
  assert.equal(ballot([{ ...pact, actorId: 'bystander', suspectId: other }, allied]), baseline)
  const promised = { ...pact, suspectId: other }
  assert.equal(ballot([allied, promised]), other)
  const replaced = { ...pact, suspectId: baseline }
  assert.equal(ballot([allied, promised, promised, replaced]), baseline)
  assert.equal(ballot([allied, promised, { ...replaced, witnessReportId: 'absent' }]), baseline)
  assert.equal(ballot([allied, promised, { ...replaced, pledgeResult: 'void' }]), baseline)
  assert.equal(ballot([allied, promised], { phase: 'final-banishment' }), baseline)
  assert.equal(ballot([allied, promised], { day: 5 }), ballot([], { day: 5 }))
})

test('NPCs build trust, carry suspicions, and make private vote commitments', () => {
  const original = createRun()
  const actors = original.seats.filter(({ id }) => id !== original.humanId)
  const moves = new Set()
  for (let seed = 1; seed <= 24; seed++) {
    let run = { ...original, publicSeed: seed }
    for (const [index, { id }] of actors.entries()) {
      if (index % 3 === 0) continue
      const partner = actors[(index + 1) % actors.length].id
      run = exchange(run, id, partner, 'rapport')
      if (index % 3 === 1) run = exchange(run, id, partner, 'alliance')
      run = {
        ...run,
        socialWallets: recordSocialWallet(run, id, { influence: 60, info: 80 }),
      }
    }
    const advanced = advanceDayBeat(run)
    assert.equal(advanced.phase, 'immunity')
    assert.deepEqual(advanceDayBeat(run), advanced)
    assert.deepEqual(getSocialView(advanced, run.humanId), [])
    for (const move of advanced.social.slice(run.social.length)) {
      if (move.kind !== 'vote-plan' || move.accepted) moves.add(move.kind)
    }
  }
  for (const expected of ['rapport', 'question', 'share-suspicion', 'vote-plan']) {
    assert.ok(moves.has(expected), 'NPCs should choose ' + expected)
  }
})

function backgroundFixture() {
  const opening = startRun(
    { id: 'human', name: 'Human' },
    'finn mimi rae nova kai zed ivy ash lux remy blue jax echo vee sol quinn aria dex rune bea nico kian pax noa rey'
      .split(' ')
      .slice(0, 24)
      .map((id) => ({ id, name: id })),
    { realityMode: 'tv', castleRoles: false },
    { id: 'background', roleSeed: 514, publicSeed: 319 }
  )
  const dawn = acknowledgeRole(opening, commandToken(opening))
  return advancePreparation(dawn, commandToken(dawn))
}

const closeContact = (id) => ({ id, bond: 0.24, reliability: 0 })
const funded = (run, id) => ({
  ...run,
  socialWallets: recordSocialWallet(run, id, { energy: 15, influence: 100, info: 200 }),
})

test('a refused NPC pitch is followed by a single new private offer that can change the vote', () => {
  const actor = 'finn'
  const first = 'mimi'
  const partner = 'rae'
  const candidates = ['ivy', 'zed']
  let run = backgroundFixture()
  run = funded(exchange(run, actor, partner, 'rapport'), actor)
  const before = chooseTarget(resolutionPerspective(run, partner, candidates), 'table')
  const target = candidates.find((id) => id !== before)
  run = exchange(run, actor, first, 'vote-plan', target)
  assert.equal(run.social.at(-1)?.accepted, false)
  const contacts = [closeContact(first), closeContact('human'), closeContact(partner)]
  const followUp = backgroundFollowUp(run, actor, contacts)
  assert.deepEqual(followUp, {
    kind: 'vote-plan',
    actorId: actor,
    recipientId: partner,
    suspectId: target,
  })
  const next = applySocialMove(run, commandToken(run), followUp)
  assert.equal(next.social.at(-1)?.accepted, true)
  assert.equal(chooseTarget(resolutionPerspective(next, partner, candidates), 'table'), target)
  assert.deepEqual(getSocialView(next, 'human'), [])
  assert.deepEqual(getSocialView(next, target), [])
  assert.equal(backgroundFollowUp(next, actor, contacts), undefined)

  // Prove the engine schedules the move in its existing action slot, not just
  // that the planner returns it. Every other actor still has the same one-slot limit.
  const scheduled = Array.from({ length: 60 }, (_, publicSeed) => {
    const seeded = { ...run, publicSeed }
    return advanceDayBeat(seeded).social.slice(run.social.length)
  })
  assert.ok(
    scheduled.some((entries) =>
      entries.some(
        (entry) =>
          entry.kind === 'vote-plan' &&
          entry.actorId === actor &&
          entry.recipientId === partner &&
          entry.suspectId === target &&
          entry.accepted
      )
    )
  )
  for (const entries of scheduled) {
    assert.equal(new Set(entries.map(({ actorId }) => actorId)).size, entries.length)
  }

  let saved = ''
  const storage = { getItem: () => saved, setItem: (_, value) => (saved = value) }
  saveRun(storage, 'background', next)
  const restored = restoreRun(storage, 'background')
  assert.equal(restored.status, 'ready')
  assert.deepEqual(
    getSocialView(restored.run, partner),
    JSON.parse(JSON.stringify(getSocialView(next, partner)))
  )
  assert.equal(backgroundFollowUp(restored.run, actor, contacts), undefined)
})

test('a newly immune target triggers one eligible replacement pitch, not an automatic commitment', () => {
  const actor = 'finn'
  const partner = 'rae'
  const target = 'ivy'
  let run = funded(exchange(backgroundFixture(), actor, partner, 'rapport'), actor)
  run = exchange(run, actor, partner, 'vote-plan', target)
  assert.equal(run.social.at(-1)?.accepted, true)
  const contacts = [closeContact(partner)]
  assert.equal(backgroundFollowUp(run, actor, contacts), undefined)
  const announced = { ...run, phase: 'after-immunity', immunityId: target }
  const pitch = backgroundFollowUp(announced, actor, contacts)
  assert.equal(pitch.kind, 'vote-plan')
  assert.equal(pitch.recipientId, partner)
  assert.ok(eligibleBanishmentTargets(announced, partner).includes(pitch.suspectId))
  assert.ok(eligibleBanishmentTargets(announced, actor).includes(pitch.suspectId))
  assert.notEqual(pitch.suspectId, target)

  const replacement = applySocialMove(announced, commandToken(announced), pitch)
  assert.equal(replacement.social.at(-1)?.accepted, true)
  assert.equal(
    latestPact(getSocialView(replacement, actor), actor, partner, run.day).suspectId,
    pitch.suspectId
  )
  assert.equal(backgroundFollowUp(replacement, actor, contacts), undefined)
  assert.equal(
    backgroundFollowUp({ ...announced, phase: 'round-table' }, actor, contacts),
    undefined
  )

  // The other guest may still reject an alternative they strongly trust.
  const protective = {
    ...announced,
    social: [
      ...announced.social,
      {
        day: announced.day,
        actorId: partner,
        recipientId: pitch.suspectId,
        kind: 'alliance',
        accepted: true,
      },
      ...Array.from({ length: 3 }, () => ({
        day: announced.day,
        actorId: partner,
        recipientId: pitch.suspectId,
        kind: 'rapport',
      })),
    ],
  }
  const declined = applySocialMove(protective, commandToken(protective), pitch)
  assert.equal(declined.social.at(-1)?.accepted, false)
  assert.equal(backgroundFollowUp(declined, actor, contacts), undefined)
})

test('strategic and gossipy NPCs compare or relay a credible warning without making it public fact', () => {
  const source = 'mimi'
  const target = 'ivy'
  const witness = 'rae'
  const contact = 'kai'
  for (const [actor, expected] of [
    ['finn', 'ask-about'],
    ['nova', 'share-suspicion'],
  ]) {
    let run = backgroundFixture()
    for (const peer of [source, witness, contact]) run = exchange(run, actor, peer, 'rapport')
    run = funded(run, actor)
    const warning = {
      day: run.day,
      actorId: source,
      recipientId: actor,
      kind: 'share-suspicion',
      suspectId: target,
      reaction: 'landed',
    }
    run = { ...run, social: [...run.social, warning] }
    const contacts = [closeContact(source), closeContact(witness), closeContact(contact)]
    const followUp = backgroundFollowUp(run, actor, contacts)
    assert.deepEqual(followUp, {
      actorId: actor,
      recipientId: witness,
      kind: expected,
      suspectId: target,
    })
    const after = applySocialMove(run, commandToken(run), followUp)
    assert.equal(after.social.at(-1).kind, expected)
    assert.equal(backgroundFollowUp(after, actor, contacts), undefined)
    assert.deepEqual(getSocialView(after, 'human'), [])
    assert.deepEqual(getSocialView(after, target), [])
    assert.equal(backgroundFollowUp(run, 'zed', contacts), undefined)
    assert.equal(backgroundFollowUp(run, 'human', contacts), undefined)
    // An immunity winner is no longer eligible, and an unconvincing warning is not propagated.
    assert.equal(backgroundFollowUp({ ...run, immunityId: target }, actor, contacts), undefined)
    assert.equal(
      backgroundFollowUp(
        { ...run, social: [...run.social.slice(0, -1), { ...warning, reaction: 'unmoved' }] },
        actor,
        contacts
      ),
      undefined
    )
    assert.equal(backgroundFollowUp({ ...run, day: run.day + 2 }, actor, contacts), undefined)
    if (expected === 'share-suspicion') {
      const outcomes = Array.from({ length: 20 }, (_, publicSeed) =>
        applyGeneralSocialMove({ ...after, publicSeed }, commandToken(after), 'eavesdrop')
      )
      assert.ok(
        outcomes.some(
          (outcome) =>
            outcome.social.at(-1)?.kind === 'eavesdrop' &&
            outcome.social.at(-1)?.suspectId === target
        )
      )
    }
  }
})
