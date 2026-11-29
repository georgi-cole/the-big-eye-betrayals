import { Capacitor } from '@capacitor/core'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BetrayalsSeasonOutro } from './BetrayalsSeasonOutro'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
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

  fireEvent.click(await screen.findByRole('button', { name: 'Play video' }))
  expect(play).toHaveBeenCalledTimes(2)
  expect(complete).not.toHaveBeenCalled()
  fireEvent.ended(screen.getByLabelText('Kolequant Games promo', { selector: 'video' }))
  expect(complete).toHaveBeenCalledTimes(1)
})
