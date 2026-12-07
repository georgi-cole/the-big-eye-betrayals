import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { christmasCandleExitMs, useBetrayalsChristmas } from './useBetrayalsChristmas'
import { BetrayalsHome } from './BetrayalsHome'
import type { BetrayalsUtilities } from './betrayalsPreferences'

vi.mock('./BetrayalsUtilities', () => ({
  BetrayalsUtilityChips: () => null,
  BetrayalsUtilityPanel: () => null,
  UtilityIcon: () => null,
}))

vi.mock('../services/presentation/usePresentationReducedMotion', () => ({
  usePresentationReducedMotion: () => false,
}))

function renderHome(seasonState?: 'active', reducedMotion = false) {
  const onPlaySeason = vi.fn()
  const prepareNewSeason = vi.fn(() => onPlaySeason)
  const onReturnToSeason = vi.fn()
  const utilities = { preferences: { reducedMotion } } as BetrayalsUtilities
  const { container } = render(
    <BetrayalsHome
      utilities={utilities}
      name="Georgi"
      onNameChange={vi.fn()}
      onReplayTutorial={vi.fn()}
      seasonState={seasonState}
      prepareNewSeason={prepareNewSeason}
      onReturnToSeason={onReturnToSeason}
    />
  )
  return { container, prepareNewSeason, onPlaySeason, onReturnToSeason }
}

describe('Christmas at the observatory', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 1, 12))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it.each([
    [new Date(2026, 10, 30, 23, 59, 59), false],
    [new Date(2026, 11, 1), true],
    [new Date(2027, 0, 6, 23, 59, 59), true],
    [new Date(2027, 0, 7), false],
  ])('uses the inclusive local dates at %s', (date, active) => {
    vi.setSystemTime(date)
    const { result } = renderHook(useBetrayalsChristmas)
    expect(result.current).toBe(active)
    act(() => vi.advanceTimersByTime(1000))
    expect(result.current).toBe(date.getHours() === 23 ? !active : active)
  })

  it.each([
    ['Start season', undefined, 'onPlaySeason'],
    ['Continue season', 'active', 'onReturnToSeason'],
  ] as const)('plays the candle effect once before %s', (label, state, action) => {
    const home = renderHome(state)
    const button = screen.getByRole('button', { name: label })
    const candle = home.container.querySelector('.betrayals-christmas-candle')
    expect(candle).toBeInTheDocument()
    expect(home.container.querySelector('.betrayals-christmas-hat')).toBeInTheDocument()
    fireEvent.click(button)
    fireEvent.submit(button.closest('form')!)
    expect(home.prepareNewSeason).toHaveBeenCalledTimes(state === undefined ? 1 : 0)
    expect(candle).toHaveAttribute('data-extinguishing')
    expect(button).toBeDisabled()
    act(() => vi.advanceTimersByTime(christmasCandleExitMs - 1))
    expect(home[action]).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(home[action]).toHaveBeenCalledTimes(1)
    expect(candle).toHaveAttribute('data-extinguishing')
    expect(button).toBeEnabled()
  })

  it('starts immediately outside Christmas', () => {
    vi.setSystemTime(new Date(2027, 0, 7))
    const { container, onPlaySeason } = renderHome()
    expect(container.querySelector('.betrayals-christmas-candle')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Start season' }))
    expect(onPlaySeason).toHaveBeenCalledTimes(1)
  })

  it('continues immediately with reduced motion enabled', () => {
    const { container, onReturnToSeason } = renderHome('active', true)
    expect(container.querySelector('.betrayals-christmas-candle')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue season' }))
    expect(onReturnToSeason).toHaveBeenCalledTimes(1)
  })
})
