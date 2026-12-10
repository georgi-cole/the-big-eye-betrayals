import { Capacitor } from '@capacitor/core'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Ref } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BetrayalsSeasonIntroProps } from '../remotion/betrayalsSeasonIntroTiming'
import BetrayalsSeasonOpening from './BetrayalsSeasonOpening'
import { prepareSeasonOpeningAudio } from './seasonOpeningAudio'
import {
  COMPACT_CASTLE_MS,
  COMPACT_GUESTS_PER_GROUP,
  COMPACT_OPENING_MS,
  COMPACT_WELCOME_MS,
} from './compactOpeningTiming'

const film = vi.hoisted(() => ({
  render: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  getCurrentFrame: vi.fn(() => 0),
  isPlaying: vi.fn(() => true),
}))

function emitFilmEvent(name: string, detail?: unknown) {
  const listener = film.addEventListener.mock.calls.find(([event]) => event === name)?.[1]
  if (!listener) throw new Error('Film event not registered: ' + name)
  act(() => listener({ detail }))
}

vi.mock('@remotion/player', async () => {
  const { useImperativeHandle } = await import('react')
  return {
    Player: ({
      ref,
      inputProps,
      durationInFrames,
    }: {
      ref: Ref<typeof film>
      inputProps: BetrayalsSeasonIntroProps
      durationInFrames: number
    }) => {
      useImperativeHandle(ref, () => film, [])
      film.render(inputProps, durationInFrames)
      return <div data-testid="opening-film" />
    },
  }
})

const cast = [
  { id: 'human', name: 'Mira', portrait: '/looks/mira.webp' },
  { id: 'finn', name: 'Finn', portrait: '/skins/finn.webp' },
  { id: 'nova', name: 'Nova', portrait: '/skins/nova.webp' },
  { id: 'vee', name: 'Vee', portrait: '/skins/vee.webp' },
  { id: 'dex', name: 'Dex', portrait: '/skins/dex.webp' },
  { id: 'ash', name: 'Ash', portrait: '/skins/ash.webp' },
  ...Array.from({ length: 19 }, (_, index) => ({
    id: 'guest-' + index,
    name: 'Guest ' + (index + 7),
    portrait: '/skins/guest-' + index + '.webp',
  })),
]

describe('Betrayals season opening', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each([
    { seasonNumber: 1, cut: 'haunting', frames: 1038, online: true },
    { seasonNumber: 2, cut: 'short', frames: 510, online: true },
    { seasonNumber: 1, cut: 'haunting', frames: 1038, online: false },
    { seasonNumber: 9, cut: 'short', frames: 510, online: false },
  ])(
    'uses the $cut film and cast for Season $seasonNumber when online=$online',
    async ({ seasonNumber, cut, frames, online }) => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(!online)
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
      render(
        <BetrayalsSeasonOpening
          cast={cast}
          seasonNumber={seasonNumber}
          reducedMotion={false}
          volume={0}
          onComplete={vi.fn()}
        />
      )
      await screen.findByTestId('opening-film')
      expect(film.render).toHaveBeenLastCalledWith(
        expect.objectContaining({ cast, seasonNumber, cut }),
        frames
      )
      if (!online) {
        fireEvent(window, new Event('offline'))
        expect(screen.getByTestId('opening-film')).toBeVisible()
      }
    }
  )

  it.each([
    { native: true, online: false, reducedMotion: true, motion: 'off' },
    { native: false, online: false, reducedMotion: false, motion: 'on' },
  ])('uses the compact opening when online=$online and motion=$motion', (mode) => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(mode.native)
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(mode.online)
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const { unmount } = render(
      <BetrayalsSeasonOpening
        cast={cast}
        seasonNumber={7}
        reducedMotion={mode.reducedMotion}
        volume={0.8}
        onComplete={onComplete}
      />
    )
    const opening = screen.getByRole('main', { name: 'Season intro' })
    expect(opening.querySelector('audio')?.volume).toBe(0.8)
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce()
    expect(opening).toHaveAttribute('data-cut', 'compact')
    expect(opening.querySelector('[data-motion]')).toHaveAttribute('data-motion', mode.motion)
    expect(opening.querySelector('[data-scene]')).toHaveAttribute('data-scene', 'castle')
    act(() => vi.advanceTimersByTime(COMPACT_CASTLE_MS))
    const corridor = opening.querySelector('[data-scene="corridor"]')
    expect(corridor).toBeInTheDocument()
    const guests = screen.getByRole('list', { name: 'Featured season guests' })
    const entries = within(guests).getAllByRole('listitem')
    expect(entries).toHaveLength(mode.reducedMotion ? COMPACT_GUESTS_PER_GROUP : cast.length)
    entries.forEach((entry, index) => {
      expect(within(entry).getByText(cast[index].name, { exact: true })).toBeVisible()
    })
    expect(entries[0].querySelector('.betrayals-opening-portrait__frame-art')).toBeInTheDocument()
    const human = entries[0].querySelector('.betrayals-opening-portrait__picture img')!
    expect(human).toHaveAttribute('src', cast[0].portrait)
    fireEvent.error(human)
    expect(entries[0]).toHaveTextContent('Mira')
    expect(human).not.toBeVisible()
    const timeToWelcome = COMPACT_WELCOME_MS - COMPACT_CASTLE_MS
    if (mode.reducedMotion) {
      const groups = cast.length / COMPACT_GUESTS_PER_GROUP
      for (let group = 1; group < groups; group++) {
        act(() => vi.advanceTimersByTime(timeToWelcome / groups))
        const page = within(guests).getAllByRole('listitem')
        expect(page).toHaveLength(COMPACT_GUESTS_PER_GROUP)
        page.forEach((entry, slot) => {
          expect(
            within(entry).getByText(cast[group * COMPACT_GUESTS_PER_GROUP + slot].name, {
              exact: true,
            })
          ).toBeVisible()
        })
      }
      act(() => vi.advanceTimersByTime(timeToWelcome / groups))
    } else {
      act(() => vi.advanceTimersByTime(timeToWelcome))
    }
    expect(screen.getByRole('heading', { name: 'Welcome to Season 7, guests.' })).toBeVisible()
    expect(opening.querySelector('[data-scene="corridor"]')).toBe(corridor)
    expect(film.render).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(COMPACT_OPENING_MS - COMPACT_WELCOME_MS))
    expect(onComplete).toHaveBeenCalledOnce()
    unmount()
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
  })

  it('switches to the compact opening on playback failure and completes once', async () => {
    const onComplete = vi.fn()
    render(
      <BetrayalsSeasonOpening
        cast={cast}
        seasonNumber={1}
        reducedMotion={false}
        volume={0}
        onComplete={onComplete}
      />
    )
    await screen.findByTestId('opening-film')
    const onFailure = film.addEventListener.mock.calls.find(([event]) => event === 'error')?.[1]
    expect(onFailure).toBeTypeOf('function')
    vi.useFakeTimers()
    act(() => onFailure())
    expect(screen.getByRole('main', { name: 'Season intro' })).toHaveAttribute(
      'data-cut',
      'compact'
    )
    expect(screen.queryByTestId('opening-film')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Skip season intro' }))
    expect(screen.getByRole('main', { name: 'Season intro' }).querySelector('audio')).toBeNull()
    act(() => vi.advanceTimersByTime(COMPACT_OPENING_MS))
    expect(onComplete).toHaveBeenCalledOnce()
  })

  it.each([
    { seasonNumber: 1, cut: 'haunting' },
    { seasonNumber: 9, cut: 'short' },
  ])('reuses the gesture-authorized player for the $cut score', async ({ seasonNumber, cut }) => {
    const play = vi.mocked(HTMLMediaElement.prototype.play)
    const preparedAudio = prepareSeasonOpeningAudio(seasonNumber, false)
    expect(play.mock.contexts).toEqual([preparedAudio.element])
    expect(preparedAudio.element.getAttribute('src')).toContain(cut + '-score.mp3')

    const onComplete = vi.fn()
    render(
      <BetrayalsSeasonOpening
        cast={cast}
        seasonNumber={seasonNumber}
        reducedMotion={false}
        volume={0.75}
        preparedAudio={preparedAudio}
        onComplete={onComplete}
      />
    )
    await screen.findByTestId('opening-film')
    const opening = screen.getByRole('main', { name: 'Season intro' })
    await waitFor(() =>
      expect(Array.from(opening.querySelectorAll('audio'))).toEqual([preparedAudio.element])
    )
    expect(play).toHaveBeenCalledOnce()
    emitFilmEvent('frameupdate', { frame: 1 })
    expect(play.mock.contexts).toEqual([preparedAudio.element, preparedAudio.element])
    expect(preparedAudio.element.volume).toBeCloseTo(0.66)
    expect(Array.from(opening.querySelectorAll('audio'))).toEqual([preparedAudio.element])
    fireEvent.click(screen.getByRole('button', { name: 'Skip season intro' }))
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
    expect(onComplete).toHaveBeenCalledOnce()
  })

  it('offers a music button when a browser blocks autoplay', async () => {
    const play = vi.mocked(HTMLMediaElement.prototype.play)
    play.mockRejectedValueOnce(new DOMException('Gesture required', 'NotAllowedError'))
    render(
      <BetrayalsSeasonOpening
        cast={cast}
        seasonNumber={5}
        reducedMotion={false}
        volume={0.75}
        onComplete={vi.fn()}
      />
    )
    await screen.findByTestId('opening-film')
    emitFilmEvent('frameupdate', { frame: 1 })
    const resume = await screen.findByRole('button', { name: 'Play intro music' })
    await act(async () => fireEvent.click(resume))
    expect(play).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: 'Play intro music' })).toBeNull()
  })

  it('starts the compact score when the film soundtrack fails', async () => {
    render(
      <BetrayalsSeasonOpening
        cast={cast}
        seasonNumber={1}
        reducedMotion={false}
        volume={0.8}
        onComplete={vi.fn()}
      />
    )
    await screen.findByTestId('opening-film')
    emitFilmEvent('frameupdate', { frame: 1 })
    const audio = screen.getByRole('main').querySelector('audio')!
    expect(audio.getAttribute('src')).toContain('haunting-score.mp3')
    fireEvent.error(audio)
    expect(audio.getAttribute('src')).not.toContain('haunting-score.mp3')
    expect(screen.getByRole('main', { name: 'Season intro' })).toHaveAttribute(
      'data-cut',
      'compact'
    )
  })

  it('pauses the score while the film buffers and resumes at its next visible frame', async () => {
    const preparedAudio = prepareSeasonOpeningAudio(2, false)
    const play = vi.mocked(HTMLMediaElement.prototype.play)
    const pause = vi.mocked(HTMLMediaElement.prototype.pause)
    render(
      <BetrayalsSeasonOpening
        cast={cast}
        seasonNumber={2}
        reducedMotion={false}
        volume={0.75}
        preparedAudio={preparedAudio}
        onComplete={vi.fn()}
      />
    )
    await screen.findByTestId('opening-film')
    emitFilmEvent('frameupdate', { frame: 30 })
    expect(preparedAudio.element.currentTime).toBe(1)
    pause.mockClear()
    emitFilmEvent('waiting')
    expect(pause).toHaveBeenCalledOnce()
    preparedAudio.element.currentTime = 3
    emitFilmEvent('frameupdate', { frame: 31 })
    expect(play).toHaveBeenCalledTimes(2)
    emitFilmEvent('resume')
    emitFilmEvent('frameupdate', { frame: 33 })
    expect(play).toHaveBeenCalledTimes(3)
    expect(preparedAudio.element.currentTime).toBeCloseTo(1.1)
  })
})
