import { expect, it } from 'vitest'
import { BETRAYALS_AI_POOL } from './cast'
import { CASTLE_ROLE_PLAYTEST, castleRoleFor } from './castleRoles'
import { challengeGame, scoreField } from './challengeRotation'
import {
  bankChallengePrize,
  challengeContestantIds,
  chooseFatiguedSafety,
  resolveChallenge,
} from './challenges'
import { beginDayOne, openDayFlow } from './dayFlow'
import {
  advanceOpening,
  firstSeasonOpening,
  OPENING_GUEST_IDS,
  openingNightProtected,
  openingTableProtected,
  syncOpeningProgress,
  type OpeningAction,
  type OpeningGuest,
  type OpeningIntention,
} from './firstSeasonOpening'
import { getIncomingInteractions, respondToIncomingInteraction } from './incoming'
import { nightTargets, revealDawn } from './night'
import { hasPersonalAlliance, relationship } from './perception'
import { restoreRun, saveRun } from './persistence'
import {
  acknowledgeRole,
  advancePreparation,
  commandToken,
  startRun,
  viewFor,
  type IncomingAnswer,
  type Run,
} from './run'
import { applySocialMove } from './social'
import {
  advanceTableRound,
  buildTableBallots,
  resolveTable,
  revealTable,
  sleepRoundTable,
  tableTargets,
} from './table'

function start(
  welcome = true,
  previewCastleRole?: Parameters<typeof startRun>[3]['previewCastleRole'],
  seed = 12,
  hallMurder = false
) {
  return openDayFlow(
    startRun(
      { id: 'human', name: 'Guest' },
      BETRAYALS_AI_POOL,
      {
        realityMode: previewCastleRole ? 'tv' : 'off',
        ...(previewCastleRole && { castleRoles: true }),
      },
      {
        id: 'welcome-test',
        publicSeed: seed,
        roleSeed: seed,
        previewCastleRole,
        ...(welcome && {
          opening: { ...firstSeasonOpening(), hallMurder: hallMurder ? 'pending' : undefined },
        }),
      }
    )
  )
}

function reload(run: Run) {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
  saveRun(storage, 'profile', run)
  const restored = restoreRun(storage, 'profile')
  if (restored.status !== 'ready') throw new Error('Save failed at ' + run.firstSeasonOpening?.beat)
  return restored.run
}

const step = (run: Run, action: OpeningAction) => advanceOpening(run, commandToken(run), action)
const next = (run: Run) => step(run, { kind: 'continue' })
const guest = (run: Run, id: OpeningGuest) => step(run, { kind: 'contact', value: id })

function arriveAtBreakfast(
  run: Run,
  id: OpeningGuest = 'kian',
  intention: OpeningIntention = 'accept'
) {
  const answer = chooseOpeningContact(run, id, intention)
  const role = reload(next(answer))
  return reload(openDayFlow(acknowledgeRole(role, commandToken(role))))
}

function chooseOpeningContact(run: Run, id: OpeningGuest, intention: OpeningIntention) {
  const greeting = reload(next(run))
  const reaction = reload(
    step(greeting, { kind: 'greeting', value: id === 'ivy' ? 'neutral' : id })
  )
  const choose = reload(next(reaction))
  const proposal = reload(guest(choose, id))
  return reload(step(proposal, { kind: 'intention', value: intention }))
}

it('guarantees the real three cast seats without changing the existing role draw or cast size', () => {
  for (let seed = 0; seed < 100; seed++) {
    const run = start(true, undefined, seed)
    expect(run.seats).toHaveLength(25)
    expect(run.private.betrayers).toHaveLength(
      start(false, undefined, seed).private.betrayers.length
    )
    for (const id of OPENING_GUEST_IDS)
      expect(run.seats.filter((seat) => seat.id === id)).toHaveLength(1)
    expect(viewFor(run, run.humanId).seats.every((seat) => !('role' in seat))).toBe(true)
  }
  const returning = start(false)
  expect(reload(returning).firstSeasonOpening).toBeUndefined()
  expect(acknowledgeRole(returning, commandToken(returning)).phase).toBe('dawn')
})

const intentions = ['accept', 'defer', 'decline'] as const
const replies = ['engage', 'listen', 'dismiss'] as const
const pairings = OPENING_GUEST_IDS.flatMap((id) =>
  intentions.flatMap((intention) => replies.map((reply) => [id, intention, reply] as const))
)

it.each(pairings)('%s / %s / %s uses the real breakfast consent path', (id, intention, answer) => {
  const breakfast = arriveAtBreakfast(start(), id, intention)
  expect(breakfast.lastDawn).toBeUndefined()
  const welcome = getIncomingInteractions(breakfast).find(
    ({ kind }) => kind === 'welcome-breakfast'
  )!
  expect(welcome.speaker.id).toBe(id)
  expect(welcome.required).toBe(true)
  expect(getIncomingInteractions(breakfast).some(({ kind }) => kind === 'castle-moment')).toBe(
    false
  )
  expect(hasPersonalAlliance(breakfast.social, breakfast.humanId, id)).toBe(false)
  expect(advancePreparation(breakfast, commandToken(breakfast))).toBe(breakfast)
  const response: IncomingAnswer | 'decline' = answer === 'dismiss' ? 'decline' : answer
  const answered = respondToIncomingInteraction(
    breakfast,
    commandToken(breakfast),
    welcome.id,
    response
  )
  const saved = reload(answered)
  const accepted = intention === 'accept' && answer === 'engage'
  expect(hasPersonalAlliance(saved.social, saved.humanId, id)).toBe(accepted)
  if (accepted)
    expect(relationship(saved.social, id, saved.humanId).bond).toBeGreaterThan(
      relationship(breakfast.social, id, breakfast.humanId).bond
    )
  expect(saved.firstSeasonOpening?.breakfastReply).toBe(answer)
  expect(respondToIncomingInteraction(saved, commandToken(breakfast), welcome.id, response)).toBe(
    saved
  )
  expect(respondToIncomingInteraction(saved, commandToken(saved), welcome.id, response)).toBe(saved)
  expect(advancePreparation(saved, commandToken(saved)).phase).toBe('immunity')
})

it.each(['loyal', 'betrayer', ...CASTLE_ROLE_PLAYTEST] as const)(
  'hands off the assigned %s role privately',
  (role) => {
    const placed = start(true, role)
    const breakfast = arriveAtBreakfast(placed)
    expect(breakfast.private.betrayers).toEqual(placed.private.betrayers)
    expect(castleRoleFor(breakfast, placed.humanId)).toEqual(castleRoleFor(placed, placed.humanId))
    expect(viewFor(breakfast, placed.humanId).teammateIds).toEqual(
      viewFor(placed, placed.humanId).teammateIds
    )
  }
)

it('skips and resumes any scene on the same saved run, without a new pact or role draw', () => {
  const first = start()
  const hall = {
    ...first,
    firstSeasonOpening: { ...first.firstSeasonOpening!, beat: 'hall' as const },
  }
  const greeting = next(first)
  expect(next(reload(hall))).toEqual(greeting)
  const reaction = step(greeting, { kind: 'greeting', value: 'kian' })
  const contact = next(reaction)
  const proposal = guest(contact, 'kian')
  const answer = step(proposal, { kind: 'intention', value: 'accept' })
  const role = next(answer)
  const breakfast = openDayFlow(acknowledgeRole(role, commandToken(role)))
  for (const beat of [
    first,
    hall,
    greeting,
    reaction,
    contact,
    proposal,
    answer,
    role,
    breakfast,
  ]) {
    const skipped = reload(step(beat, { kind: 'skip' }))
    const dawn = openDayFlow(acknowledgeRole(skipped, commandToken(skipped)))
    expect(dawn.id).toBe(first.id)
    expect(dawn.seats).toEqual(first.seats)
    expect(dawn.private.betrayers).toEqual(first.private.betrayers)
    expect(dawn.social).toEqual(beat.social)
    expect(dawn.firstSeasonOpening?.beat).toBe('skipped')
    const offer = getIncomingInteractions(dawn).find(({ kind }) => kind === 'welcome-breakfast')
    if (beat.firstSeasonOpening?.intention) expect(offer?.required).toBe(false)
    else expect(offer).toBeUndefined()
    expect(hasPersonalAlliance(dawn.social, 'human', 'kian')).toBe(false)
  }
  expect(advanceOpening(greeting, commandToken(first), { kind: 'continue' })).toBe(greeting)
})

it.each(['nova', 'ivy'] as const)(
  'plays the Great Hall murder once and follows up after the challenge with %s',
  (contact) => {
    const started = start(true, 'loyal', 12, true)
    expect(started.private.betrayers).not.toContain('ivy')
    expect(castleRoleFor(started, 'ivy')).toBeUndefined()
    const answer = chooseOpeningContact(started, contact, 'accept')
    const dark = reload(next(answer))
    expect(dark.firstSeasonOpening?.beat).toBe('blackout')
    expect(dark.seats.find(({ id }) => id === 'ivy')?.exit).toBeUndefined()
    const revealed = reload(next(dark))
    expect(revealed.firstSeasonOpening).toMatchObject({ beat: 'incident', hallMurder: 'revealed' })
    expect(revealed.seats.find(({ id }) => id === 'ivy')?.exit).toEqual({
      cause: 'plain-sight',
      day: 1,
    })
    expect(advanceOpening(revealed, commandToken(dark), { kind: 'continue' })).toBe(revealed)
    expect(revealed.private.betrayers).toEqual(started.private.betrayers)
    expect(revealed.lastDawn).toBeUndefined()
    expect(revealed.private.pendingNight).toBeUndefined()
    const role = reload(next(revealed))
    const offer = reload(beginDayOne(role, commandToken(role)))
    expect(offer.firstSeasonOpening).toMatchObject({ beat: 'protection', pactGuest: 'kian' })
    expect(advancePreparation(offer, commandToken(offer))).toBe(offer)
    const decision =
      contact === 'ivy'
        ? step(offer, { kind: 'pact', value: 'decline' })
        : step(reload(step(offer, { kind: 'pact', value: 'nova' })), {
            kind: 'pact',
            value: 'accept',
          })
    expect(hasPersonalAlliance(decision.social, decision.humanId, 'kian')).toBe(false)
    expect(hasPersonalAlliance(reload(decision).social, decision.humanId, 'nova')).toBe(
      contact === 'nova'
    )
    expect(advanceOpening(decision, commandToken(offer), { kind: 'pact', value: 'accept' })).toBe(
      decision
    )
    const immunity = reload(advancePreparation(decision, commandToken(decision)))
    expect(immunity).toMatchObject({
      phase: 'immunity',
      day: 1,
      firstSeasonOpening: { beat: 'immunity' },
    })
    expect(openingNightProtected(immunity, immunity.humanId)).toBe(true)
    expect(openingTableProtected(immunity, immunity.humanId)).toBe(true)
    expect(challengeContestantIds(immunity)).not.toContain('ivy')
    expect(getIncomingInteractions(immunity).some(({ kind }) => kind === 'welcome-breakfast')).toBe(
      false
    )
    const game = challengeGame(immunity)!
    expect(game.key).toBe('majorityRules')
    const result = resolveChallenge(
      immunity,
      commandToken(immunity),
      scoreField(immunity, game),
      game.key
    )
    const lunch = reload(bankChallengePrize(result, commandToken(result)))
    const messages = getIncomingInteractions(lunch)
    expect(messages.find(({ kind }) => kind === 'castle-moment')).toMatchObject({
      speaker: { id: 'nova' },
    })
    const invitation = messages.find(({ kind }) => kind === 'welcome-breakfast')
    if (contact === 'ivy') expect(invitation).toBeUndefined()
    else {
      expect(invitation).toMatchObject({
        speaker: { id: contact },
        title: 'Over lunch',
        required: false,
        welcomeBreakfast: { pact: false, pactActive: true },
      })
      const accepted = respondToIncomingInteraction(
        lunch,
        commandToken(lunch),
        invitation!.id,
        'engage'
      )
      expect(hasPersonalAlliance(reload(accepted).social, lunch.humanId, contact)).toBe(true)
      expect(accepted.social.filter(({ kind }) => kind === 'alliance')).toHaveLength(1)
    }
  }
)

it('records Kian’s accepted offer once and keeps the pact after restoring the run', () => {
  const answer = chooseOpeningContact(start(true, 'loyal', 12, true), 'ivy', 'defer')
  const role = next(next(next(answer)))
  const offer = beginDayOne(role, commandToken(role))
  const accepted = reload(step(offer, { kind: 'pact', value: 'accept' }))
  expect(hasPersonalAlliance(accepted.social, accepted.humanId, 'kian')).toBe(true)
  expect(hasPersonalAlliance(accepted.social, accepted.humanId, 'nova')).toBe(false)
  expect(step(accepted, { kind: 'pact', value: 'accept' })).toBe(accepted)
})

const conversationSkips = (
  ['approach', 'hall', 'greeting', 'reaction', 'contact', 'proposal', 'answer'] as const
).flatMap((beat) =>
  (['accept', 'decline', 'nova'] as const).map((choice) => [beat, choice] as const)
)

it.each(conversationSkips)(
  'skipping %s keeps the murder, role and %s pact choice through saved boundaries',
  (beat, choice) => {
    const started = start(true, 'loyal', 12, true)
    const greeting = next(started)
    const reaction = step(greeting, { kind: 'greeting', value: 'kian' })
    const contact = next(reaction)
    const proposal = guest(contact, 'nova')
    const answer = step(proposal, { kind: 'intention', value: 'accept' })
    const conversations = {
      approach: started,
      hall: {
        ...started,
        firstSeasonOpening: { ...started.firstSeasonOpening!, beat: 'hall' as const },
      },
      greeting,
      reaction,
      contact,
      proposal,
      answer,
    }
    const before = reload(conversations[beat])
    const blackout = reload(step(before, { kind: 'skip' }))
    expect(blackout.firstSeasonOpening).toMatchObject({
      beat: 'blackout',
      skippedConversations: true,
    })
    expect(blackout.social).toEqual(before.social)
    expect(step(blackout, { kind: 'skip' })).toBe(blackout)
    const incident = reload(next(blackout))
    expect(incident.seats.filter(({ exit }) => exit)).toEqual([
      expect.objectContaining({ id: 'ivy', exit: { cause: 'plain-sight', day: 1 } }),
    ])
    expect(advanceOpening(incident, commandToken(blackout), { kind: 'continue' })).toBe(incident)
    const role = reload(next(incident))
    expect(role).toMatchObject({ phase: 'role-reveal', firstSeasonOpening: { beat: 'role' } })
    expect(role.private).toEqual(started.private)
    const kianOffer = reload(beginDayOne(role, commandToken(role)))
    expect(kianOffer).toMatchObject({
      phase: 'dawn',
      firstSeasonOpening: { beat: 'protection', pactGuest: 'kian' },
    })
    expect(advancePreparation(kianOffer, commandToken(kianOffer))).toBe(kianOffer)
    const offer =
      choice === 'nova' ? reload(step(kianOffer, { kind: 'pact', value: 'nova' })) : kianOffer
    expect(offer.firstSeasonOpening?.pactGuest).toBe(choice === 'nova' ? 'nova' : 'kian')
    const pactAction = { kind: 'pact', value: choice === 'decline' ? 'decline' : 'accept' } as const
    const decision = reload(step(offer, pactAction))
    expect(decision.firstSeasonOpening?.beat).toBe('breakfast')
    expect(hasPersonalAlliance(decision.social, decision.humanId, 'kian')).toBe(choice === 'accept')
    expect(hasPersonalAlliance(decision.social, decision.humanId, 'nova')).toBe(choice === 'nova')
    expect(decision.social.filter(({ kind }) => kind === 'alliance')).toHaveLength(
      choice === 'decline' ? 0 : 1
    )
    expect(step(decision, pactAction)).toBe(decision)
    expect(advanceOpening(decision, commandToken(offer), pactAction)).toBe(decision)
    const immunity = reload(advancePreparation(decision, commandToken(decision)))
    expect(immunity).toMatchObject({ phase: 'immunity', firstSeasonOpening: { beat: 'immunity' } })
    expect(challengeContestantIds(immunity)).not.toContain('ivy')
    const game = challengeGame(immunity)!
    const result = reload(
      resolveChallenge(immunity, commandToken(immunity), scoreField(immunity, game), game.key)
    )
    const lunch = reload(bankChallengePrize(result, commandToken(result)))
    expect(lunch.firstSeasonOpening?.beat).toBe('lunch')
    const complete = reload(next(lunch))
    expect(complete.firstSeasonOpening?.beat).toBe('complete')
    expect(complete.social.filter(({ kind }) => kind === 'alliance')).toEqual(
      decision.social.filter(({ kind }) => kind === 'alliance')
    )
  }
)

it.each([true, false])('banks a real result once before lunch (the player wins: %s)', (wins) => {
  const run = arriveAtBreakfast(start())
  const offer = getIncomingInteractions(run).find(({ kind }) => kind === 'welcome-breakfast')!
  const replied = respondToIncomingInteraction(run, commandToken(run), offer.id, 'engage')
  const checkedIn = syncOpeningProgress(
    replied,
    applySocialMove(replied, commandToken(replied), {
      actorId: replied.humanId,
      recipientId: offer.speaker.id,
      kind: 'rapport',
    })
  )
  expect(checkedIn.firstSeasonOpening?.socialAction).toBe(true)
  const immunity = advancePreparation(checkedIn, commandToken(checkedIn))
  const game = challengeGame(immunity)!
  expect(game.key).toBe('majorityRules')
  expect(challengeContestantIds(immunity)).toHaveLength(25)
  const scores = scoreField(immunity, game, { score: wins ? 6 : 0 }).map((entry, i) => {
    const score = entry.contestantId === immunity.humanId ? (wins ? 6 : 0) : 1 + (i % 5)
    return { ...entry, placement: undefined, score, rankScore: score }
  })
  const result = reload(resolveChallenge(immunity, commandToken(immunity), scores, game.key))
  expect(result.immunityId === result.humanId).toBe(wins)
  expect(result.firstSeasonOpening?.beat).toBe('immunity')
  expect(result.pot).toBe(0)
  expect(result.pendingChallengePrize).toBeDefined()
  const lunch = reload(bankChallengePrize(result, commandToken(result)))
  expect(lunch.firstSeasonOpening?.beat).toBe('lunch')
  expect(lunch.pot).toBe(result.pendingChallengePrize?.amount)
  expect(bankChallengePrize(lunch, commandToken(lunch))).toBe(lunch)
  expect(reload(next(lunch)).firstSeasonOpening?.beat).toBe('complete')
})

it('lets the Fatigued guest save their participation for Safety and keeps the AI prize', () => {
  const started = arriveAtBreakfast(start(true, 'fatigued'))
  const offer = getIncomingInteractions(started).find(({ kind }) => kind === 'welcome-breakfast')!
  const replied = respondToIncomingInteraction(started, commandToken(started), offer.id, 'engage')
  const immunity = advancePreparation(replied, commandToken(replied))
  const prepared = chooseFatiguedSafety(immunity)
  const game = challengeGame(prepared)!
  expect(challengeContestantIds(prepared)).not.toContain(prepared.humanId)
  const result = reload(
    resolveChallenge(prepared, commandToken(prepared), scoreField(prepared, game), game.key)
  )
  expect(result.phase).toBe('after-immunity')
  expect(result.immunityId).not.toBe(prepared.humanId)
  expect(reload(bankChallengePrize(result, commandToken(result))).firstSeasonOpening?.beat).toBe(
    'lunch'
  )
})

it('protects the first Table through a runoff and releases night independently after a no-victim resolution', () => {
  const started = step(start(), { kind: 'skip' })
  const table: Run = { ...started, phase: 'round-table', dayFlow: undefined }
  const [a, b, c] = table.seats.filter(({ id }) => id !== table.humanId)
  const decisive = table.seats.at(-1)!
  const ballots = table.seats
    .filter(({ id }) => ![a.id, b.id, decisive.id].includes(id))
    .map(({ id }, index) => ({ voterId: id, targetId: index < 11 ? a.id : b.id }))
  ballots.push(
    { voterId: a.id, targetId: b.id },
    { voterId: b.id, targetId: a.id },
    { voterId: decisive.id, targetId: c.id }
  )
  expect(tableTargets(table, a.id)).not.toContain(table.humanId)
  const counted = resolveTable(table, commandToken(table), ballots)
  expect(counted.runoffIds).toEqual([a.id, b.id].sort())
  expect(counted.firstSeasonOpening?.tableResolved).toBeUndefined()
  let last = counted
  for (let round = 2; round <= 3 && last.phase !== 'table-reveal'; round++) {
    const runoff = advanceTableRound(last, commandToken(last))
    last = resolveTable(runoff, commandToken(runoff), buildTableBallots(runoff, a.id))
  }
  expect(last.phase).toBe('table-reveal')
  const afterTable = revealTable(last, commandToken(last))
  expect(afterTable.firstSeasonOpening?.tableResolved).toBe(true)
  expect(openingNightProtected(afterTable, table.humanId)).toBe(true)
  expect(openingTableProtected(afterTable, table.humanId)).toBe(false)

  const noVictim: Run = {
    ...started,
    phase: 'night-resolved',
    private: { ...started.private, pendingNight: { targetId: null, blocked: true } },
  }
  const afterNight = revealDawn(noVictim, commandToken(noVictim))
  expect(afterNight.firstSeasonOpening?.nightResolved).toBe(true)
  expect(openingNightProtected(afterNight, started.humanId)).toBe(false)
  expect(openingTableProtected(afterNight, started.humanId)).toBe(true)
  const loyalNight: Run = {
    ...started,
    phase: 'night',
    private: {
      ...started.private,
      betrayers: [a.id, b.id, c.id],
    },
  }
  expect(nightTargets(loyalNight, a.id)).not.toContain(started.humanId)
  expect(
    nightTargets({ ...loyalNight, firstSeasonOpening: afterNight.firstSeasonOpening }, a.id)
  ).toContain(started.humanId)
})

it('ends Table protection when the Bad Witch cancels it and keeps first-night protection', () => {
  const started = step(start(true, 'bad-witch'), { kind: 'skip' })
  const table: Run = { ...started, phase: 'round-table', dayFlow: undefined }
  const cancelled = sleepRoundTable(table, commandToken(table))

  expect(cancelled.phase).toBe('night')
  expect(openingTableProtected(cancelled, table.humanId)).toBe(false)
  expect(openingNightProtected(cancelled, table.humanId)).toBe(true)
})
