import { describe, expect, it } from 'vitest'
import { translateBetrayals } from './localization/useBetrayalsLanguage'
import { commandToken, startRun, type Run, type TableArgument } from './run'
import { listenToTable, tableDiscussion } from './table'
import { tableDialogue, tableExchangeDialogue } from './tableDialogue'
import { tableObservation } from './tableObservations'

function fixture(): Run {
  const run = startRun(
    { id: 'human', name: 'Georgi' },
    Array.from({ length: 24 }, (_, index) => ({ id: `guest-${index}`, name: `Guest ${index}` })),
    { realityMode: 'off' },
    { id: 'public-table-record', roleSeed: 42, publicSeed: 28 }
  )
  return { ...run, day: 3, phase: 'round-table' }
}

const caseAgainst = (speakerId: string, targetId: string): TableArgument => ({
  speakerId,
  targetId,
  tone: 'careful',
  basis: 'record',
})

const bg: Parameters<typeof tableDialogue>[2] = (line, params) =>
  translateBetrayals('bg', line, params)

describe('Round Table contextual dialogue', () => {
  it('uses the previous public case and ballot to ask what changed, in both languages', () => {
    const run = fixture()
    const [, speaker, target, first, second, banished] = run.seats
    run.lastTable = {
      banishedId: banished.id,
      blind: false,
      tally: { [second.id]: 1, [banished.id]: 3 },
      tiedByDraw: false,
      campaigns: [caseAgainst(target.id, first.id)],
      revealedBallots: [{ voterId: target.id, targetId: second.id }],
    }
    const claim = caseAgainst(speaker.id, target.id)
    expect(tableDialogue(run, [claim])[0].argument).toBe(
      `${target.name}, you made a case against ${first.name}, then voted for ${second.name}. What changed?`
    )
    expect(tableDialogue(run, [claim], bg)[0].argument).toBe(
      `${target.name}, повдигна обвинение срещу ${first.name}, а после гласува срещу ${second.name}. Какво се промени?`
    )

    const ask = {
      ...caseAgainst(run.humanId, target.id),
      stance: 'question',
      exchange: true,
    } as const
    const [, response] = tableExchangeDialogue(run, ask, [claim])
    expect(response.speakerId).toBe(speaker.id)
    expect(response.argument).toContain(`${first.name}, then voted for ${second.name}`)
  })

  it('lets the named guest challenge a forceful accusation and a connected guest defend it separately', () => {
    const run = fixture()
    const [, speaker, target, ally] = run.seats
    const accusation = { ...caseAgainst(speaker.id, target.id), tone: 'forceful' } as const
    run.tableArguments = [accusation]
    const expanded = listenToTable(run, commandToken(run))
    expect(expanded.tableArguments?.[1]).toMatchObject({
      speakerId: target.id,
      targetId: speaker.id,
      stance: 'question',
    })
    expect(tableDiscussion(expanded)[1].argument).toBe(
      `${speaker.name}, you put my name out there. Say exactly what you saw.`
    )
    expect(tableDiscussion(expanded)[0]).toEqual(tableDiscussion(run)[0])
    expect(new Set(expanded.tableArguments?.map(({ speakerId }) => speakerId)).size).toBe(5)

    run.social = [{ day: run.day, actorId: ally.id, recipientId: target.id, kind: 'rapport' }]
    const defense = { ...caseAgainst(ally.id, target.id), stance: 'defend' } as const
    expect(tableDialogue(run, [accusation, defense])[1].argument).toContain(
      `I spoke with ${target.name} today. ${speaker.name}`
    )
  })

  it('relates an announced dawn departure only to a recorded vote', () => {
    const run = fixture()
    const [, speaker, target, departed, banished] = run.seats
    run.lastDawn = { day: run.day, eliminatedId: departed.id }
    run.lastTable = {
      banishedId: banished.id,
      blind: false,
      tally: { [target.id]: 1 },
      tiedByDraw: false,
      revealedBallots: [{ voterId: departed.id, targetId: target.id }],
    }
    const claim = caseAgainst(speaker.id, target.id)
    expect(tableDialogue(run, [claim])[0].argument).toContain(
      `${departed.name} voted for ${target.name}, then was gone at dawn.`
    )
    run.lastDawn.day--
    expect(tableDialogue(run, [claim])[0].argument).not.toContain(departed.name)
  })

  it('does not cite sealed votes, hidden roles or a private conversation the speaker never heard', () => {
    const run = fixture()
    const [, speaker, target, secret, other, banished] = run.seats
    const claim = { ...caseAgainst(speaker.id, target.id), basis: 'impression' } as const
    const original = tableDialogue(run, [claim])
    run.lastTable = {
      banishedId: banished.id,
      blind: true,
      tally: { [target.id]: 3 },
      tiedByDraw: false,
      campaigns: [caseAgainst(target.id, secret.id)],
      revealedBallots: [{ voterId: target.id, targetId: speaker.id }],
    }
    run.tableCount = {
      round: 1,
      tiedIds: [],
      ballots: [{ voterId: speaker.id, targetId: secret.id }],
    }
    run.social = [
      {
        day: run.day,
        actorId: secret.id,
        recipientId: other.id,
        suspectId: target.id,
        kind: 'share-suspicion',
        reaction: 'landed',
      },
    ]
    run.private.betrayers = [target.id, secret.id]
    expect(tableObservation(run, speaker.id, target.id)).toBeUndefined()
    expect(tableDialogue(run, [claim])).toEqual(original)
  })
})
