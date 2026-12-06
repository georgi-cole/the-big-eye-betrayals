import { useState } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RoundTableDiscussion } from './RoundTableDiscussion'
import { commandToken, startRun, type Run } from './run'
import { restoreRun, saveRun } from './persistence'
import {
  listenToTable,
  moreTableGuests,
  recordTableExchange,
  recordTableSway,
  tableDiscussion,
  tableDiscussionOpen,
  tableInteractions,
} from './table'

function discussionRun(): Run {
  const run = startRun(
    { id: 'human', name: 'Georgi' },
    Array.from({ length: 24 }, (_, index) => ({ id: `guest-${index}`, name: `Guest ${index}` })),
    { realityMode: 'off' },
    { id: 'table-access', roleSeed: 42, publicSeed: 28 }
  )
  const [, suspect, pitch, source, witness, relay] = run.seats
  return {
    ...run,
    phase: 'round-table',
    witnessLead: {
      day: 1,
      suspectId: suspect.id,
      pitchId: pitch.id,
      sourceId: source.id,
      witnessId: witness.id,
      relayId: relay.id,
      promised: true,
    },
    investigation: {
      incidents: [],
      notes: {},
      reports: [
        {
          id: 'intel:1',
          day: 1,
          guestId: suspect.id,
          method: 'ask',
          access: 'firsthand',
          speakerId: source.id,
          claim: { day: 1, behavior: 'lobbied', topicId: pitch.id },
        },
      ],
      watches: [],
      witnesses: [{ day: 1, reportId: 'intel:1', accepted: true }],
      shares: [],
      saved: [],
      votes: [],
    },
  }
}

describe('Round Table premium interactions', () => {
  beforeEach(() => {
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.setAttribute('open', '')
    })
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.removeAttribute('open')
    })
  })

  it('lets regular players hear successive groups and exchange three replies before voting', () => {
    const initial = discussionRun()
    const { seats } = initial
    const suspect = seats[1]
    const accuser = seats[2]
    const run: Run = {
      ...initial,
      witnessLead: undefined,
      investigation: undefined,
      lastTable: {
        banishedId: seats[6].id,
        blind: false,
        tally: { [suspect.id]: 3 },
        tiedByDraw: false,
      },
      tableArguments: seats.slice(2, 6).map(({ id }) => ({
        speakerId: id,
        targetId: suspect.id,
        tone: 'careful',
        basis: 'record',
      })),
    }
    const onVote = vi.fn()

    function Room() {
      const [current, setCurrent] = useState(run)
      return (
        <RoundTableDiscussion
          run={current}
          open={tableDiscussionOpen(current)}
          art="/table.webp"
          reducedMotion
          onBack={vi.fn()}
          onListen={() => setCurrent(listenToTable(current, commandToken(current)))}
          onSway={(choice) => {
            const token = commandToken(current)
            if (choice) setCurrent(recordTableExchange(current, token, choice))
            else {
              onVote()
              setCurrent(recordTableSway(current, token, null))
            }
          }}
        />
      )
    }

    render(<Room />)
    const chat = () => within(screen.getByRole('log', { name: 'Round Table conversation' }))
    const ask = () => fireEvent.click(screen.getByRole('button', { name: 'Ask at the table' }))

    const opening = chat().getAllByRole('article')
    expect(opening).toHaveLength(8)
    expect(opening[1]).toHaveTextContent(suspect.name + ' replies to ' + accuser.name)
    expect(screen.getByText('Public discussion')).toBeVisible()
    ask()
    expect(screen.getByRole('button', { name: /Reality Mode/ })).toBeVisible()
    expect(screen.queryByRole('region', { name: 'Voting intel' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Present an account/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: suspect.name }))
    fireEvent.click(screen.getByRole('button', { name: 'Ask for a reason' }))
    const question = chat().getAllByRole('article').at(-2)
    expect(question).toHaveTextContent(suspect.name)
    const reply = chat().getAllByRole('article').at(-1)
    expect(reply).toHaveTextContent(seats[5].name + ' replies to Georgi')
    expect(reply).toHaveTextContent(/ballot|count|vote/u)
    expect(reply).not.toHaveTextContent(accuser.name + ' replies')
    expect(onVote).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Listen to more' }))
    expect(
      chat()
        .getAllByRole('article')
        .filter((article) => !article.textContent?.includes('replies to'))
    ).toHaveLength(9)

    ask()
    expect(screen.getByRole('button', { name: 'Ask for a reason' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Next action' }))
    fireEvent.click(screen.getByRole('button', { name: 'Defend' }))
    expect(chat().getAllByRole('article').at(-1)).toHaveTextContent(
      suspect.name + ' replies to Georgi'
    )

    ask()
    fireEvent.click(screen.getByRole('button', { name: 'Next action' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next action' }))
    fireEvent.click(screen.getByRole('button', { name: 'Press hard' }))
    expect(chat().getAllByRole('article').at(-1)).toHaveTextContent(/argument|tally|ballot/u)
    expect(screen.queryByRole('button', { name: 'Ask at the table' })).not.toBeInTheDocument()
    expect(onVote).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Voting' }))
    expect(onVote).toHaveBeenCalledOnce()
  })

  it('shows typing dots and leaves time to read before the next speaker', () => {
    vi.useFakeTimers()
    try {
      const run = { ...discussionRun(), witnessLead: undefined, investigation: undefined }
      render(
        <RoundTableDiscussion
          run={run}
          open
          art="/table.webp"
          onBack={vi.fn()}
          onListen={vi.fn()}
          onSway={vi.fn()}
        />
      )
      const chat = within(screen.getByRole('log', { name: 'Round Table conversation' }))
      expect(chat.getByRole('status', { name: 'A guest takes the floor…' })).toBeVisible()
      expect(chat.queryAllByRole('article')).toHaveLength(0)
      act(() => vi.advanceTimersByTime(550))
      expect(chat.getAllByRole('article')).toHaveLength(1)
      act(() => vi.advanceTimersByTime(2000))
      expect(chat.getAllByRole('article')).toHaveLength(1)
      expect(chat.getByRole('status', { name: 'A guest takes the floor…' })).toBeVisible()
      act(() => vi.advanceTimersByTime(6000))
      expect(chat.getAllByRole('article')).toHaveLength(2)
      fireEvent.click(screen.getByRole('button', { name: 'Read all' }))
      expect(chat.getAllByRole('article')).toHaveLength(tableDiscussion(run).length)
      expect(chat.queryByRole('status')).toBeNull()
      expect(screen.getByRole('button', { name: 'Voting' })).toBeEnabled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('offers evidence to Reality owners and removes it if access changes', () => {
    const run = discussionRun()
    const props = {
      run,
      open: true,
      art: '/table.webp',
      reducedMotion: true,
      onBack: vi.fn(),
      onListen: vi.fn(),
      onSway: vi.fn(),
      onUpgrade: vi.fn(),
    }
    const view = render(<RoundTableDiscussion {...props} hasRealityMode />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask at the table' }))
    expect(screen.getByRole('region', { name: 'Voting intel' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('Present an account (1)'))
    fireEvent.click(screen.getByRole('button', { name: 'Cite account' }))
    const choice = {
      targetId: run.seats[1].id,
      tone: 'careful',
      investigation: { reportId: 'intel:1' },
    } as const
    expect(props.onSway).toHaveBeenLastCalledWith(choice)
    expect(props.onUpgrade).not.toHaveBeenCalled()
    const afterCitation = recordTableExchange(run, commandToken(run), choice)
    expect(tableInteractions(afterCitation)).toBe(1)

    view.rerender(<RoundTableDiscussion {...props} run={afterCitation} hasRealityMode />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask at the table' }))
    fireEvent.click(screen.getByText('Present an account (1)'))
    expect(screen.getByRole('button', { name: 'Cite account' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Call ' + run.seats[3].name })).toBeDisabled()

    view.rerender(<RoundTableDiscussion {...props} run={afterCitation} hasRealityMode={false} />)
    expect(screen.queryByRole('region', { name: 'Voting intel' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cite account' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reality Mode/ })).toBeInTheDocument()
  })

  it('persists partial batches and stops after every active NPC has spoken once', () => {
    const initial = discussionRun()
    let run: Run = {
      ...initial,
      investigation: undefined,
      witnessLead: undefined,
      seats: initial.seats.map((seat, index) =>
        index >= 11 ? { ...seat, exit: { cause: 'night', day: 1 } } : seat
      ),
    }
    const initialSpeeches = tableDiscussion(run)
    expect(initialSpeeches.filter(({ verb }) => verb !== 'replies to')).toHaveLength(4)
    const choice = { targetId: run.seats[1].id, tone: 'forceful' as const }
    run = recordTableExchange(run, commandToken(run), choice)
    expect(tableInteractions(run)).toBe(1)
    expect(recordTableExchange(run, commandToken(run), choice)).toBe(run)
    run = listenToTable(run, commandToken(run))
    expect(run.tableArguments).toHaveLength(9)
    saveRun(localStorage, 'round-table-batches', run)
    const restored = restoreRun(localStorage, 'round-table-batches')
    if (restored.status !== 'ready') throw new Error('Expected to restore the Round Table')
    expect(restored.run.tableArguments).toEqual(run.tableArguments)
    run = listenToTable(restored.run, commandToken(restored.run))
    const guests = run.tableArguments!.filter(({ speakerId }) => speakerId !== run.humanId)
    expect(guests).toHaveLength(10)
    expect(new Set(guests.map(({ speakerId }) => speakerId)).size).toBe(10)
    expect(moreTableGuests(run)).toBe(false)
    expect(listenToTable(run, commandToken(run))).toBe(run)
  })
})
