import { afterEach, expect, it, vi } from 'vitest'
import { watchBetrayerCredits } from './betrayalsFinaleTiming'

afterEach(() => {
  vi.useRealTimers()
})

it('uses the cut length when score playback cannot start', () => {
  vi.useFakeTimers()
  const audio = document.createElement('audio')
  const cue = vi.fn()
  watchBetrayerCredits(audio, cue)

  vi.advanceTimersByTime(19_950)
  expect(cue).not.toHaveBeenCalled()
  vi.advanceTimersByTime(100)
  expect(cue).toHaveBeenCalledExactlyOnceWith(false)
  audio.dispatchEvent(new Event('ended'))
  expect(cue).toHaveBeenCalledTimes(1)
})

it('clears the credits cue when leaving the finale early', () => {
  vi.useFakeTimers()
  const audio = document.createElement('audio')
  const cue = vi.fn()
  const stop = watchBetrayerCredits(audio, cue)
  stop()
  vi.advanceTimersByTime(24_000)
  audio.dispatchEvent(new Event('timeupdate'))
  expect(cue).not.toHaveBeenCalled()
})
