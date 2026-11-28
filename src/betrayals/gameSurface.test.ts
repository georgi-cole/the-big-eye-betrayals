// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { protectBetrayalsGameSurface } from './gameSurface'

describe('Betrayals game surface', () => {
  it('blocks browser actions on art and preserves form editing', () => {
    const portfolio = document.createElement('div')
    const portrait = document.createElement('img')
    const field = document.createElement('textarea')
    portfolio.append(portrait, field)
    document.body.append(portfolio)
    const dispose = protectBetrayalsGameSurface(document)
    const event = (type: string) => new MouseEvent(type, { bubbles: true, cancelable: true })

    try {
      expect(portrait.dispatchEvent(event('contextmenu'))).toBe(false)
      expect(portrait.dispatchEvent(event('dragstart'))).toBe(false)
      expect(portfolio.dispatchEvent(event('contextmenu'))).toBe(false)
      expect(field.dispatchEvent(event('contextmenu'))).toBe(true)
      expect(field.dispatchEvent(event('dragstart'))).toBe(true)
    } finally {
      dispose()
      portfolio.remove()
    }
    expect(document.documentElement.dataset.betrayalsGameSurface).toBeUndefined()
  })
})
