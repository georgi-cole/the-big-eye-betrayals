import assert from 'node:assert/strict'
import { test } from 'node:test'
import { challengeContestantIds, resolveChallenge } from '../src/betrayals/challenges.ts'
import { castleGlance, castleSocialMoment, playCastleChoice } from '../src/betrayals/castleLife.ts'
import { CASTLE_SCENES } from '../src/betrayals/castleLifeBank.ts'
import { advanceDayAftermath, openShieldDeals } from '../src/betrayals/dayAftermath.ts'
import { openDayFlow } from '../src/betrayals/dayFlow.ts'
import { advanceDayBeat } from '../src/betrayals/daySocial.ts'
import {
  getIncomingInteractions,
  resolveIncomingVoteCounter,
  respondToIncomingInteraction,
} from '../src/betrayals/incoming.ts'
import { applyInvestigationAction } from '../src/betrayals/investigation.ts'
import { compareReportAccounts } from '../src/betrayals/investigationEvidence.ts'
import {
  formatInvestigationMessage,
  investigationFor,
} from '../src/betrayals/investigationRecords.ts'
import { castleLifeBg } from '../src/betrayals/localization/castleLifeBg.ts'
import { resolveNight, revealDawn } from '../src/betrayals/night.ts'
import { restoreRun, saveRun } from '../src/betrayals/persistence.ts'
import { commandToken, eligibleBanishmentTargets, startRun, viewFor } from '../src/betrayals/run.ts'
import { applySocialMove, latestPact } from '../src/betrayals/social.ts'
import { recordSocialWallet, socialWalletFor } from '../src/betrayals/socialResources.ts'
import {
  advanceTableRound,
  buildTableBallots,
  recordTableSway,
  resolveTable,
  revealTable,
  tableTargets,
} from '../src/betrayals/table.ts'

const cast = [
  'noa',
  'finn',
  'pax',
  'kian',
  'rey',
  ...Array.from({ length: 19 }, (_, i) => `guest-${i}`),
].map((id) => ({ id, name: id }))

function seed({ publicSeed = 47, day = 1, scheduled = true } = {}) {
  const run = startRun(
    { id: 'me', name: 'Player' },
    cast,
    { realityMode: 'casual' },
    { id: 'day-flow-test', publicSeed, roleSeed: 12 }
  )
  return openDayFlow({
    ...run,
    day,
    phase: 'dawn',
    dayFlow: scheduled ? { day, delivery: { kind: 'meeting', guestId: 'noa' } } : undefined,
    private: { ...run.private, betrayers: ['finn', 'kian', 'rey'] },
    investigation: scheduled
      ? {
          ...investigationFor(run),
          incidents: [
            {
              id: `${day}:castle:finn`,
              guestId: 'finn',
              relayIds: [],
              fact: {
                day,
                behavior: 'lobbied',
                room: 'Library',
                mood: 'guarded',
                contactId: 'noa',
                topicId: 'pax',
              },
            },
          ],
        }
      : undefined,
  })
}

function restore(run) {
  const storage = new Map()
  const adapter = {
    setItem: (key, value) => storage.set(key, value),
    getItem: (key) => storage.get(key) ?? null,
  }
  saveRun(adapter, 'review', run)
  const loaded = restoreRun(adapter, 'review')
  assert.equal(loaded.status, 'ready')
  return loaded.run
}

function move(run, kind, recipientId, options) {
  const next = applySocialMove(run, commandToken(run), {
    actorId: run.humanId,
    recipientId,
    kind,
    ...options,
  })
  assert.notStrictEqual(next, run, `Social action was rejected: ${kind}`)
  return restore(next)
}

function contest(run, tops, publicResults = false) {
  const score = challengeContestantIds(run).map((contestantId, index) => ({
    contestantId,
    score: tops.includes(contestantId) ? 1000 - tops.indexOf(contestantId) : index,
    potContribution: 0.5,
  }))
  return resolveChallenge(run, commandToken(run), score, 'test-game', publicResults)
}

function getToVotePlans(run) {
  run = move(run, 'rapport', 'noa')
  run = restore(
    applyInvestigationAction(run, commandToken(run), {
      kind: 'witness',
      reportId: run.dayFlow.breakfast.reportId,
    })
  )
  assert.equal(run.investigation.witnesses.at(-1)?.shield, 'pending')
  return restore(contest(advanceDayBeat(run), ['guest-0']))
}

function getToShields(run) {
  const funded = {
    ...run,
    socialWallets: recordSocialWallet(run, 'me', { energy: 3, info: 50, influence: 20 }),
  }
  run = move(funded, 'vote-plan', 'noa', {
    suspectId: 'finn',
    witnessReportId: run.dayFlow.breakfast.reportId,
  })
  assert.equal(
    latestPact(run.social, 'me', 'noa', run.day)?.witnessReportId,
    run.dayFlow.breakfast.reportId
  )
  run = move(advanceDayAftermath(run, commandToken(run)), 'promise-shield', 'noa')
  return restore(contest(advanceDayBeat(run), ['pax', 'me']))
}

function vote(run, target) {
  let pending = resolveTable(run, commandToken(run), buildTableBallots(run, target))
  while (pending.runoffIds) {
    const runoff = advanceTableRound(pending, commandToken(pending))
    const replacement = tableTargets(runoff, run.humanId)[0]
    pending = resolveTable(runoff, commandToken(runoff), buildTableBallots(runoff, replacement))
  }
  return restore(revealTable(pending, commandToken(pending)))
}

test('every castle scene is translated without changing guest details or delivery choices', () => {
  function slots(text) {
    return [...text.matchAll(/\{\w+\}/g)].map(([slot]) => slot).sort()
  }
  for (const scene of Object.values(CASTLE_SCENES)) {
    const sources = [
      scene.glance,
      scene.opening,
      ...scene.choices.flatMap(({ label, remembered }) => [label, remembered]),
    ]
    for (const source of sources) {
      assert.ok(castleLifeBg[source], source)
      assert.deepEqual(slots(castleLifeBg[source]), slots(source), source)
    }
  }
  const t = (source, params) => formatInvestigationMessage(castleLifeBg[source] ?? source, params)
  const run = seed()
  const english = getIncomingInteractions(run)[0]
  const bulgarian = getIncomingInteractions(run, t)[0]
  assert.equal(bulgarian.title, 'На закуска')
  assert.equal(bulgarian.id, english.id)
  assert.equal(bulgarian.required, english.required)
  assert.deepEqual(bulgarian.speaker, english.speaker)
  assert.notEqual(bulgarian.text, english.text)
  assert.match(castleGlance(run, t), /noa/)
  assert.deepEqual(
    bulgarian.castleMoment.options.map(({ action, cost }) => ({ action, cost })),
    english.castleMoment.options.map(({ action, cost }) => ({ action, cost }))
  )
})

test('a guest who brings up an Immunity winner gives their take even at low trust', () => {
  const base = getToVotePlans(seed())
  const scene = { day: base.day, scene: 'behind-the-applause', contactId: 'pax', subjectId: 'noa' }
  const lunch = {
    ...base,
    immunityId: 'noa',
    castleMoments: [scene],
    social: [],
  }
  const momentId = castleSocialMoment(lunch).id
  assert.match(castleSocialMoment(lunch).opening, /applauded noa/)
  const after = restore(
    respondToIncomingInteraction(lunch, commandToken(lunch), momentId, 'ask-about')
  )
  assert.equal(after.social.at(-1).reaction, 'uncertain')
  assert.equal(castleSocialMoment(after).response, 'shared')
  assert.match(castleSocialMoment(after).reply, /noa is safe/)
  assert.equal(castleSocialMoment(after).reportGuestId, undefined)

  const earlierQuestion = applySocialMove(lunch, commandToken(lunch), {
    actorId: lunch.humanId,
    recipientId: 'pax',
    suspectId: 'noa',
    kind: 'ask-about',
  })
  assert.equal(earlierQuestion.social.at(-1).reaction, 'held-back')
  const followup = respondToIncomingInteraction(
    earlierQuestion,
    commandToken(earlierQuestion),
    momentId,
    'ask-about'
  )
  assert.deepEqual(followup.socialWallets, earlierQuestion.socialWallets)
  assert.deepEqual(followup.social, earlierQuestion.social)
  assert.match(castleSocialMoment(followup).reply, /noa is safe/)
})

test('a guest who offers to compare ballots names their public vote', () => {
  const base = seed()
  const run = {
    ...base,
    phase: 'cocktail',
    social: [],
    castleMoments: [
      { day: base.day, scene: 'back-of-the-room', contactId: 'pax', subjectId: 'noa' },
    ],
    lastTable: {
      banishedId: 'finn',
      tally: { finn: 2, noa: 1 },
      revealedBallots: [{ voterId: 'pax', targetId: 'noa' }],
      tiedByDraw: false,
      blind: false,
    },
  }
  const after = respondToIncomingInteraction(
    run,
    commandToken(run),
    castleSocialMoment(run).id,
    'debrief'
  )
  assert.equal(castleSocialMoment(after).response, 'shared')
  assert.match(castleSocialMoment(after).reply, /I wrote noa/)
})

test('breakfast, lunch and the castle afternoon each resolve in the new daily schedule', () => {
  const breakfast = seed()
  assert.equal(castleSocialMoment(breakfast).title, 'At breakfast')
  assert.equal(castleSocialMoment(breakfast).guestId, 'noa')
  const incoming = getIncomingInteractions(breakfast)[0]
  assert.equal(incoming.required, true)
  assert.strictEqual(advanceDayBeat(restore(breakfast)).phase, 'dawn')
  assert.strictEqual(
    respondToIncomingInteraction(breakfast, commandToken(breakfast), incoming.id, 'dismiss'),
    breakfast
  )
  const declined = restore(
    respondToIncomingInteraction(breakfast, commandToken(breakfast), incoming.id, 'decline')
  )
  assert.equal(socialWalletFor(declined, 'me').energy, socialWalletFor(breakfast, 'me').energy)
  assert.equal(advanceDayBeat(declined).phase, 'immunity')
  const met = restore(
    respondToIncomingInteraction(breakfast, commandToken(breakfast), incoming.id, 'rapport')
  )
  const report = met.investigation.reports.at(-1)
  assert.equal(report.speakerId, 'noa')
  assert.equal(report.access, 'firsthand')
  assert.strictEqual(playCastleChoice(met, commandToken(met), 'rapport'), met)

  const immunity = advanceDayBeat(met)
  assert.equal(immunity.phase, 'immunity')
  const lunch = restore(contest(immunity, ['guest-0']))
  assert.equal(castleSocialMoment(lunch).title, 'Over lunch')
  assert.notEqual(castleSocialMoment(lunch).guestId, 'noa')
  assert.equal(castleSocialMoment(lunch).callbackGuestId, undefined)
  assert.equal(castleSocialMoment(lunch).callback, undefined)

  const afternoon = restore(advanceDayAftermath(lunch, commandToken(lunch)))
  assert.equal(afternoon.phase, 'social')
  assert.equal(castleSocialMoment(afternoon).title, 'Around the castle')
  assert.equal(challengeContestantIds(afternoon).length, 0)
  assert.strictEqual(advanceDayAftermath(afternoon, commandToken(afternoon)), afternoon)
  const safety = advanceDayBeat(afternoon)
  assert.equal(safety.phase, 'safety')
  assert(!challengeContestantIds(safety).includes('guest-0'))
  const supper = restore(contest(safety, ['pax', 'me']))
  assert.equal(castleSocialMoment(supper).title, 'Before the Table')
  assert.equal(supper.castleMoments.length, 4)
  assert.equal(supper.castleMoments[1].response.result, 'passed')
  assert.equal(supper.castleMoments[2].response.result, 'passed')
})

test('cocktail Inbox replies follow up on Social topics without charging for them twice', () => {
  const deals = getToShields(getToVotePlans(seed()))
  const table = advanceDayAftermath(deals, commandToken(deals))
  const evening = vote(recordTableSway(table, commandToken(table), null), 'finn')
  assert.equal(evening.phase, 'cocktail')
  const [contactId, subjectId] = evening.seats
    .filter(({ id, exit }) => !exit && id !== 'me')
    .map(({ id }) => id)
  const story = {
    ...evening,
    castleMoments: [
      ...evening.castleMoments.slice(0, -1),
      { day: evening.day, scene: 'back-of-the-room', contactId, subjectId },
    ],
    socialWallets: recordSocialWallet(evening, 'me', { energy: 4 }),
  }
  let talked = move(story, 'debrief', contactId)
  talked = move(talked, 'question', contactId, { suspectId: subjectId })
  const offer = getIncomingInteractions(talked).find(({ kind }) => kind === 'castle-moment')
  assert.equal(offer.title, 'Over cocktails')
  assert.deepEqual(
    offer.castleMoment.options.map(({ action, cost, shortfall }) => [
      action,
      cost.energy,
      shortfall,
    ]),
    [
      ['debrief', 0, undefined],
      ['question', 0, undefined],
    ]
  )
  for (const action of ['debrief', 'question']) {
    const next = respondToIncomingInteraction(talked, commandToken(talked), offer.id, action)
    assert.notStrictEqual(next, talked)
    const loaded = restore(next)
    assert.equal(loaded.castleMoments.at(-1).response.choice, action)
    assert.deepEqual(loaded.social, talked.social)
    assert.deepEqual(socialWalletFor(loaded, 'me'), socialWalletFor(talked, 'me'))
    assert.deepEqual(loaded.investigation.reports, talked.investigation.reports)
    assert.strictEqual(
      respondToIncomingInteraction(loaded, commandToken(loaded), offer.id, action),
      loaded
    )
  }
})

test('afternoon sightings leave a time-specific trace and a missed conversation still goes on', () => {
  const afternoons = Array.from({ length: 30 }, (_, publicSeed) => {
    const dawn = seed({ publicSeed, scheduled: false })
    const lunch = contest(advanceDayBeat(dawn), ['guest-0'])
    return advanceDayAftermath(lunch, commandToken(lunch))
  })
  const scenes = new Set(afternoons.flatMap((run) => run.castleMoments.map(({ scene }) => scene)))
  assert(scenes.size >= 12)
  const afternoon = afternoons.find(
    (run) => CASTLE_SCENES[run.castleMoments.at(-1).scene].context === 'lead'
  )
  assert(afternoon)
  const moment = afternoon.castleMoments.at(-1)
  const original = afternoon.investigation.incidents.find(({ id }) => id === moment.incidentId)
  assert.equal(original.fact.period, 'afternoon')
  assert(!castleGlance(afternoon).includes(original.fact.topicId))
  assert.equal(castleGlance(restore(afternoon)), castleGlance(afternoon))

  const observed = restore(playCastleChoice(afternoon, commandToken(afternoon), 'observe'))
  const report = observed.investigation.reports.at(-1)
  assert.equal(report.incidentId, original.id)
  assert.equal(report.claim.period, 'afternoon')
  assert.equal(report.claim.topicId, undefined)
  assert.equal(report.access, 'observed')
  assert.equal(socialWalletFor(observed, 'me').energy, socialWalletFor(afternoon, 'me').energy - 1)
  const morning = { ...report, claim: { ...report.claim, period: undefined } }
  assert.match(compareReportAccounts(morning, report), /different times/)

  const passed = restore(advanceDayBeat(afternoon))
  assert.equal(passed.castleMoments.at(-1).response.result, 'passed')
  assert.equal(passed.investigation.reports.length, afternoon.investigation.reports.length)
  assert(
    passed.social
      .slice(afternoon.social.length)
      .some(
        ({ actorId, recipientId, kind }) =>
          actorId === moment.contactId && recipientId !== 'me' && kind === 'rapport'
      )
  )
})

test('the player can resume as a spectator when breakfast refers to their absence', () => {
  const breakfasts = Array.from({ length: 12 }, (_, publicSeed) => {
    const run = seed({ day: 2, publicSeed, scheduled: false })
    return openDayFlow({
      ...run,
      castleMoments: undefined,
      investigation: undefined,
      lastDawn: { day: 2, eliminatedId: run.humanId },
      seats: run.seats.map((seat) =>
        seat.id === run.humanId ? { ...seat, exit: { day: 1, cause: 'night' } } : seat
      ),
    })
  })
  const departure = breakfasts.find((run) => run.castleMoments.at(-1).subjectId === run.humanId)
  assert(departure)
  const resumed = restore(departure)
  assert.equal(resumed.phase, 'dawn')
  assert.equal(castleSocialMoment(resumed), undefined)
  assert.equal(advanceDayBeat(resumed).phase, 'immunity')
})

test('the same morning can lead to a witness, a different ballot and a shield save', () => {
  const start = seed({ publicSeed: 7 })
  const offers = getToVotePlans(start)
  const deals = getToShields(offers)
  const table = (run) => restore(advanceDayAftermath(run, commandToken(run)))
  const keep = table(deals)
  const gift = table(move(deals, 'shield-gift', 'noa'))
  assert.equal(keep.investigation.witnesses[0].shield, 'unmet')
  assert.equal(gift.investigation.witnesses[0].shield, 'met')
  assert.equal(keep.dayFlow.safety.result, 'broken')
  assert.equal(gift.dayFlow.safety.result, 'kept')
  assert.equal(viewFor(gift, 'finn').knownNightShieldIds.includes('noa'), false)

  const runVote = (run, witness) =>
    recordTableSway(run, commandToken(run), {
      targetId: 'finn',
      tone: 'careful',
      investigation: { reportId: run.dayFlow.breakfast.reportId, witness },
    })
  assert.strictEqual(runVote(keep, true), keep)
  assert.strictEqual(resolveTable(gift, commandToken(gift), buildTableBallots(gift, 'finn')), gift)
  const attested = restore(runVote(gift, true))
  const anonymous = restore(runVote(keep, undefined))
  assert.notDeepEqual(buildTableBallots(attested, 'finn'), buildTableBallots(anonymous, 'finn'))
  const next = vote(attested, 'finn')
  const stayed = vote(anonymous, 'finn')
  assert.equal(next.phase, 'cocktail')
  assert.equal(stayed.phase, 'cocktail')
  assert.equal(castleSocialMoment(next).title, 'Over cocktails')
  assert.notEqual(next.lastTable.banishedId, stayed.lastTable.banishedId)
  assert.deepEqual(next.lastTable.witnesses, [{ speakerId: 'noa', targetId: 'finn' }])
  assert.equal(stayed.lastTable.witnesses.length, 0)
  assert.notEqual(latestPact(next.social, next.humanId, 'noa', next.day).pledgeResult, 'void')
  assert.equal(latestPact(stayed.social, stayed.humanId, 'noa', stayed.day).pledgeResult, 'void')
  const meetingGuest = next.seats.find(
    ({ id, exit }) => !exit && id !== next.humanId && id !== 'noa'
  ).id
  const rest = (run) => move(run, 'arrange-breakfast', meetingGuest)
  const targeted = (run) => {
    run = restore(advanceDayAftermath(run, commandToken(run)))
    assert.equal(run.phase, 'night')
    const voters = run.private.betrayers.filter((id) =>
      run.seats.some((seat) => seat.id === id && !seat.exit)
    )
    return resolveNight(
      run,
      commandToken(run),
      voters.map((voterId) => ({ voterId, targetId: 'noa' }))
    )
  }
  const protectedNight = restore(targeted(rest(next)))
  const exposedNight = restore(targeted(stayed))
  assert.equal(protectedNight.private.pendingNight.blocked, true)
  assert.equal(exposedNight.private.pendingNight.blocked, false)
  const dawn = openDayFlow(restore(revealDawn(protectedNight, commandToken(protectedNight))))
  assert.equal(dawn.lastDawn.eliminatedId, null)
  assert.equal(dawn.dayFlow.delivery.guestId, meetingGuest)
  assert.equal(revealDawn(exposedNight, commandToken(exposedNight)).lastDawn.eliminatedId, 'noa')
})

test('a Loyal’s sealed account reaches just the chosen guest when the Loyal is removed', () => {
  const deals = getToShields(getToVotePlans(seed()))
  const donated = move(deals, 'shield-gift', 'pax')
  const table = advanceDayAftermath(donated, commandToken(donated))
  const night = vote(recordTableSway(table, commandToken(table), null), 'finn')
  const recipient = night.seats.find(
    ({ id, exit }) => !exit && !['me', 'noa', 'finn'].includes(id)
  ).id
  const order = move(night, 'leave-account', recipient)
  const ballots = night.private.betrayers
    .filter((id) => night.seats.some((seat) => seat.id === id && !seat.exit))
    .map((voterId) => ({ voterId, targetId: 'me' }))
  const endOfEvening = restore(advanceDayAftermath(order, commandToken(order)))
  const resolved = resolveNight(endOfEvening, commandToken(endOfEvening), ballots)
  const dawn = restore(revealDawn(resolved, commandToken(resolved)))
  assert.deepEqual(dawn.dayFlow.delivery, order.dayFlow.night)
  assert.deepEqual(dawn.investigation.shares.at(-1), {
    day: 2,
    listenerId: recipient,
    reportId: order.dayFlow.night.reportId,
    mode: 'attribute',
  })
})

test('vote offers live in the Inbox and unanswered guests can pursue a different partner', () => {
  const offers = getToVotePlans(seed())
  const proposal = getIncomingInteractions(offers).find(({ kind }) => kind === 'vote-plan')
  assert.ok(proposal)
  const accepted = restore(
    respondToIncomingInteraction(offers, commandToken(offers), proposal.id, 'engage')
  )
  assert.equal(
    latestPact(accepted.social, 'me', proposal.speaker.id, offers.day)?.suspectId,
    proposal.target.id
  )
  const continued = advanceDayAftermath(accepted, commandToken(accepted))
  assert.equal(continued.phase, 'social')
  assert.equal(
    getIncomingInteractions(continued).find(({ id }) => id === proposal.id)?.response,
    'engage'
  )

  const afternoon = advanceDayAftermath(offers, commandToken(offers))
  assert.equal(
    getIncomingInteractions(afternoon).find(({ id }) => id === proposal.id)?.response,
    undefined
  )
  const ignored = restore(advanceDayBeat(afternoon))
  assert.equal(ignored.phase, 'safety')
  assert.ok(
    ignored.social
      .slice(offers.social.length)
      .some(
        ({ actorId, recipientId, suspectId }) =>
          actorId === proposal.speaker.id &&
          recipientId !== 'me' &&
          suspectId === proposal.target.id
      )
  )
})

test('Inbox offers can reaffirm a pact but cannot bypass its daily change limit', () => {
  const lunch = getToVotePlans(seed())
  const offer = getIncomingInteractions(lunch).find(({ kind }) => kind === 'vote-plan')
  const peer = offer.speaker.id
  const alternate = eligibleBanishmentTargets(lunch, 'me').find(
    (id) => ![peer, offer.target.id].includes(id)
  )
  const priorPact = {
    day: lunch.day,
    actorId: 'me',
    recipientId: peer,
    kind: 'vote-plan',
    accepted: true,
  }
  const aligned = {
    ...lunch,
    social: [...lunch.social, { ...priorPact, suspectId: offer.target.id }],
  }
  assert.equal(
    getIncomingInteractions(aligned).find(({ id }) => id === offer.id).voteAgreement,
    'current'
  )
  const confirmed = respondToIncomingInteraction(aligned, commandToken(aligned), offer.id, 'engage')
  assert.equal(confirmed.incomingResponses[offer.id], 'engage')
  assert.deepEqual(confirmed.social, aligned.social)
  assert.deepEqual(confirmed.socialWallets, aligned.socialWallets)

  const revised = {
    ...aligned,
    social: [...aligned.social, { ...priorPact, suspectId: alternate }],
  }
  assert.equal(
    getIncomingInteractions(revised).find(({ id }) => id === offer.id).response,
    'countered'
  )
  assert.strictEqual(
    respondToIncomingInteraction(revised, commandToken(revised), offer.id, 'engage'),
    revised
  )
  assert.equal(latestPact(revised.social, 'me', peer, revised.day)?.suspectId, alternate)
})

test('a submitted Social counter resolves only the opened Inbox vote offer', () => {
  const lunch = getToVotePlans(seed())
  const run = {
    ...lunch,
    socialWallets: recordSocialWallet(lunch, 'me', { energy: 10, influence: 100, info: 200 }),
  }
  const offer = getIncomingInteractions(run).find(({ kind }) => kind === 'vote-plan')
  const peer = offer.speaker.id
  const alternate = eligibleBanishmentTargets(run, 'me').find(
    (id) => ![peer, offer.target.id].includes(id)
  )
  const original = move(run, 'vote-plan', peer, { suspectId: offer.target.id })
  assert.equal(resolveIncomingVoteCounter(run, original, offer.id), original)
  assert.equal(resolveIncomingVoteCounter(run, run, offer.id), run)
  const counter = move(run, 'vote-plan', peer, { suspectId: alternate })
  assert.equal(resolveIncomingVoteCounter(run, counter, 'wrong-id'), counter)
  const resolved = restore(resolveIncomingVoteCounter(run, counter, offer.id))
  assert.equal(resolved.incomingResponses[offer.id], 'countered')
  assert.equal(
    getIncomingInteractions(resolved).find(({ id }) => id === offer.id).response,
    'countered'
  )
  assert.deepEqual(resolved.social, counter.social)
})

test('an older save with an accepted counter archives that offer', () => {
  const lunch = getToVotePlans(seed())
  const offer = getIncomingInteractions(lunch).find(({ kind }) => kind === 'vote-plan')
  const alternate = eligibleBanishmentTargets(lunch, 'me').find(
    (id) => ![offer.target.id, offer.speaker.id].includes(id)
  )
  const pact = {
    day: lunch.day,
    actorId: 'me',
    recipientId: offer.speaker.id,
    suspectId: alternate,
    kind: 'vote-plan',
    accepted: true,
  }
  const legacy = restore({ ...lunch, social: [...lunch.social, pact] })
  assert.equal(
    getIncomingInteractions(legacy).find(({ id }) => id === offer.id).response,
    'countered'
  )
  const refused = { ...lunch, social: [...lunch.social, { ...pact, accepted: false }] }
  assert.equal(
    getIncomingInteractions(refused).find(({ id }) => id === offer.id).response,
    undefined
  )
})

test('an invalidated vote pact and a direct shield request pause the corresponding phase', () => {
  const lunch = getToVotePlans(seed())
  const changed = {
    ...lunch,
    votePlans: {
      day: lunch.day,
      kind: 'change',
      previousTargetId: lunch.immunityId,
      contacts: [{ speakerId: 'noa', targetId: 'finn' }],
    },
  }
  const replacement = getIncomingInteractions(changed).find(({ kind }) => kind === 'vote-plan')
  assert.equal(replacement.required, true)
  assert.strictEqual(advanceDayAftermath(changed, commandToken(changed)), changed)
  const replied = restore(
    respondToIncomingInteraction(changed, commandToken(changed), replacement.id, 'listen')
  )
  assert.equal(advanceDayAftermath(replied, commandToken(replied)).phase, 'social')

  const deals = getToShields(lunch)
  const requested = {
    ...deals,
    private: {
      ...deals.private,
      safetyStandings: { ...deals.private.safetyStandings, requestId: 'noa' },
    },
  }
  const request = getIncomingInteractions(requested).find(({ kind }) => kind === 'shield-request')
  assert.equal(request.required, true)
  assert.strictEqual(advanceDayAftermath(requested, commandToken(requested)), requested)
  const kept = restore(
    respondToIncomingInteraction(requested, commandToken(requested), request.id, 'decline')
  )
  assert(kept.private.nightShieldIds.includes('me'))
  assert.equal(advanceDayAftermath(kept, commandToken(kept)).phase, 'round-table')
})

test('a guest who gifted the player a Night Shield cannot ask for one back that evening', () => {
  const deals = getToShields(getToVotePlans(seed()))
  const donor = 'pax'
  const otherAlly = 'guest-1'
  const allied = {
    ...deals,
    private: { ...deals.private, nightShieldIds: [donor, deals.humanId] },
    social: [
      ...deals.social,
      {
        day: deals.day,
        actorId: donor,
        recipientId: deals.humanId,
        kind: 'alliance',
        accepted: true,
      },
    ],
  }
  const gifted = applySocialMove(allied, commandToken(allied), {
    kind: 'shield-gift',
    actorId: donor,
    recipientId: deals.humanId,
  })
  assert.notStrictEqual(gifted, allied)
  assert.deepEqual(gifted.private.nightShieldIds, [deals.humanId, deals.humanId])

  const fresh = openShieldDeals(gifted)
  const shieldRequest = ({ kind }) => kind === 'shield-request'
  assert.equal(fresh.private.safetyStandings.requestId, undefined)
  assert.equal(getIncomingInteractions(fresh).find(shieldRequest), undefined)
  assert(
    getIncomingInteractions(fresh).some(
      ({ kind, speaker }) => kind === 'shield-gift' && speaker.id === donor
    )
  )

  const stale = restore({
    ...fresh,
    private: {
      ...fresh.private,
      safetyStandings: { ...fresh.private.safetyStandings, requestId: donor },
    },
  })
  assert.equal(getIncomingInteractions(stale).find(shieldRequest), undefined)
  assert.strictEqual(
    respondToIncomingInteraction(
      stale,
      commandToken(stale),
      `${stale.day}:shield-request`,
      'engage'
    ),
    stale
  )
  const notice = getIncomingInteractions(stale).find(({ kind }) => kind === 'shield-gift')
  assert.equal(notice.policy, 'acknowledgement-required')
  assert.strictEqual(advanceDayAftermath(stale, commandToken(stale)), stale)
  assert.strictEqual(
    respondToIncomingInteraction(stale, commandToken(stale), notice.id, 'dismiss'),
    stale
  )
  const acknowledged = restore(
    respondToIncomingInteraction(stale, commandToken(stale), notice.id, 'acknowledge')
  )
  assert.equal(advanceDayAftermath(acknowledged, commandToken(acknowledged)).phase, 'round-table')

  const anotherAlly = openShieldDeals({
    ...gifted,
    social: [
      ...gifted.social,
      {
        day: gifted.day,
        actorId: otherAlly,
        recipientId: gifted.humanId,
        kind: 'alliance',
        accepted: true,
      },
    ],
  })
  assert.equal(getIncomingInteractions(anotherAlly).find(shieldRequest)?.speaker.id, otherAlly)
  const alreadyProtected = move(anotherAlly, 'shield-gift', otherAlly)
  assert(alreadyProtected.private.nightShieldIds.includes(deals.humanId))
  assert.equal(getIncomingInteractions(alreadyProtected).find(shieldRequest), undefined)
})
