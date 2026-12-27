import { describe, expect, it } from 'vitest'
import {
  buildBetrayalsLiveAllianceRoom,
  buildBetrayalsLiveConclaveRoom,
  buildBetrayalsLiveTableRoom,
} from './betrayalsLiveGroup'
import { prepareBetrayalsLiveTurn } from './betrayalsLiveClient'
import { answerBetrayalsLiveDecision } from './betrayalsLiveDecisions'
import { explicitLiveReaction } from './betrayalsLiveReactions'
import { BETRAYALS_AI_POOL } from './cast'
import { betrayalsCastNames } from './localization/castNamesBg'
import { formatInvestigationMessage } from './investigationRecords'
import { conclaveGuests, type ConclaveView } from './night'
import { getSocialView, relationship } from './perception'
import { restoreRun, saveRun } from './persistence'
import { commandToken, startRun, type Run } from './run'
import {
  buildTableBallots,
  listenToTable,
  recordLiveTableReaction,
  startTableDiscussionClock,
} from './table'

const displayName = (_: string, name: string) => name

function makeRun(): Run {
  return startRun(
    { id: 'human', name: 'Georgi' },
    BETRAYALS_AI_POOL,
    { realityMode: 'off' },
    { id: 'live-groups', roleSeed: 32, publicSeed: 12 }
  )
}

describe('Betrayals Live group rooms', () => {
  it('only opens a group to active members and keeps a blind ballot out of its dialogue', () => {
    const initial = makeRun()
    const [human, ally, outsider, target] = initial.seats
    const group = {
      id: 'group-one',
      name: 'Evening Pact',
      leaderId: ally.id,
      memberIds: [human.id, ally.id],
    }
    const active: Run = {
      ...initial,
      phase: 'social',
      seats: initial.seats.map((seat) =>
        seat.id === outsider.id ? { ...seat, exit: { cause: 'banished', day: 1 } } : seat
      ),
      lastTable: {
        banishedId: outsider.id,
        blind: true,
        tally: {},
        tiedByDraw: false,
        revealedBallots: [{ voterId: ally.id, targetId: human.id }],
      },
      social: [
        {
          day: 1,
          kind: 'found-alliance',
          actorId: ally.id,
          recipientId: ally.id,
          accepted: true,
          alliance: group,
        },
        {
          day: 1,
          kind: 'vote-plan',
          actorId: human.id,
          recipientId: ally.id,
          suspectId: target.id,
          accepted: true,
        },
      ],
    }
    const room = buildBetrayalsLiveAllianceRoom(active, group.id, 'en', displayName)
    expect(room?.speakers.map(({ id }) => id)).toEqual([ally.id])
    expect(room?.context).not.toContain('voted against')
    expect(room?.castleFacts).not.toHaveProperty('privateVote')
    expect(answerBetrayalsLiveDecision(room!, [], 'What’s our vote plan?', ally.id)).toBeUndefined()
    expect(answerBetrayalsLiveDecision(room!, [], 'Who did you vote for?', ally.id)?.text).toBe(
      'That was a secret ballot. The names stayed private.'
    )
    expect(
      buildBetrayalsLiveAllianceRoom(
        { ...active, humanId: outsider.id },
        group.id,
        'en',
        displayName
      )
    ).toBeUndefined()
    const publicVote = { ...active, lastTable: { ...active.lastTable!, blind: false } }
    expect(
      buildBetrayalsLiveAllianceRoom(publicVote, group.id, 'en', displayName)?.context
    ).toContain('voted against Georgi')
  })

  it('carries public support and disruption into relationships and actual banishment ballots', () => {
    const initial: Run = { ...makeRun(), phase: 'round-table' }
    const [, guest, observer] = initial.seats
    const at = Date.now()
    const run = startTableDiscussionClock(initial, commandToken(initial), at)
    const move = (
      active: Run,
      requestId: string,
      reaction: 'hostile' | 'supportive' | 'reconciling'
    ) =>
      recordLiveTableReaction(
        active,
        commandToken(active),
        { requestId, reaction, responderId: guest.id, targetId: guest.id },
        at
      )
    const bond = (active: Run, id: string) =>
      relationship(getSocialView(active, id), id, active.humanId).bond
    const supportive = move(run, 'support', 'supportive')
    const hostile = move(move(run, 'attack-one', 'hostile'), 'attack-two', 'hostile')
    expect(bond(supportive, guest.id)).toBeGreaterThan(bond(run, guest.id))
    expect(bond(hostile, guest.id)).toBeLessThan(bond(hostile, observer.id))
    expect(bond(move(hostile, 'sorry', 'reconciling'), guest.id)).toBeGreaterThan(
      bond(hostile, guest.id)
    )
    expect(move(hostile, 'attack-two', 'hostile')).toBe(hostile)

    const againstPlayer = (active: Run) =>
      buildTableBallots(active, observer.id).filter(({ targetId }) => targetId === active.humanId)
    expect(againstPlayer(hostile).length).toBeGreaterThan(againstPlayer(run).length)
    expect(againstPlayer({ ...hostile, immunityId: run.humanId })).toHaveLength(0)
    expect(
      recordLiveTableReaction(
        hostile,
        commandToken(hostile),
        { requestId: 'late', reaction: 'hostile', responderId: guest.id },
        run.tableDeadline!
      )
    ).toBe(hostile)
    saveRun(localStorage, 'live-table-test', hostile)
    expect(restoreRun(localStorage, 'live-table-test')).toMatchObject({
      status: 'ready',
      run: { social: hostile.social },
    })
  })

  it('distinguishes a serious attack or apology from a question or playful exchange on an older gateway', () => {
    expect(explicitLiveReaction("Noa, you're an idiot.", 'Noa')).toBe('hostile')
    expect(explicitLiveReaction("Noa, you're an idiot. Just kidding.", 'Noa')).toBeUndefined()
    expect(
      explicitLiveReaction("I don't follow your case, Noa. What's your evidence?", 'Noa')
    ).toBeUndefined()
    expect(explicitLiveReaction("Noa, I'm sorry I interrupted.", 'Noa')).toBe('reconciling')
    expect(explicitLiveReaction('Доверявам се на Ноа.')).toBe('supportive')
  })

  it('keeps the first Round Table speakers stable and sends only public context', () => {
    const initial = makeRun()
    const run: Run = {
      ...initial,
      phase: 'round-table',
      private: { ...initial.private, hiddenBetrayerIds: ['private-game-marker'] },
    }
    const room = (active: Run) =>
      buildBetrayalsLiveTableRoom(active, 'en', formatInvestigationMessage, displayName)
    const first = room(run)
    expect(first?.room).toBe('table')
    expect(first?.scope).toBe(`round-table:${run.day}`)
    expect(first?.speakers).toHaveLength(3)
    expect(first?.opening?.length).toBeGreaterThan(0)
    expect(
      first?.opening?.every(
        ({ speakerId, text }) => text && first.speakers.some(({ id }) => id === speakerId)
      )
    ).toBe(true)
    expect(new Set(first?.speakers.map(({ id }) => id)).size).toBe(3)
    expect(first?.speakers.map(({ id }) => id)).not.toContain(run.humanId)
    expect(JSON.stringify(first)).not.toContain('private-game-marker')
    const afterListening = listenToTable(run, commandToken(run))
    expect(afterListening).not.toBe(run)
    expect(room(afterListening)?.speakers).toEqual(first?.speakers)
    expect(room({ ...run, tableSway: null })).toBeUndefined()
    expect(
      room({
        ...run,
        seats: run.seats.map((seat) =>
          seat.id === run.humanId ? { ...seat, exit: { day: run.day, cause: 'banished' } } : seat
        ),
      })
    ).toBeUndefined()
  })

  it('routes named turns across the living cast and keeps whole names distinct', () => {
    const noa = BETRAYALS_AI_POOL.find(({ id }) => id === 'noa')!
    const cast = [...BETRAYALS_AI_POOL.filter(({ id }) => id !== noa.id).slice(0, 23), noa]
    const initial = startRun(
      { id: 'human', name: 'Georgi' },
      cast,
      { realityMode: 'off' },
      { id: 'live-named-guests', roleSeed: 32, publicSeed: 12 }
    )
    const guests = initial.seats.filter(({ id }) => id !== initial.humanId && id !== noa.id)
    const run: Run = {
      ...initial,
      phase: 'round-table',
      tableArguments: guests.slice(0, 3).map(({ id }) => ({
        speakerId: id,
        targetId: initial.humanId,
        tone: 'careful',
        basis: 'impression',
      })),
    }
    const localized = betrayalsCastNames(run.seats, run.humanId).byId
    const makeRoom = (active: Run) =>
      buildBetrayalsLiveTableRoom(
        active,
        'bg',
        formatInvestigationMessage,
        (id, name) => localized.get(id) ?? name
      )!
    const room = makeRoom(run)
    const names = (message: string) =>
      prepareBetrayalsLiveTurn(room, [], message, false).speakers.map(({ id }) => id)

    expect(room.speakers.map(({ id }) => id)).not.toContain(noa.id)
    expect(names('Noa, care to elaborate?')).toEqual([noa.id, room.speakers[0].id])
    expect(names('@' + localized.get(noa.id) + '?')[0]).toBe(noa.id)
    expect(
      prepareBetrayalsLiveTurn(
        room,
        [
          { speakerId: 'player', text: '@Noa, who did you vote for?' },
          { speakerId: noa.id, text: 'I voted for Kian.', fromBallot: true },
        ],
        'Who exactly?',
        false
      ).speakers[0].id
    ).toBe(noa.id)
    expect(names(room.speakers[0].name + ', @Noa, what did you see?')).toEqual([
      noa.id,
      room.speakers[0].id,
    ])
    expect(names('We should talk about a volcano and an anoa.')).not.toContain(noa.id)
    const [first, second] = room.speakers
    expect(names(first.name + ' and ' + second.name + ' heard it. Noa, what did you see?')[0]).toBe(
      noa.id
    )

    const banished = makeRoom({
      ...run,
      seats: run.seats.map((seat) =>
        seat.id === noa.id ? { ...seat, exit: { day: run.day, cause: 'banished' } } : seat
      ),
    })
    expect(
      prepareBetrayalsLiveTurn(banished, [], 'Noa?', false).speakers.map(({ id }) => id)
    ).not.toContain(noa.id)
  })

  it('excludes the Sealed Ballot and preserves hooded participant identities in a Conclave', () => {
    const initial = makeRun()
    const [, known, hooded, target] = initial.seats
    const run: Run = {
      ...initial,
      phase: 'night',
      private: {
        ...initial.private,
        betrayers: [initial.humanId, known.id, hooded.id],
        hiddenBetrayerIds: [hooded.id],
      },
    }
    const guests = conclaveGuests(run, run.humanId)
    const anonymous = guests.find(({ concealed }) => concealed)
    expect(anonymous).toBeDefined()
    const vote: ConclaveView = {
      targetIds: [target.id],
      proposals: [],
      discussion: [
        { speakerId: known.id, speakerName: known.name, argument: `What about ${target.name}?` },
      ],
    }
    const room = buildBetrayalsLiveConclaveRoom(run, vote, guests, 'en', displayName)
    expect(room?.scope).toBe(`conclave:${run.day}`)
    expect(room?.speakers.map(({ id }) => id)).toEqual([known.id, anonymous?.id])
    expect(room?.context).toContain(`Eligible nominees: ${target.name}`)
    expect(JSON.stringify(room)).not.toContain(hooded.name)
    expect(JSON.stringify(room)).not.toContain(hooded.id)
    expect(buildBetrayalsLiveConclaveRoom(run, vote, [], 'en', displayName)).toBeUndefined()
    expect(
      buildBetrayalsLiveConclaveRoom(run, { ...vote, sealed: true }, guests, 'en', displayName)
    ).toBeUndefined()
    expect(
      buildBetrayalsLiveConclaveRoom(run, { ...vote, runoff: '2–2' }, guests, 'en', displayName)
    ).toBeUndefined()
    expect(
      buildBetrayalsLiveConclaveRoom(
        run,
        vote,
        guests.filter(({ id }) => id === run.humanId),
        'en',
        displayName
      )
    ).toBeUndefined()
  })
})
