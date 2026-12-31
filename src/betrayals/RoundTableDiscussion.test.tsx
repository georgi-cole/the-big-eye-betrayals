import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RoundTableDiscussion } from './RoundTableDiscussion'
import { buildBetrayalsLiveTableRoom } from './betrayalsLiveGroup'
import { formatInvestigationMessage } from './investigationRecords'
import { commandToken, startRun, type Run } from './run'
import { restoreRun, saveRun } from './persistence'
import {
  listenToTable,
  moreTableGuests,
  recordTableExchange,
  recordTableSway,
  startTableDiscussionClock,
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

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('uses one public transcript and only requests Live replies after the player types a line', async () => {
    const initial = discussionRun()
    const addressed = initial.seats[3]
    const livePosts = vi.fn<(options: RequestInit) => Response>()
    livePosts.mockImplementation((options) => {
      const { speakers } = JSON.parse(String(options.body)) as { speakers: { id: string }[] }
      return Response.json({
        lines: speakers.map(({ id }, index) => ({ speakerId: id, text: 'Live reply ' + index })),
        tableReaction: { tone: 'supportive', targetId: addressed.id },
      })
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, options?: RequestInit) =>
        options?.method === 'POST' ? livePosts(options) : Response.json({ available: true })
      )
    )
    const onLiveReaction = vi.fn()
    function Room() {
      const [run, setRun] = useState(initial)
      return (
        <RoundTableDiscussion
          run={run}
          open
          art="/table.webp"
          reducedMotion
          liveRoom={buildBetrayalsLiveTableRoom(
            run,
            'en',
            formatInvestigationMessage,
            (_id, name) => name
          )}
          onBack={vi.fn()}
          onListen={() => setRun(listenToTable(run, commandToken(run)))}
          onSway={vi.fn()}
          onLiveReaction={onLiveReaction}
        />
      )
    }
    render(<Room />)
    const transcript = within(screen.getByRole('log', { name: 'Round Table conversation' }))
    const opening = transcript.getAllByRole('article').length
    expect(opening).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Live discussion' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hear the guests' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Listen to more' }))
    expect(transcript.getAllByRole('article').length).toBeGreaterThan(opening)
    expect(livePosts).not.toHaveBeenCalled()

    const textbox = screen.getByRole('textbox', { name: 'Your message' })
    await waitFor(() => expect(textbox).toBeEnabled())
    const message = addressed.name + ', I believe you.'
    fireEvent.change(textbox, { target: { value: message } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(transcript.getByText(message)).toBeVisible()
    expect(
      await transcript.findByRole('status', { name: addressed.name + ' is thinking.' })
    ).toBeVisible()
    const first = await transcript.findByText('Live reply 0')
    expect(first.closest('article')).toHaveTextContent(addressed.name)
    expect(first.closest('article')).toHaveTextContent('Live')
    expect(
      first.closest('article')?.querySelector('img, .round-table-room__initial')
    ).not.toBeNull()
    expect(transcript.queryByText('Live reply 1')).toBeNull()
    await transcript.findByText('Live reply 1', {}, { timeout: 2500 })
    expect(livePosts).toHaveBeenCalledOnce()
    expect(onLiveReaction).toHaveBeenCalledWith(
      expect.objectContaining({ reaction: 'supportive', targetId: addressed.id })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Listen to more' }))
    expect(transcript.getAllByRole('article').at(-1)).not.toHaveTextContent('Live reply 1')
    expect(livePosts).toHaveBeenCalledOnce()
  })

  it('opens the read-only transcript without changing the engine or delaying voting', () => {
    let run: Run = {
      ...discussionRun(),
      witnessLead: undefined,
      investigation: undefined,
      ruleset: 'balanced-v2',
    }
    for (let seed = 1; seed < 100; seed++) {
      run = { ...run, publicSeed: seed }
      if (moreTableGuests(run)) break
    }
    const listen = vi.fn()
    const onSway = vi.fn()
    render(
      <RoundTableDiscussion
        run={run}
        open
        art="/table.webp"
        reducedMotion
        onBack={vi.fn()}
        onListen={listen}
        onSway={onSway}
      />
    )
    const chat = screen.getByRole('log', { name: 'Round Table conversation' })
    const before = within(chat).getAllByRole('article').length
    fireEvent.click(screen.getByRole('button', { name: 'Full transcript' }))
    expect(within(chat).getAllByRole('article').length).toBeGreaterThan(before)
    expect(screen.getByRole('button', { name: 'Main discussion' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Voting' })).toBeEnabled()
    expect(listen).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Main discussion' }))
    expect(within(chat).getAllByRole('article')).toHaveLength(before)
    fireEvent.click(screen.getByRole('button', { name: 'Voting' }))
    expect(onSway).toHaveBeenCalledWith(null)
  })

  it('keeps the five-minute deadline when you step out and opens the ballot without casting a vote', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-07T12:00:00Z'))
    let active = discussionRun()
    const onBallot = vi.fn()
    function Room() {
      const [run, setRun] = useState(active)
      const [present, setPresent] = useState(true)
      return tableDiscussionOpen(run) ? (
        <RoundTableDiscussion
          run={run}
          open={present}
          art="/table.webp"
          reducedMotion
          onStartClock={() => {
            active = startTableDiscussionClock(run, commandToken(run), Date.now())
            setRun(active)
          }}
          onBack={() => setPresent(false)}
          onListen={vi.fn()}
          onSway={(choice) => {
            onBallot(choice)
            active = recordTableSway(run, commandToken(run), choice)
            setRun(active)
          }}
        />
      ) : (
        <p>Select a contestant to banish.</p>
      )
    }
    render(<Room />)
    expect(screen.getByRole('timer')).toHaveTextContent('5:00')
    expect(active.tableDeadline).toBe(Date.now() + 300_000)
    saveRun(localStorage, 'table-clock', active)
    expect(restoreRun(localStorage, 'table-clock')).toMatchObject({
      status: 'ready',
      run: { tableDeadline: active.tableDeadline },
    })
    act(() => vi.advanceTimersByTime(299_000))
    expect(screen.getByRole('timer')).toHaveTextContent('0:01')
    fireEvent.click(screen.getByRole('button', { name: 'Back to castle' }))
    expect(onBallot).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1000))
    expect(onBallot).toHaveBeenCalledExactlyOnceWith(null)
    expect(screen.getByText('Select a contestant to banish.')).toBeVisible()
    expect(active.tableCount).toBeUndefined()
    expect(active.tableDeadline).toBeUndefined()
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

  it('keeps the public discussion and ballot available when the Live composer is offline', async () => {
    const run = discussionRun()
    const onSway = vi.fn()
    const [, first, second] = run.seats
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ available: false }))
    )
    await act(async () => {
      render(
        <RoundTableDiscussion
          run={run}
          open
          art="/table.webp"
          reducedMotion
          liveRoom={{
            seasonId: run.id,
            day: run.day,
            room: 'table',
            scope: 'round-table:1',
            locale: 'en',
            speakers: [first, second].map(({ id, name }) => ({ id, name, context: '' })),
            context: '',
          }}
          onBack={vi.fn()}
          onListen={vi.fn()}
          onSway={onSway}
        />
      )
    })
    expect(screen.getByRole('log', { name: 'Round Table conversation' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Your message' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Ask at the table' }))
    expect(screen.queryByRole('log', { name: 'Round Table conversation' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back to discussion' }))
    expect(screen.getByRole('log', { name: 'Round Table conversation' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Voting' }))
    expect(onSway).toHaveBeenCalledWith(null)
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
