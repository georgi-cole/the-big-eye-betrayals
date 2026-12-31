import { describe, expect, it } from 'vitest'
import { commandToken, startRun, type Ballot, type Run } from './run'
import {
  advanceTableRound,
  buildTableBallots,
  listenToTable,
  recordTableExchange,
  recordTableSway,
  resolveTable,
  revealTable,
  startTableDiscussionClock,
  tableDiscussion,
  tableDiscussionTargets,
  tableMainTopics,
  tableTargets,
} from './table'
import { tableObservation } from './tableObservations'
import { formatInvestigationMessage, investigationFor } from './investigationRecords'
import { publicCaseMemory } from './publicCaseMemory'

const guests = Array.from({ length: 24 }, (_, i) => ({ id: 'guest-' + i, name: 'Guest ' + i }))

function fixture(seed = 42): Run {
  return {
    ...startRun(
      { id: 'human', name: 'Georgi' },
      guests,
      { realityMode: 'tv', castleRoles: false },
      {
        id: 'balanced-table-' + seed,
        roleSeed: seed * 13,
        publicSeed: seed,
        ruleset: 'balanced-v2',
      }
    ),
    phase: 'round-table',
  }
}

describe('balanced Round Table', () => {
  it('uses the same cases and ballots whether the player reads the core or the entire transcript', () => {
    let extraCount = 0
    for (let seed = 1; seed <= 30; seed++) {
      const initial = fixture(seed)
      const vote = tableTargets(initial, initial.humanId)[0]
      const main = tableDiscussion(initial)
      const full = tableDiscussion(initial, formatInvestigationMessage, 'all')
      const other = tableDiscussion(initial, formatInvestigationMessage, 'other')
      expect(tableMainTopics(initial)).toHaveLength(2)
      expect(main.length).toBeLessThanOrEqual(10)
      expect(main.length).toBeGreaterThan(2)
      expect(full.length).toBe(main.length + other.length)
      if (other.length) extraCount++
      expect(listenToTable(initial, commandToken(initial))).toBe(initial)
      const clocked = startTableDiscussionClock(initial, commandToken(initial), Date.now())
      expect(clocked.tableArguments).toBeDefined()
      expect(tableDiscussion(clocked)).toEqual(main)
      expect(buildTableBallots(clocked, vote)).toEqual(buildTableBallots(initial, vote))
      const readFull = listenToTable(clocked, commandToken(clocked))
      expect(readFull).toBe(clocked)
      expect(buildTableBallots(readFull, vote)).toEqual(buildTableBallots(clocked, vote))
      const ready = recordTableSway(readFull, commandToken(readFull), null)
      expect(ready.tableArguments).toEqual(clocked.tableArguments)
    }
    expect(extraCount).toBeGreaterThan(0)
  })

  it('lets a deliberate accusation introduce a suspect outside the two main cases', () => {
    let changed = 0
    for (let seed = 1; seed <= 24; seed++) {
      const initial = fixture(seed)
      const outside = tableTargets(initial, initial.humanId).find(
        (id) => !tableMainTopics(initial).includes(id)
      )!
      const prior = buildTableBallots(initial, outside)
      const next = recordTableExchange(initial, commandToken(initial), {
        targetId: outside,
        tone: 'forceful',
      })
      expect(next).not.toBe(initial)
      expect(next.tableArguments?.at(-1)).toMatchObject({
        speakerId: initial.humanId,
        targetId: outside,
        exchange: true,
      })
      expect(
        tableDiscussion(next).some(
          ({ speakerId, targetId }) => speakerId === initial.humanId && targetId === outside
        )
      ).toBe(true)
      if (JSON.stringify(buildTableBallots(next, outside)) !== JSON.stringify(prior)) changed++
    }
    expect(changed).toBeGreaterThan(0)
  })

  it('keeps discussion free when the Politician directs the first ballot', () => {
    const initial = fixture()
    const [, ordered, politician, different] = initial.seats
    const run: Run = {
      ...initial,
      private: {
        ...initial.private,
        castleRoles: [
          {
            guestId: politician.id,
            roleId: 'politician',
            status: 'used',
            used: {
              roleId: 'politician',
              day: initial.day,
              voterId: initial.humanId,
              targetId: ordered.id,
            },
            influenceUses: 1,
          },
        ],
      },
    }
    expect(tableTargets(run, run.humanId)).toEqual([ordered.id])
    expect(tableDiscussionTargets(run, run.humanId)).toContain(different.id)
    expect(
      recordTableExchange(run, commandToken(run), { targetId: different.id, tone: 'careful' })
    ).not.toBe(run)
  })

  it('does not turn a changed runoff vote into evidence of dishonesty', () => {
    const initial = fixture()
    const [human, a, b, c, nico, e, f] = initial.seats
    const run: Run = {
      ...initial,
      day: 3,
      seats: initial.seats.map((seat, index) =>
        index < 7 ? seat : { ...seat, exit: { cause: 'night', day: 2 } }
      ),
      tableSway: null,
      tableArguments: [{ speakerId: nico.id, targetId: c.id, tone: 'careful', basis: 'record' }],
    }
    const ballot = (voter: typeof a, target: typeof a): Ballot => ({
      voterId: voter.id,
      targetId: target.id,
    })
    const free = [
      ballot(human, a),
      ballot(a, b),
      ballot(b, a),
      ballot(c, b),
      ballot(nico, c),
      ballot(e, a),
      ballot(f, b),
    ]
    const first = resolveTable(run, commandToken(run), free)
    expect(first.runoffIds).toHaveLength(2)
    expect(first.runoffIds).not.toContain(c.id)
    const runoff = advanceTableRound(first, commandToken(first))
    const last = [
      ballot(human, a),
      ballot(a, b),
      ballot(b, a),
      ballot(c, a),
      ballot(nico, b),
      ballot(e, a),
      ballot(f, a),
    ]
    const counted = resolveTable(runoff, commandToken(runoff), last)
    expect(counted.phase).toBe('table-reveal')
    const result = revealTable(counted, commandToken(counted))
    expect(result.lastTable?.firstBallots).toEqual(expect.arrayContaining(free))
    expect(result.lastTable?.revealedBallots).toEqual(expect.arrayContaining(last))
    expect(tableObservation(result, e.id, nico.id)?.kind).not.toBe('changed-case')
    expect(result.investigation?.votes.at(-1)?.firstBallots).toEqual(expect.arrayContaining(free))
  })
  it('uses only public first-ballot history and personally accessible observations for retrospective cases', () => {
    const initial = fixture()
    const [human, traitor, departed, accuser, defender, hiddenDefender, stranger] = initial.seats
    const run: Run = {
      ...initial,
      day: 4,
      seats: initial.seats.map((seat) =>
        seat.id === traitor.id
          ? { ...seat, exit: { cause: 'banished', day: 2, revealedRole: 'betrayer' } }
          : seat.id === departed.id
            ? { ...seat, exit: { cause: 'night', day: 3 } }
            : seat
      ),
      investigation: {
        ...investigationFor(initial),
        votes: [
          {
            day: 2,
            firstBallots: [{ voterId: accuser.id, targetId: traitor.id }],
            ballots: [{ voterId: accuser.id, targetId: stranger.id }],
          },
          {
            day: 3,
            firstBallots: [{ voterId: departed.id, targetId: stranger.id }],
            ballots: [{ voterId: departed.id, targetId: stranger.id }],
          },
        ],
        incidents: [
          {
            id: 'public-knowledge:known',
            guestId: defender.id,
            witnessId: human.id,
            relayIds: [],
            fact: {
              day: 2,
              behavior: 'defended',
              room: 'Gallery',
              mood: 'guarded',
              topicId: traitor.id,
            },
          },
          {
            id: 'public-knowledge:private',
            guestId: hiddenDefender.id,
            witnessId: stranger.id,
            relayIds: [],
            fact: {
              day: 2,
              behavior: 'defended',
              room: 'Gallery',
              mood: 'guarded',
              topicId: traitor.id,
            },
          },
        ],
      },
    }
    const memory = publicCaseMemory(run, human.id)
    expect(memory.get(accuser.id)).toBeLessThan(0)
    expect(memory.get(defender.id)).toBeGreaterThan(0)
    expect(memory.get(stranger.id)).toBeGreaterThan(0)
    expect(memory.has(hiddenDefender.id)).toBe(false)
    expect(
      publicCaseMemory(
        { ...run, private: { ...run.private, betrayers: [hiddenDefender.id, defender.id] } },
        human.id
      )
    ).toEqual(memory)
  })
})
