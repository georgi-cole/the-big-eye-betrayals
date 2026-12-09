import { Capacitor } from '@capacitor/core'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BetrayalsSeasonOutro } from './BetrayalsSeasonOutro'
import { nativeOutro, prepareBetrayalsCredits } from './betrayalsOutroMedia'

vi.mock('./betrayalsOutroMedia', async (importOriginal) => {
  const media = await importOriginal<typeof import('./betrayalsOutroMedia')>()
  return { ...media, nativeOutro: { play: vi.fn(), stop: vi.fn() } }
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('waits for the local iOS player to finish before proceeding', async () => {
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios')
  vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true)
  const fetchFile = vi.fn()
  vi.stubGlobal('fetch', fetchFile)
  let finished!: () => void
  vi.mocked(nativeOutro.play).mockReturnValue(new Promise((resolve) => (finished = resolve)))
  const complete = vi.fn()

  prepareBetrayalsCredits()
  render(<BetrayalsSeasonOutro clip="credits" volume={0.4} onComplete={complete} />)

  expect(nativeOutro.play).toHaveBeenCalledWith({ clip: 'credits', volume: 0.4 })
  expect(fetchFile).not.toHaveBeenCalled()
  expect(screen.queryByLabelText('Season credits', { selector: 'video' })).not.toBeInTheDocument()
  expect(complete).not.toHaveBeenCalled()
  finished()
  await waitFor(() => expect(complete).toHaveBeenCalledTimes(1))
})

it('keeps the promo queued when iOS native playback falls back to the web player', async () => {
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios')
  vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true)
  vi.mocked(nativeOutro.play).mockRejectedValueOnce(new Error('Native player unavailable'))
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['promo bytes']) })
  )
  class MediaURL extends URL {
    static createObjectURL = vi.fn().mockReturnValue('blob:local-promo')
    static revokeObjectURL = vi.fn()
  }
  vi.stubGlobal('URL', MediaURL)
  const complete = vi.fn()
  render(<BetrayalsSeasonOutro clip="promo" volume={0} onComplete={complete} />)

  const video = await screen.findByLabelText('Kolequant Games promo', { selector: 'video' })
  await waitFor(() => expect(video).toHaveAttribute('src', 'blob:local-promo'))
  expect(complete).not.toHaveBeenCalled()
  fireEvent.ended(video)
  expect(complete).toHaveBeenCalledTimes(1)
})

it('tries local video bytes if the Android asset URL fails before playing', async () => {
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const fetchFile = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['promo']) })
  vi.stubGlobal('fetch', fetchFile)
  class MediaURL extends URL {
    static createObjectURL = vi.fn().mockReturnValue('blob:local-promo')
    static revokeObjectURL = vi.fn()
  }
  vi.stubGlobal('URL', MediaURL)
  const complete = vi.fn()
  render(<BetrayalsSeasonOutro clip="promo" volume={0} onComplete={complete} />)

  const direct = screen.getByLabelText('Kolequant Games promo', { selector: 'video' })
  expect(direct).toHaveAttribute('src', expect.stringMatching(/kolequant-promo\.mp4$/))
  fireEvent.error(direct)
  const fallback = screen.getByLabelText('Kolequant Games promo', { selector: 'video' })
  await waitFor(() => expect(fallback).toHaveAttribute('src', 'blob:local-promo'))
  expect(play).toHaveBeenCalledTimes(2)
  expect(complete).not.toHaveBeenCalled()
  fireEvent.ended(fallback)
  expect(complete).toHaveBeenCalledTimes(1)
})

it('plays the bundled iOS video through a local MP4 object URL and releases it afterward', async () => {
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios')
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const file = new Blob(['clip bytes'], { type: 'application/octet-stream' })
  const fetchFile = vi.fn().mockResolvedValue({ ok: true, blob: async () => file })
  vi.stubGlobal('fetch', fetchFile)
  const createObjectURL = vi.fn().mockReturnValue('blob:local-credits')
  const revokeObjectURL = vi.fn()
  class MediaURL extends URL {
    static createObjectURL = createObjectURL
    static revokeObjectURL = revokeObjectURL
  }
  vi.stubGlobal('URL', MediaURL)
  const complete = vi.fn()

  const outro = render(<BetrayalsSeasonOutro clip="credits" volume={0} onComplete={complete} />)
  const video = screen.getByLabelText('Season credits', { selector: 'video' })

  await waitFor(() => expect(video).toHaveAttribute('src', 'blob:local-credits'))
  expect(fetchFile).toHaveBeenCalledWith(
    expect.stringMatching(/\/assets\/betrayals\/outro\/betrayals-credits\.mp4$/),
    { signal: expect.any(AbortSignal) }
  )
  expect(createObjectURL).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'video/mp4', size: file.size })
  )
  expect(play).toHaveBeenCalledTimes(1)
  expect(complete).not.toHaveBeenCalled()
  fireEvent.ended(video)
  expect(complete).toHaveBeenCalledTimes(1)
  outro.unmount()
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-credits')
})

it('offers a tap to start when muted autoplay is blocked', async () => {
  const play = vi
    .spyOn(HTMLMediaElement.prototype, 'play')
    .mockRejectedValueOnce(new DOMException('Autoplay is blocked', 'NotAllowedError'))
    .mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const complete = vi.fn()
  render(<BetrayalsSeasonOutro clip="promo" volume={0} onComplete={complete} />)

  expect(screen.getByRole('button', { name: 'Skip kolequant games promo' })).toHaveClass(
    'cinematic-skip-button',
    'betrayals-skip-button'
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Play video' }))
  expect(play).toHaveBeenCalledTimes(2)
  expect(complete).not.toHaveBeenCalled()
  fireEvent.ended(screen.getByLabelText('Kolequant Games promo', { selector: 'video' }))
  expect(complete).toHaveBeenCalledTimes(1)
})

it('reuses the credits preloaded during the iOS winner reveal', async () => {
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios')
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const fetchFile = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['credits']) })
  vi.stubGlobal('fetch', fetchFile)
  class MediaURL extends URL {
    static createObjectURL = vi.fn().mockReturnValue('blob:preloaded-credits')
    static revokeObjectURL = vi.fn()
  }
  vi.stubGlobal('URL', MediaURL)

  prepareBetrayalsCredits()
  expect(fetchFile).toHaveBeenCalledTimes(1)
  render(<BetrayalsSeasonOutro clip="credits" volume={0} onComplete={vi.fn()} />)

  await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
  expect(screen.getByLabelText('Season credits', { selector: 'video' })).toHaveAttribute(
    'src',
    'blob:preloaded-credits'
  )
  expect(fetchFile).toHaveBeenCalledTimes(1)
})
