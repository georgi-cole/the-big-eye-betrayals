import { describe, expect, it } from 'vitest'
import { translateBetrayals } from './localization/useBetrayalsLanguage'
import { investigationFor } from './investigationRecords'
import { commandToken, startRun, type Run, type TableArgument } from './run'
import { listenToTable, recordTableExchange, tableDiscussion } from './table'
import { tableDialogue } from './tableDialogue'
import { roundTableVoicesBg } from './localization/roundTableVoices'
import { tableObservation } from './tableObservations'

function fixture(useNames = false): Run {
  const run = startRun(
    { id: 'human', name: 'Georgi' },
    Array.from({ length: 24 }, (_, index) => {
      const name = useNames ? ['Mimi', 'Ash', 'Quinn'][index] : undefined
      return { id: name?.toLowerCase() ?? `guest-${index}`, name: name ?? `Guest ${index}` }
    }),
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
    const english = tableDialogue(run, [claim])[0].argument
    const bulgarian = tableDialogue(run, [claim], bg)[0].argument
    for (const speech of [english, bulgarian]) {
      expect(speech).toContain(first.name)
      expect(speech).toContain(second.name)
    }
    expect(bulgarian).toMatch(/[А-Яа-я]/u)

    const ask = {
      ...caseAgainst(run.humanId, target.id),
      stance: 'question',
      exchange: true,
    } as const
    const response = tableDialogue(run, [claim, ask]).at(-1)?.reply
    expect(response?.speakerId).toBe(speaker.id)
    expect(response?.argument).toContain(first.name)
    expect(response?.argument).toContain(second.name)
  })

  it('makes a case and presses harder on Mimi’s vote change without repeating the exchange', () => {
    const run = fixture(true)
    const mimi = run.seats.find(({ id }) => id === 'mimi')!
    const ash = run.seats.find(({ id }) => id === 'ash')!
    const quinn = run.seats.find(({ id }) => id === 'quinn')!
    const banished = run.seats.find(
      ({ id }) => ![run.humanId, mimi.id, ash.id, quinn.id].includes(id)
    )!
    const earlyVote = { voterId: mimi.id, targetId: ash.id }
    const recentVote = { voterId: mimi.id, targetId: quinn.id }
    run.investigation = {
      ...investigationFor(run),
      votes: [
        { day: 1, ballots: [earlyVote] },
        { day: 2, ballots: [recentVote] },
      ],
    }
    run.lastTable = {
      banishedId: banished.id,
      blind: false,
      tally: { [quinn.id]: 1, [banished.id]: 3 },
      tiedByDraw: false,
      revealedBallots: [recentVote],
    }
    const careful = { targetId: mimi.id, tone: 'careful' } as const
    const forceful = { targetId: mimi.id, tone: 'forceful' } as const
    const afterCase = recordTableExchange(run, commandToken(run), careful)
    const afterPress = recordTableExchange(afterCase, commandToken(afterCase), forceful)
    const freshPress = recordTableExchange(run, commandToken(run), forceful)
    const afterward = recordTableExchange(freshPress, commandToken(freshPress), careful)

    const first = tableDiscussion(afterCase).slice(-2)
    const initialPress = tableDiscussion(freshPress).slice(-2)
    const followUp = tableDiscussion(afterPress).slice(-2)
    const easingOff = tableDiscussion(afterward).slice(-2)
    expect(first.map(({ verb }) => verb)).toEqual(['names', 'replies to'])
    expect(initialPress.map(({ verb }) => verb)).toEqual(['presses the case against', 'replies to'])
    expect(first[0].argument).toMatch(/Ash.*Quinn|Quinn.*Ash/u)
    expect(initialPress[0].argument).toMatch(/Ash.*Quinn/u)
    expect(followUp[0].argument).toMatch(/I heard your answer|I asked what changed/u)
    expect(easingOff[0].argument).toMatch(/more fairly|slow it down/u)
    expect(followUp[1].speakerId).toBe(mimi.id)
    expect(tableDiscussion(afterPress).slice(0, -2)).toEqual(tableDiscussion(afterCase))
    expect(
      new Set(
        [first[1], initialPress[1], followUp[1], easingOff[1]].map(({ argument }) => argument)
      ).size
    ).toBe(4)

    const localized = tableDiscussion(afterPress, bg).slice(-4)
    expect(localized.every(({ argument }) => /[А-Яа-я]/u.test(argument))).toBe(true)
    expect(localized[2].argument).toMatch(/Ash.*Quinn/u)
  })

  it('answers a direct question with the public vote change and varies repeated topics across speakers', () => {
    const run = fixture()
    const [, pax, fin, remy, banished] = run.seats
    run.lastTable = {
      banishedId: banished.id,
      blind: false,
      tally: { [fin.id]: 1 },
      tiedByDraw: false,
      revealedBallots: [{ voterId: pax.id, targetId: fin.id }],
    }
    run.investigation = {
      ...investigationFor(run),
      votes: [{ day: 1, ballots: [{ voterId: pax.id, targetId: remy.id }] }],
    }
    const ask = {
      ...caseAgainst(run.humanId, pax.id),
      stance: 'question',
      exchange: true,
    } as const
    const voices = new Set<string>()
    for (let publicSeed = 0; publicSeed < 50; publicSeed++) {
      const current = { ...run, publicSeed, tableArguments: [ask] }
      const [question, response] = tableDiscussion(current)
      expect(question.argument).toContain(fin.name)
      expect(question.argument).toContain(remy.name)
      expect(response.speakerId).toBe(pax.id)
      expect(response.argument).toContain(fin.name)
      expect(tableDiscussion(current, bg)[1].argument).toMatch(/[А-Яа-я]/u)
      voices.add(response.argument)
    }
    expect(voices.size).toBe(4)

    const repeatedQuestions = [
      ...run.seats.slice(5, 8).map(({ id }) => ({
        ...caseAgainst(id, pax.id),
        stance: 'question' as const,
      })),
      ask,
    ]
    const responses = tableDiscussion({ ...run, tableArguments: repeatedQuestions }).filter(
      ({ verb }) => verb === 'replies to'
    )
    expect(responses).toHaveLength(4)
    expect(new Set(responses.map(({ argument }) => argument)).size).toBe(4)
  })

  it('keeps over two hundred localized templates with matching placeholders', () => {
    const lines = Object.entries(roundTableVoicesBg)
    expect(lines.length).toBeGreaterThan(240)
    const slots = (text: string) => new Set(text.match(/\{\w+\}/gu))
    for (const [source, translation] of lines) {
      expect(slots(translation)).toEqual(slots(source))
      expect(translation).toMatch(/[А-Яа-я]/u)
    }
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
    const speeches = tableDiscussion(expanded)
    expect(speeches[1]).toMatchObject({
      speakerId: target.id,
      targetId: speaker.id,
      verb: 'replies to',
    })
    expect(speeches[2]).toMatchObject({
      speakerId: target.id,
      targetId: speaker.id,
      verb: 'questions',
    })
    expect(speeches[2].argument).toContain(speaker.name)
    expect(speeches[3]).toMatchObject({
      speakerId: speaker.id,
      targetId: target.id,
      verb: 'replies to',
    })
    expect(tableDiscussion(expanded)[0]).toEqual(tableDiscussion(run)[0])
    expect(new Set(expanded.tableArguments?.map(({ speakerId }) => speakerId)).size).toBe(5)

    run.social = [{ day: run.day, actorId: ally.id, recipientId: target.id, kind: 'rapport' }]
    const defense = { ...caseAgainst(ally.id, target.id), stance: 'defend' } as const
    expect(tableDialogue(run, [accusation, defense])[1].argument).toContain(target.name)
  })

  it('lets the accuser answer a question about another guest, in either language', () => {
    const run = fixture()
    const [, accuser, suspect, questioner] = run.seats
    const accusation = { ...caseAgainst(accuser.id, suspect.id), basis: 'impression' } as const
    const question = { ...caseAgainst(questioner.id, suspect.id), stance: 'question' } as const
    run.tableArguments = [accusation, question]

    const [opening, reply] = tableDiscussion(run).slice(-2)
    expect(opening).toMatchObject({ speakerId: questioner.id, targetId: accuser.id })
    expect(opening.argument).toContain(accuser.name)
    expect(opening.argument).toContain(suspect.name)
    expect(reply).toMatchObject({
      speakerId: accuser.id,
      targetId: questioner.id,
      verb: 'replies to',
    })
    expect(reply.argument).toContain(suspect.name)
    expect(tableDiscussion(run, bg).at(-1)?.argument).toMatch(/[А-Яа-я]/u)
  })

  it('answers a forceful vote question with the two public names without answering for the player', () => {
    const run = fixture()
    const [, questioner, target, first, second, banished] = run.seats
    run.lastTable = {
      banishedId: banished.id,
      blind: false,
      tally: { [second.id]: 1 },
      tiedByDraw: false,
      campaigns: [caseAgainst(target.id, first.id)],
      revealedBallots: [{ voterId: target.id, targetId: second.id }],
    }
    run.tableArguments = [
      { ...caseAgainst(questioner.id, target.id), tone: 'forceful' },
      { ...caseAgainst(target.id, run.humanId), stance: 'question' },
    ]

    const speeches = tableDiscussion(run)
    expect(speeches).toHaveLength(3)
    expect(speeches[1]).toMatchObject({ speakerId: target.id, verb: 'replies to' })
    expect(speeches[1].argument).toMatch(new RegExp(`${first.name}.*${second.name}`))
    expect(speeches[2]).toMatchObject({ speakerId: target.id, targetId: run.humanId })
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
    const ground = tableDialogue(run, [claim])[0].argument
    expect(ground).toContain(departed.name)
    expect(ground).toContain(target.name)
    expect(ground).toContain('dawn')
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
