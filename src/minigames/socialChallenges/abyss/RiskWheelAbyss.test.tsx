import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { translateBetrayals } from '../../../betrayals/localization/useBetrayalsLanguage'
import { pickSectorIndex, WHEEL_SECTORS } from '../../../features/riskWheel/riskWheelSlice'
import { SoundManager } from '../../../services/sound/SoundManager'
import { getChallengePlayers, socialPreference } from '../shared'
import { settleHandoffs, spinAbyss, startAbyss } from './abyssRules'
import RiskWheelAbyss from './RiskWheelAbyss'

vi.mock('../../../services/sound/SoundManager', () => ({
  SoundManager: { play: vi.fn() },
}))

const contestants = Array.from({ length: 13 }, (_, index) => ({
  id: `player-${index}`,
  name: `Contestant ${index}`,
  isHuman: index === 0,
  precomputedScore: 0,
  previousPR: null,
}))
const voidSeed = Array.from({ length: 100 }, (_, seed) => seed).find(
  (seed) => WHEEL_SECTORS[pickSectorIndex(seed, 0)].type === 'bankrupt'
)

function spin() {
  fireEvent.click(screen.getByRole('button', { name: 'Spin the wheel' }))
  expect(screen.getByRole('button', { name: 'Spinning…' })).toBeDisabled()
  const playback = vi
    .mocked(SoundManager.play)
    .mock.calls.find(([key]) => key === 'minigame:risk_wheel_spin')?.[1]
  expect(playback?.durationMs).toBeGreaterThan(0)
  expect(playback?.signal?.aborted).toBe(false)
  return playback!
}

describe('Risk Wheel: Abyss spin lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    vi.mocked(SoundManager.play).mockClear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('localizes the in-progress spin label for Betrayals players', () => {
    expect(translateBetrayals('bg', 'Spinning…')).toBe('Колелото се върти…')
  })

  it('loads the Betrayals backdrop without a host presentation override', () => {
    render(<RiskWheelAbyss participants={contestants} seed={voidSeed} />)
    const artworkUrl = new URL(
      `${import.meta.env.BASE_URL}assets/betrayals/challenges/risk-wheel-abyss.webp`,
      document.baseURI
    ).href
    const stage = screen.getByRole('region', { name: 'Risk Wheel: Abyss' })
    expect(stage.getAttribute('style')).toContain(artworkUrl)
    expect(stage).not.toHaveAttribute('data-presentation', 'cinematic')
  })

  it('renders the original rim, pointer, eye control and all wheel sectors in Betrayals', () => {
    const seed = Array.from({ length: 100 }, (_, index) => index).find(
      (candidate) => WHEEL_SECTORS[pickSectorIndex(candidate, 0)].type === 'points'
    )
    const { container } = render(<RiskWheelAbyss participants={contestants} seed={seed} />)
    const rim = container.querySelector('.abyss-wheel-rim')
    expect(rim).toContainElement(screen.getByRole('button', { name: 'Spin the wheel' }))
    expect(rim?.querySelector('.abyss-pointer')).toBeInTheDocument()
    expect(rim?.querySelectorAll('.abyss-wedge')).toHaveLength(WHEEL_SECTORS.length)

    const playback = spin()
    act(() => vi.advanceTimersByTime(playback.durationMs!))
    expect(rim?.querySelector('.abyss-sector-hit')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Spin again' })).toBeEnabled()
  })

  it('shows the last spin before the balance handoff and stops the looping sound', () => {
    expect(voidSeed).toBeDefined()
    render(<RiskWheelAbyss participants={contestants} seed={voidSeed} />)
    const playback = spin()
    expect(screen.queryByRole('heading', { name: 'Pass your balance' })).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(playback.durationMs!))
    expect(playback.signal?.aborted).toBe(true)
    expect(screen.getByRole('heading', { name: 'Pass your balance' })).toBeInTheDocument()
    const roster = screen.getByRole('list', { name: 'Contestants' })
    fireEvent.click(within(roster).getByRole('button', { name: /^Contestant 1\b/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Seal handoff' }))
    expect(screen.queryByRole('heading', { name: 'Pass your balance' })).not.toBeInTheDocument()
    expect(
      vi.mocked(SoundManager.play).mock.calls.filter(([key]) => key === 'minigame:risk_wheel_spin')
    ).toHaveLength(1)
  })

  it('commits the pending spin and silences it immediately when the app is backgrounded', () => {
    render(<RiskWheelAbyss participants={contestants} seed={voidSeed} />)
    const playback = spin()
    fireEvent(document, new Event('pause'))
    expect(playback.signal?.aborted).toBe(true)
    expect(screen.getByRole('heading', { name: 'Pass your balance' })).toBeInTheDocument()
  })

  it('lets a tied human take their own playoff spin without a countdown', () => {
    const human = contestants[0].id
    const target = contestants[1].id
    const props = { participants: contestants }
    const ids = getChallengePlayers(props).map(({ id }) => id)
    const seed = Array.from({ length: 1_000 }, (_, candidate) => candidate).find((candidate) => {
      const state = spinAbyss(startAbyss(ids, candidate, human))
      return settleHandoffs(
        state,
        (from, to) => socialPreference(props, from, to),
        target
      ).playoff.includes(human)
    })
    expect(seed).toBeDefined()

    render(<RiskWheelAbyss {...props} seed={seed} />)
    const playback = spin()
    act(() => vi.advanceTimersByTime(playback.durationMs!))
    const roster = screen.getByRole('list', { name: 'Contestants' })
    fireEvent.click(within(roster).getByRole('button', { name: /^Contestant 1\b/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Seal handoff' }))
    expect(screen.getByRole('list', { name: 'Balance handoffs' })).toHaveAttribute('tabindex', '0')
    fireEvent.click(screen.getByRole('button', { name: 'Start playoff' }))

    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(25_000))
    const manualSpin = screen.getByRole('button', { name: 'Spin playoff' })
    expect(manualSpin).toBeEnabled()
    fireEvent.click(manualSpin)
    expect(screen.queryByRole('list', { name: 'Playoff scores' })).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(playback.durationMs!))
    expect(screen.getByRole('list', { name: 'Playoff scores' })).toHaveTextContent('Contestant 0')
  })

  it('stops spin playback when leaving the competition', () => {
    const { unmount } = render(<RiskWheelAbyss participants={contestants} seed={voidSeed} />)
    const playback = spin()
    unmount()
    expect(playback.signal?.aborted).toBe(true)
  })

  it('does not start an automatic spin sound when the choice expires in the background', () => {
    render(<RiskWheelAbyss participants={contestants} seed={voidSeed} />)
    fireEvent(document, new Event('pause'))
    act(() => vi.advanceTimersByTime(20_000))
    expect(SoundManager.play).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Pass your balance' })).toBeInTheDocument()
  })
})
