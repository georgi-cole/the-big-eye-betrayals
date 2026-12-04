import { act, fireEvent, render, screen } from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TrapAuction from '../../../src/components/TrapAuction/TrapAuction'

const participants = [
  { id: 'human', name: 'You', isHuman: true, precomputedScore: 0, previousPR: null },
  { id: 'aria', name: 'Aria', isHuman: false, precomputedScore: 0, previousPR: null },
  { id: 'kian', name: 'Kian', isHuman: false, precomputedScore: 0, previousPR: null },
  { id: 'nova', name: 'Nova', isHuman: false, precomputedScore: 0, previousPR: null },
]

describe('TrapAuction component', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens the bidding screen on the first commit when autoStart is enabled', () => {
    function HostedAuction() {
      useLayoutEffect(() => {
        expect(screen.queryByText("Let's Auction")).not.toBeInTheDocument()
        expect(screen.getByText('Your Bank')).toBeInTheDocument()
      }, [])
      return <TrapAuction participants={participants} seed={42} autoStart />
    }

    render(<HostedAuction />)
  })

  it('keeps the intro for standalone auctions', () => {
    render(<TrapAuction participants={participants} seed={42} />)

    fireEvent.click(screen.getByRole('button', { name: "Let's Auction" }))
    expect(screen.getByText('Your Bank')).toBeInTheDocument()
  })

  it('never shows Flip Next Card or Reveal All buttons (redundant reveal controls removed)', async () => {
    vi.useFakeTimers()

    render(<TrapAuction participants={participants} seed={42} autoStart />)

    await act(async () => {})

    fireEvent.click(screen.getByRole('button', { name: /lock in/i }))

    // After submitting bid, we are in reveal phase — manual controls must not appear
    expect(screen.queryByRole('button', { name: /flip next card/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /reveal all/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /next round/i })).not.toBeInTheDocument()
  })

  it('uses the compact reveal-only layout when the bids are shown', async () => {
    vi.useFakeTimers()

    render(<TrapAuction participants={participants} seed={42} autoStart />)

    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: /lock in/i }))

    expect(screen.getByText(/the bids are in/i).closest('.ta-main--reveal')).toBeInTheDocument()
  })

  it('keeps Continue outside the standings scroller while the other placements are collapsible', async () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const { container } = render(
      <TrapAuction
        participants={participants}
        seed={42}
        autoStart
        competitionTitle="Immunity"
        onComplete={onComplete}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Toggle fast-forward' }))
    for (let step = 0; step < 40 && !screen.queryByRole('button', { name: 'Continue' }); step++) {
      const skip = screen.queryByRole('button', { name: /skip to results/i })
      if (skip) {
        fireEvent.click(skip)
        continue
      }
      const bid = screen.queryByRole('button', { name: /lock in/i })
      if (bid) {
        const slider = screen.getByRole('slider')
        fireEvent.change(slider, { target: { value: slider.getAttribute('min') } })
        fireEvent.click(bid)
      }
      await act(async () => vi.advanceTimersByTime(1000))
    }

    const details = container.querySelector<HTMLDetailsElement>('.ta-complete-placements__other')
    expect(details).not.toHaveAttribute('open')
    expect(container.querySelector('.ta-complete-placement--winner')).toBeVisible()
    fireEvent.click(screen.getByText('Other standings (3)'))
    expect(details).toHaveAttribute('open')

    const next = screen.getByRole('button', { name: 'Continue' })
    expect(next.closest('.ta-main')).toBeNull()
    fireEvent.click(next)
    expect(onComplete).toHaveBeenCalledOnce()
  })

  it('auto-advances through reveal to elimination without any user interaction', async () => {
    vi.useFakeTimers()

    render(<TrapAuction participants={participants} seed={42} autoStart />)

    await act(async () => {})

    fireEvent.click(screen.getByRole('button', { name: /lock in/i }))

    // Verify we entered the reveal phase
    expect(screen.getByText(/the bids are in/i)).toBeInTheDocument()

    // Each card reveal fires a chained setTimeout. With 4 participants, up to
    // 2 reveal cards are built (highest + lowest). Advance in 1-second steps
    // (> revealStepMs=700) so React processes each state update before the
    // next timer is scheduled. 8 steps covers: 2 card reveals + 900ms
    // auto-advance pause + 1800ms elimination pause — all with headroom.
    for (let i = 0; i < 8; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1000)
      })
    }

    // Should have progressed past the reveal phase (into elimination or bid/complete)
    expect(screen.queryByText(/the bids are in/i)).not.toBeInTheDocument()
  })
})
