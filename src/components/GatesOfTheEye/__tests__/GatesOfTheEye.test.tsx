import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GenericMinigameProps } from '../../../minigames/reactComponents'
import { SoundManager } from '../../../services/sound/SoundManager'
import { mulberry32 } from '../../../store/rng'
import GatesOfTheEye from '../GatesOfTheEye'
import {
  chooseRoundSeed,
  drawCollapsingDoor,
  getProfileForRound,
  getShuffledProfiles,
} from '../gatesOfTheEyeLogic'

beforeEach(() => {
  vi.spyOn(SoundManager, 'play').mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

type OnFinish = NonNullable<GenericMinigameProps['onFinish']>

describe('Gates of the Eye', () => {
  it.each([
    [false, 'tv:ceremony_impact'],
    [true, 'minigame:gb_death'],
  ])('plays the opening and collapse cues (human loses a life: %s)', async (losesLife, impact) => {
    vi.useFakeTimers()
    const seed = 0
    const profile = getProfileForRound(getShuffledProfiles(seed), 1)
    const collapsedDoor = drawCollapsingDoor(
      profile,
      mulberry32(chooseRoundSeed(seed, 1, 'shared-collapse'))
    )
    const doorIndex = profile.doors.findIndex(({ id }) => (id === collapsedDoor) === losesLife)
    render(<GatesOfTheEye seed={seed} />)
    const sounds = vi.mocked(SoundManager.play)

    fireEvent.click(screen.getAllByRole('radio')[doorIndex]!)
    fireEvent.click(screen.getByRole('button', { name: /^Seal Door/ }))
    expect(sounds.mock.calls.map(([key]) => key)).toEqual(['ui:navigate', 'tv:ceremony_door'])

    await act(() => vi.advanceTimersByTimeAsync(1150))
    expect(sounds).toHaveBeenLastCalledWith(impact)
    await act(() => vi.advanceTimersByTimeAsync(1500))
    expect(sounds.mock.calls.map(([key]) => key)).toEqual([
      'ui:navigate',
      'tv:ceremony_door',
      impact,
      ...(!losesLife ? ['minigame:gb_safe_step'] : []),
    ])
  })

  it('lets eliminated players skip to the same results they would see by watching', async () => {
    vi.useFakeTimers()
    const seed = 0
    const profiles = getShuffledProfiles(seed)

    async function playUntilEliminated(onFinish: OnFinish) {
      const game = render(<GatesOfTheEye seed={seed} onFinish={onFinish} />)
      const root = game.container.querySelector<HTMLElement>('.gate-game')!
      root.scrollTo = vi.fn()
      expect(screen.queryByRole('button', { name: 'Skip to results' })).toBeNull()

      for (let round = 1; round <= 3; round += 1) {
        const profile = getProfileForRound(profiles, round)
        const collapsedDoor = drawCollapsingDoor(
          profile,
          mulberry32(chooseRoundSeed(seed, round, 'shared-collapse'))
        )
        const doorIndex = profile.doors.findIndex(({ id }) => id === collapsedDoor)
        fireEvent.click(screen.getAllByRole('radio')[doorIndex]!)
        fireEvent.click(screen.getByRole('button', { name: /^Seal Door/ }))
        await act(() => vi.runAllTimersAsync())
        if (round < 3) {
          fireEvent.click(screen.getByRole('button', { name: /^Round/ }))
        }
      }

      expect(screen.getByRole('button', { name: 'Skip to results' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /^Round/ }))
      expect(screen.getByText('You have been eliminated')).toBeInTheDocument()
      return game
    }

    const skipFinish = vi.fn<OnFinish>()
    const skipGame = await playUntilEliminated(skipFinish)
    fireEvent.click(screen.getByRole('button', { name: 'Skip to results' }))
    expect(SoundManager.play).toHaveBeenLastCalledWith('minigame:gb_winner')
    expect(screen.getByRole('list', { name: 'Final standings' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(skipFinish).toHaveBeenCalledOnce()
    skipGame.unmount()

    const watchFinish = vi.fn<OnFinish>()
    await playUntilEliminated(watchFinish)
    for (let round = 4; round <= 20; round += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Watch this round' }))
      await act(() => vi.runAllTimersAsync())
      const continueButton = screen.queryByRole('button', { name: 'Continue' })
      if (continueButton) {
        fireEvent.click(continueButton)
        break
      }
      fireEvent.click(screen.getByRole('button', { name: /^Round/ }))
    }

    expect(watchFinish).toHaveBeenCalledOnce()
    expect(skipFinish.mock.calls).toEqual(watchFinish.mock.calls)
    const [value, , results] = skipFinish.mock.calls[0]!
    expect(results?.authoritativeWinnerId).not.toBe('human')
    expect(results?.authoritativeRankedIds).toHaveLength(4)
    expect(results?.rawResults?.human).toBe(value)
  })
})
