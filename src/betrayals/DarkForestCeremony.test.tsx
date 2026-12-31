import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DarkForestCeremony } from './DarkForestCeremony'
import {
  FOREST_OPENING_MS,
  FOREST_VOTE_CAPTION_DELAY_MS,
  forestVoteTiming,
} from './darkForestCamera'
import type { EndVote } from './run'

vi.mock('./DarkForestFilm', () => ({ DarkForestFilm: () => null }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('plays the matching sound at each pour and cancels it when the shot ends', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const guests = [
    { id: 'echo', name: 'Echo' },
    { id: 'dex', name: 'Dex' },
  ]
  const votes: EndVote[] = [
    { voterId: 'echo', choice: 'end' },
    { voterId: 'dex', choice: 'banish' },
  ]
  const playPour = vi.fn<(choice: EndVote['choice'], signal: AbortSignal) => void>()
  const first = forestVoteTiming(0, votes.length)
  const last = forestVoteTiming(1, votes.length)
  render(
    <DarkForestCeremony
      guests={guests}
      images={new Map()}
      votes={votes}
      playPour={playPour}
      onContinue={() => {}}
    />
  )

  act(() => vi.advanceTimersByTime(FOREST_OPENING_MS))
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  act(() => vi.advanceTimersByTime(first.pourMs - 1))
  expect(screen.queryByText('Water')).not.toBeInTheDocument()
  expect(playPour).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(1))
  expect(playPour.mock.calls.map(([choice]) => choice)).toEqual(['end'])
  const water = playPour.mock.calls[0][1]
  expect(water.aborted).toBe(false)

  const captionAt = first.fireMs + FOREST_VOTE_CAPTION_DELAY_MS
  act(() => vi.advanceTimersByTime(captionAt - first.pourMs))
  expect(screen.getByRole('status')).toHaveTextContent('Echo')
  expect(screen.getByRole('status')).toHaveTextContent('Water')
  act(() => vi.advanceTimersByTime(first.durationMs - captionAt))
  expect(water.aborted).toBe(true)
  expect(screen.queryByText('Gasoline')).not.toBeInTheDocument()
  act(() => vi.advanceTimersByTime(last.pourMs))
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(playPour.mock.calls.map(([choice]) => choice)).toEqual(['end', 'banish'])
  const gasoline = playPour.mock.calls[1][1]
  expect(gasoline.aborted).toBe(false)
  const skip = screen.getByRole('button', { name: 'Skip to the result' })
  expect(skip).toHaveClass('cinematic-skip-button')
  fireEvent.click(skip)
  expect(gasoline.aborted).toBe(true)
  expect(screen.getByRole('button', { name: 'Return to the Round Table' })).toBeVisible()
})

it('lets the final all-water shot finish before revealing the winners', () => {
  vi.useFakeTimers()
  const guests = [{ id: 'echo', name: 'Echo' }]
  const votes: EndVote[] = [{ voterId: 'echo', choice: 'end' }]
  const onContinue = vi.fn()
  render(
    <DarkForestCeremony
      guests={guests}
      images={new Map()}
      votes={votes}
      playPour={vi.fn()}
      onContinue={onContinue}
    />
  )

  act(() => vi.advanceTimersByTime(FOREST_OPENING_MS))
  act(() => vi.advanceTimersByTime(forestVoteTiming(0, 1).durationMs - 1))
  expect(screen.queryByRole('button', { name: 'Reveal the winners' })).not.toBeInTheDocument()
  act(() => vi.advanceTimersByTime(1))
  expect(screen.getByRole('heading', { name: 'The fire is out' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Reveal the winners' }))
  expect(onContinue).toHaveBeenCalledOnce()
})

it('plays the pour sound on impact and captions the vote after the fire reacts', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const guest = { id: 'echo', name: 'Echo' }
  const timing = forestVoteTiming(0, 1)
  const playPour = vi.fn()
  render(
    <DarkForestCeremony
      guests={[guest]}
      images={new Map()}
      votes={[{ voterId: 'echo', choice: 'end' }]}
      playPour={playPour}
      onContinue={vi.fn()}
    />
  )

  act(() => vi.advanceTimersByTime(FOREST_OPENING_MS))
  act(() => vi.advanceTimersByTime(timing.pourMs - 1))
  expect(playPour).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(1))
  expect(playPour).toHaveBeenCalledOnce()
  act(() => vi.advanceTimersByTime(timing.fireMs - timing.pourMs))
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  act(() => vi.advanceTimersByTime(FOREST_VOTE_CAPTION_DELAY_MS))
  expect(screen.getByRole('status')).toHaveTextContent('Water')
  expect(screen.queryByRole('button', { name: 'Reveal the winners' })).not.toBeInTheDocument()
  act(() =>
    vi.advanceTimersByTime(timing.durationMs - timing.fireMs - FOREST_VOTE_CAPTION_DELAY_MS)
  )
  expect(screen.getByRole('button', { name: 'Reveal the winners' })).toBeVisible()
})

it('keeps the clearing title free and uses the ceremony plaques for voting', () => {
  render(
    <DarkForestCeremony
      guests={[]}
      images={new Map()}
      arriving={false}
      onVote={vi.fn()}
      onBack={vi.fn()}
    />
  )

  expect(screen.queryByRole('heading', { name: 'Dark Forest' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Water to end the season' })).toHaveClass(
    'betrayals-ceremony-action--secondary'
  )
})

it('closes a balanced loyal sweep without asking for a pointless fire vote', () => {
  const onVote = vi.fn()
  render(
    <DarkForestCeremony
      guests={[{ id: 'echo', name: 'Echo' }]}
      images={new Map()}
      rules="loyal-sweep"
      balanced
      arriving={false}
      onVote={onVote}
      onBack={() => {}}
    />
  )
  expect(screen.queryByRole('button', { name: /water/i })).not.toBeInTheDocument()
  expect(
    screen.getByText(
      'The Loyals won the hunt. Everyone who survived shares the pot. Reveal the winners.'
    )
  ).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Reveal the winners' }))
  expect(onVote).toHaveBeenCalledExactlyOnceWith('end')
})
