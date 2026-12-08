import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BETRAYALS_SHARE_URL, shareBetrayals } from './betrayalsShare'

const bridge = vi.hoisted(() => ({
  isNativePlatform: vi.fn(),
  isPluginAvailable: vi.fn(),
  open: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: bridge,
  registerPlugin: () => ({ open: bridge.open }),
}))

describe('sharing Betrayals', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubGlobal('navigator', {})
  })
  afterEach(() => vi.unstubAllGlobals())

  it('opens the native share sheet with a public game URL', async () => {
    bridge.isNativePlatform.mockReturnValue(true)
    bridge.isPluginAvailable.mockReturnValue(true)
    bridge.open.mockResolvedValue({ opened: true })
    const webShare = vi.fn()
    vi.stubGlobal('navigator', { share: webShare })
    expect(await shareBetrayals('Предателства', 'Влез в замъка.')).toBe('opened')
    expect(bridge.open).toHaveBeenCalledExactlyOnceWith({
      title: 'Предателства',
      text: 'Влез в замъка.',
      url: BETRAYALS_SHARE_URL,
    })
    expect(BETRAYALS_SHARE_URL).toMatch(/^https:\/\/[^/]+\/the-big-eye-betrayals\/$/)
    expect(webShare).not.toHaveBeenCalled()
  })

  it('copies the public link if browser sharing fails', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const share = vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))
    vi.stubGlobal('navigator', { share, clipboard: { writeText } })
    expect(await shareBetrayals('Betrayals', 'Enter the castle.')).toBe('copied')
    expect(writeText).toHaveBeenCalledExactlyOnceWith(BETRAYALS_SHARE_URL)
  })

  it('does not copy anything when a player dismisses browser sharing', async () => {
    const writeText = vi.fn()
    const share = vi.fn().mockRejectedValue(new DOMException('Cancelled', 'AbortError'))
    vi.stubGlobal('navigator', { share, clipboard: { writeText } })
    expect(await shareBetrayals('Betrayals', 'Enter the castle.')).toBe('cancelled')
    expect(writeText).not.toHaveBeenCalled()
  })

  it('offers the player a selectable link if the clipboard is unavailable', async () => {
    const writeText = vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    expect(await shareBetrayals('Betrayals', 'Enter the castle.')).toBe('manual')
  })
})
