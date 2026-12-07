import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ForestVictory } from './FinaleFilmOverlays'
import type { ForestOutcome } from './finaleFilmMedia'

vi.mock('./DarkForestFilm', () => ({ DarkForestFilm: () => null }))

const echo = { id: 'echo', name: 'Echo' }
const rook = {
  id: 'rook',
  name: 'Rook',
  exit: { cause: 'banished' as const, day: 3 },
}
const vera = { id: 'vera', name: 'Vera' }
const loyalResult: ForestOutcome = {
  betrayer: false,
  payouts: { echo: 80_005 },
  winners: [echo],
  traitors: [rook, vera],
}

function advanceBeat() {
  act(() => vi.advanceTimersToNextTimer())
}

describe('the Dark Forest verdict', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('reveals the outcome, names every Betrayer in order and leaves the end action to the player', () => {
    vi.useFakeTimers()
    const onReveal = vi.fn()
    const onEnd = vi.fn()
    render(
      <ForestVictory outcome={loyalResult} images={new Map()} onReveal={onReveal} onEnd={onEnd} />
    )

    expect(screen.getByRole('dialog', { name: 'The final verdict' })).toBeInTheDocument()
    expect(screen.queryByText('Rook')).not.toBeInTheDocument()
    expect(screen.queryByText('The Loyals win')).not.toBeInTheDocument()
    expect(onReveal).not.toHaveBeenCalled()

    advanceBeat()
    expect(screen.getByRole('heading', { name: 'The Loyals win' })).toBeInTheDocument()
    expect(screen.queryByText('Rook')).not.toBeInTheDocument()
    expect(onReveal).toHaveBeenCalledTimes(1)

    advanceBeat()
    expect(screen.queryByRole('heading', { name: 'Rook' })).not.toBeInTheDocument()
    advanceBeat()
    expect(screen.getByRole('heading', { name: 'Rook' })).toBeInTheDocument()
    expect(screen.getByText('Banished · Day 3')).toBeInTheDocument()
    expect(screen.queryByText('Vera')).not.toBeInTheDocument()

    advanceBeat()
    expect(screen.queryByRole('heading', { name: 'Vera' })).not.toBeInTheDocument()
    advanceBeat()
    expect(screen.getByRole('heading', { name: 'Vera' })).toBeInTheDocument()
    expect(screen.queryByText('Rook')).not.toBeInTheDocument()

    advanceBeat()
    const traitors = screen.getByRole('list', { name: 'Betrayers revealed' })
    expect(
      within(traitors)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['Rook', 'Vera'])
    expect(
      within(screen.getByRole('list', { name: 'Winners' })).getByText('Echo')
    ).toBeInTheDocument()
    expect(onEnd).not.toHaveBeenCalled()
    expect(onReveal).toHaveBeenCalledTimes(1)

    const end = screen.getByRole('button', { name: 'The End' })
    expect(end).toHaveClass('betrayals-ceremony-action--primary')
    fireEvent.click(end)
    expect(onEnd).toHaveBeenCalledTimes(1)
  })

  it('skips the Betrayer ending to a complete accessible summary without opening credits', () => {
    vi.useFakeTimers()
    const onReveal = vi.fn()
    const onEnd = vi.fn()
    const outcome: ForestOutcome = {
      betrayer: true,
      reason: 'final-two',
      payouts: { vera: 80_005 },
      winners: [vera],
      traitors: [rook, vera],
    }
    render(<ForestVictory outcome={outcome} images={new Map()} onReveal={onReveal} onEnd={onEnd} />)

    expect(screen.getByRole('dialog', { name: 'The Betrayers win' })).toBeInTheDocument()
    expect(screen.queryByText('Vera')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'The Betrayers win' })).not.toBeInTheDocument()
    const skip = screen.getByRole('button', { name: 'Skip to results' })
    expect(skip).toHaveClass('cinematic-skip-button')
    fireEvent.click(skip)

    expect(screen.getByRole('heading', { name: 'The Betrayers win' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Betrayers revealed' })).toHaveTextContent('Rook')
    expect(screen.getByRole('list', { name: 'Winners' })).toHaveTextContent('Vera')
    expect(screen.getByRole('button', { name: 'The End' })).toHaveFocus()
    expect(onReveal).toHaveBeenCalledTimes(1)
    expect(onEnd).not.toHaveBeenCalled()
  })

  it('reveals each winning Betrayer before showing the complete result after unanimous water', () => {
    vi.useFakeTimers()
    const onReveal = vi.fn()
    const onEnd = vi.fn()
    const outcome: ForestOutcome = {
      betrayer: true,
      reason: 'unanimous',
      payouts: { vera: 40_003, echo: 40_002 },
      winners: [vera, echo],
      traitors: [rook, vera, echo],
    }

    render(<ForestVictory outcome={outcome} images={new Map()} onReveal={onReveal} onEnd={onEnd} />)

    const verdict = screen.getByRole('dialog', { name: 'The Betrayers win' })
    expect(verdict).toHaveAttribute('data-finale-stage', 'betrayer-winner')
    expect(verdict.querySelector('.finale-window__unmask-art')).toHaveAttribute(
      'data-winner',
      'true'
    )
    expect(screen.queryByRole('list', { name: 'Winners' })).not.toBeInTheDocument()
    advanceBeat()
    expect(screen.getByRole('heading', { name: 'Vera' })).toBeVisible()
    advanceBeat()
    expect(screen.queryByRole('heading', { name: 'Vera' })).not.toBeInTheDocument()
    advanceBeat()
    expect(screen.getByRole('heading', { name: 'Echo' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Rook' })).not.toBeInTheDocument()
    advanceBeat()
    expect(screen.getByRole('heading', { name: 'The Betrayers win' })).toBeVisible()
    const [veraResult, echoResult] = within(
      screen.getByRole('list', { name: 'Winners' })
    ).getAllByRole('listitem')
    expect(veraResult).toHaveTextContent('Vera+40,003 Eyeros')
    expect(echoResult).toHaveTextContent('Echo+40,002 Eyeros')
    expect(screen.getByRole('list', { name: 'Betrayers revealed' })).toHaveTextContent('Rook')
    expect(screen.queryByRole('button', { name: 'Skip to results' })).not.toBeInTheDocument()
    expect(onReveal).toHaveBeenCalledOnce()
    expect(onEnd).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'The End' }))
    expect(onEnd).toHaveBeenCalledOnce()
  })

  it('uses the cast portrait for a banished Betrayer even when forest footage is cached', () => {
    vi.useFakeTimers()
    const atlas = new Image()
    atlas.src = '/shots/aria.jpg'
    const outcome: ForestOutcome = {
      ...loyalResult,
      traitors: [{ ...rook, id: 'aria', name: 'Aria', portrait: '/aria.webp' }],
    }
    render(
      <ForestVictory
        outcome={outcome}
        images={new Map([['shots/aria.jpg', atlas]])}
        onReveal={() => {}}
        onEnd={() => {}}
      />
    )
    advanceBeat()
    advanceBeat()
    advanceBeat()

    expect(screen.getByRole('heading', { name: 'Aria' })).toBeInTheDocument()
    const portrait = document.querySelector(
      '.finale-window__unmask-art[data-archive] .finale-window__portrait'
    )
    const avatar = portrait?.querySelector('img')
    expect(avatar).toHaveAttribute('src', '/aria.webp')
    if (avatar) fireEvent.error(avatar)
    expect(portrait?.querySelector('img')).toBeNull()
    expect(portrait).toHaveTextContent('A')
  })
})
