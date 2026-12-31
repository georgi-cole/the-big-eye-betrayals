import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RoundTableDiscussion } from './RoundTableDiscussion'
import { RoundTableFeed } from './RoundTableFeed'
import { startRun } from './run'
import type { Run } from './run'

function createRound(): Run {
  return {
    ...startRun(
      { id: 'human', name: 'Georgi' },
      Array.from({ length: 24 }, (_, i) => ({ id: 'guest-' + i, name: 'Guest ' + i })),
      { realityMode: 'off' },
      { id: 'test-table', roleSeed: 71, publicSeed: 1142 }
    ),
    phase: 'round-table',
  }
}

describe('Round Table broadcast', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('offers asking and voting after the first group has spoken', () => {
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.open = true
    })
    const run = createRound()
    const onSway = vi.fn()
    render(
      <RoundTableDiscussion
        run={run}
        hasRealityMode
        open
        art="/council.jpg"
        onBack={vi.fn()}
        onListen={vi.fn()}
        onSway={onSway}
      />
    )
    expect(screen.queryByRole('button', { name: 'Ask at the table' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Voting' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Read all' }))
    expect(screen.getByRole('button', { name: 'Voting' })).toBeEnabled()

    const chat = screen.getByRole('log', { name: 'Round Table conversation' })
    expect(
      within(chat)
        .getAllByRole('article')
        .filter((article) => !article.textContent?.includes('replies to'))
    ).toHaveLength(4)
    const candidate = run.seats[1]
    fireEvent.click(screen.getByRole('button', { name: 'Ask at the table' }))
    expect(screen.queryByRole('button', { name: 'Ask for a reason' })).not.toBeInTheDocument()
    const painting = screen.getByRole('button', { name: candidate.name })
    expect(painting.querySelector('.betrayals-painting__frame')).toHaveAttribute(
      'src',
      expect.stringContaining('dressing-room/antique-gold-frame.webp')
    )
    fireEvent.click(painting)
    expect(
      document.querySelector('.betrayals-gallery__subject .betrayals-painting__frame')
    ).toHaveAttribute('src', expect.stringContaining('dressing-room/antique-gold-frame.webp'))
    const focusedPainting = screen.getByRole('button', { name: candidate.name, pressed: true })
    expect(focusedPainting).toHaveFocus()
    fireEvent.click(focusedPainting)
    expect(screen.queryByRole('button', { name: 'Clear portrait selection' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: candidate.name }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear portrait selection' }))
    expect(screen.queryByRole('button', { name: 'Ask for a reason' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: candidate.name }))
    expect(screen.queryByRole('button', { name: 'Defend' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ask for a reason' }))
    expect(onSway).toHaveBeenLastCalledWith({
      targetId: candidate.id,
      tone: 'careful',
      stance: 'question',
    })
    expect(screen.getByRole('log', { name: 'Round Table conversation' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Voting' }))
    expect(onSway).toHaveBeenLastCalledWith(null)
  })

  it('counts the Mayor extra vote anonymously in the balanced ruleset', () => {
    const run = { ...createRound(), ruleset: 'balanced-v2' as const }
    const [, a, b, c] = run.seats
    run.tableCount = {
      round: 1,
      ballots: [
        { voterId: b.id, targetId: a.id, weight: 2 },
        { voterId: c.id, targetId: a.id },
      ],
      tiedIds: [],
    }
    render(<RoundTableFeed run={run} reducedMotion />)
    expect(screen.getByText('An additional vote was counted.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'All Votes' }))
    const review = within(screen.getByRole('dialog', { name: 'All Round Table votes' }))
    expect(review.getByText('3 votes cast')).toBeVisible()
    expect(review.queryByLabelText('double vote')).toBeNull()
    expect(review.getByLabelText('3 votes')).toBeVisible()
  })

  it('holds the revote until the count is shown and summarizes a large tie', () => {
    vi.useFakeTimers()
    const run = createRound()
    const nominees = run.seats.slice(1, 11)
    const ballots = nominees.map(({ id }, index) => ({
      voterId: run.seats[index + 11].id,
      targetId: id,
    }))
    run.tableCount = { round: 1, ballots, tiedIds: nominees.map(({ id }) => id) }
    const onCountComplete = vi.fn()
    const view = render(<RoundTableFeed run={run} onCountComplete={onCountComplete} />)
    expect(screen.queryByText('10-way tie for the lead')).not.toBeInTheDocument()
    expect(onCountComplete).not.toHaveBeenCalled()
    const reveal = within(screen.getByRole('dialog', { name: 'Round Table ballot reveal' }))
    fireEvent.click(reveal.getByRole('button', { name: 'Reveal first votes' }))
    act(() => vi.advanceTimersByTime(12_000))
    expect(reveal.getByText('3 / 10')).toBeVisible()
    expect(onCountComplete).not.toHaveBeenCalled()
    fireEvent.click(reveal.getByRole('button', { name: 'Next votes' }))
    expect(reveal.getByText('6 / 10')).toBeVisible()
    fireEvent.click(reveal.getByRole('button', { name: 'All Votes' }))
    const review = within(screen.getByRole('dialog', { name: 'All Round Table votes' }))
    expect(review.getByText('10 votes cast')).toBeVisible()
    expect(
      review.getByRole('button', { name: 'Return to vote totals' }).closest('header')
    ).not.toBeNull()
    expect(
      within(review.getByRole('list', { name: 'All ballots' })).getAllByRole('listitem')
    ).toHaveLength(10)
    fireEvent.click(review.getByRole('button', { name: 'Return to vote totals' }))

    expect(screen.getByText('10-way tie for the lead')).toBeVisible()
    expect(screen.queryByRole('list', { name: 'Current vote leaders' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Runoff among 10 tied guests')
    expect(screen.getByRole('status')).toHaveClass('round-table-feed__sr-only')
    expect(onCountComplete).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'All Votes' }))
    const allVotes = within(screen.getByRole('dialog', { name: 'All Round Table votes' }))
    const ranking = within(allVotes.getByRole('list', { name: 'All vote totals' }))
    expect(ranking.getAllByLabelText('1 vote')).toHaveLength(10)
    fireEvent.click(screen.getByRole('button', { name: 'Return to vote totals' }))
    view.rerender(<RoundTableFeed run={run} onCountComplete={onCountComplete} />)
    expect(onCountComplete).toHaveBeenCalledTimes(1)
  })
})
