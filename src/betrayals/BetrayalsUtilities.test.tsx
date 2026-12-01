import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SoundManager } from '../services/sound/SoundManager'
import {
  BETRAYALS_PORTRAITS,
  getBetrayalsPortrait,
  useBetrayalsUtilities,
} from './betrayalsPreferences'
import { BetrayalsUtilityChips, BetrayalsUtilityPanel } from './BetrayalsUtilities'
import type { Phase } from './run'

const access = vi.hoisted(() => ({ vip: false, dramaMode: false, realityMode: false }))

vi.mock('./commerce/useBetrayalsCommerce', () => ({
  useBetrayalsCommerce: () => ({
    ...access,
    products: {},
    purchasing: null,
  }),
}))

vi.mock('../services/sound/SoundManager', () => ({
  SoundManager: {
    init: vi.fn(),
    unlockFromGesture: vi.fn(),
    stopAllMusic: vi.fn(),
    setMusicVolume: vi.fn(),
    setMusicMuted: vi.fn(),
    setDesiredMusic: vi.fn(),
    setCategoryEnabled: vi.fn(),
    setCategoryVolume: vi.fn(),
    play: vi.fn(),
  },
}))

function UtilitiesHarness({ phase, playing }: { phase?: Phase; playing?: boolean }) {
  const utilities = useBetrayalsUtilities(phase, playing)
  return (
    <>
      <BetrayalsUtilityChips utilities={utilities} />
      <BetrayalsUtilityPanel utilities={utilities} />
    </>
  )
}

describe('Betrayals game controls', () => {
  beforeEach(() => {
    localStorage.clear()
    Object.assign(access, { vip: false, dramaMode: false, realityMode: false })
    vi.clearAllMocks()
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.open = true
    })
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.open = false
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.classList.remove('reduce-motion', 'betrayals-high-contrast')
  })

  it('starts the phase soundtrack on demand and releases it during a challenge', () => {
    const view = render(<UtilitiesHarness phase="dawn" />)
    const music = screen.getByRole('button', { name: 'Music', pressed: false })
    fireEvent.click(music)
    expect(music).toHaveAttribute('aria-pressed', 'true')
    expect(SoundManager.setDesiredMusic).toHaveBeenLastCalledWith('nominations', 'betrayals')
    expect(SoundManager.unlockFromGesture).toHaveBeenCalled()

    view.rerender(<UtilitiesHarness phase="immunity" playing />)
    expect(SoundManager.setDesiredMusic).toHaveBeenLastCalledWith('none', 'betrayals')
    view.rerender(<UtilitiesHarness phase="night" />)
    expect(SoundManager.setDesiredMusic).toHaveBeenLastCalledWith('nominations_horror', 'betrayals')

    view.unmount()
    render(<UtilitiesHarness phase="night" />)
    expect(screen.getByRole('button', { name: 'Music', pressed: true })).toBeInTheDocument()
  })

  it('applies sound and motion settings, then restores them on the next visit', () => {
    const view = render(<UtilitiesHarness />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const settings = screen.getByRole('dialog', { name: 'Settings' })
    fireEvent.change(within(settings).getByRole('slider', { name: 'Effects volume' }), {
      target: { value: '70' },
    })
    expect(SoundManager.setCategoryVolume).toHaveBeenCalledWith('minigame', 0.7)
    fireEvent.click(within(settings).getByRole('switch', { name: 'Sound effects' }))
    expect(SoundManager.setCategoryEnabled).toHaveBeenCalledWith('tv', false)
    fireEvent.click(within(settings).getByRole('switch', { name: 'Reduce motion' }))
    expect(settings).toHaveAttribute('data-betrayals-motion', 'reduced')
    expect(document.body).toHaveClass('reduce-motion')
    fireEvent.click(within(settings).getByRole('switch', { name: 'High contrast' }))
    expect(document.body).toHaveClass('betrayals-high-contrast')
    fireEvent.click(within(settings).getByRole('button', { name: 'Close settings' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    view.unmount()
    render(<UtilitiesHarness />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('switch', { name: 'Reduce motion' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'High contrast' })).toBeChecked()
    expect(document.body).toHaveClass('betrayals-high-contrast')
    expect(screen.getByRole('slider', { name: 'Effects volume' })).toBeDisabled()
    expect(screen.getByRole('slider', { name: 'Effects volume' })).toHaveValue('70')
  })

  it('remembers the equipped portrait and allows restoring the default', () => {
    const portrait = BETRAYALS_PORTRAITS[1]
    const view = render(<UtilitiesHarness />)
    fireEvent.click(screen.getByRole('button', { name: 'Store' }))
    fireEvent.click(screen.getByRole('button', { name: portrait.name }))
    expect(screen.getByRole('button', { name: portrait.name, pressed: true })).toBeInTheDocument()
    expect(getBetrayalsPortrait(portrait.id)).toMatch(
      /assets\/player_characters\/character%2015\/main.webp$/
    )

    view.unmount()
    render(<UtilitiesHarness />)
    fireEvent.click(screen.getByRole('button', { name: 'Store' }))
    expect(screen.getByRole('button', { name: portrait.name, pressed: true })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Default portrait' }))
    expect(
      screen.getByRole('button', { name: 'Default portrait', pressed: true })
    ).toBeInTheDocument()
  })

  it.each([
    ['Reality Mode', 'realityMode'],
    ['Drama Mode', 'dramaMode'],
  ])('opens the matching store feature from locked %s settings', (mode, key) => {
    render(<UtilitiesHarness />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Explore ' + mode + ' in the Store' }))
    const store = screen.getByRole('dialog', { name: 'Store' })
    const product = within(store).getByRole('button', { name: 'Explore ' + mode })
    expect(product.closest('article')).toHaveAttribute('data-product', key)
    expect(product.closest('article')).toHaveClass('is-targeted')
    expect(product).toHaveFocus()
  })

  it('keeps standalone Drama and Reality unlocks available without VIP', () => {
    Object.assign(access, { dramaMode: true, realityMode: true })
    render(<UtilitiesHarness />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Drama Mode' }))
    expect(screen.getByRole('switch', { name: 'Drama Mode' })).toBeChecked()
    expect(screen.getByRole('combobox', { name: 'Reality Mode' })).toBeEnabled()
    fireEvent.click(screen.getByRole('switch', { name: 'Public Mode' }))
    expect(screen.getByRole('switch', { name: 'Public Mode' })).toBeChecked()
  })
})
