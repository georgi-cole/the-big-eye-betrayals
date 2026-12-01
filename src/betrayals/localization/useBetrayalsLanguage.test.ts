import { describe, expect, it } from 'vitest'
import { betrayalsBg } from './betrayalsBg'
import { translateBetrayals } from './useBetrayalsLanguage'

describe('Betrayals localization', () => {
  it('keeps the brand and translates the edition name', () => {
    expect(translateBetrayals('bg', 'The Big Eye: Betrayals')).toBe('The Big Eye: Предателства')
    expect(translateBetrayals('en', 'The Big Eye: Betrayals')).toBe('The Big Eye: Betrayals')
  })

  it('localizes stored narrative without changing the user name or the save data', () => {
    const source = 'The guests gathered at dawn. D’Arcy’s chair stayed empty.'
    expect(translateBetrayals('bg', source)).toBe(
      'Гостите се събраха по изгрев. Столът на D’Arcy остана празен.'
    )
    expect(translateBetrayals('en', source)).toBe(source)
  })

  it('fills placeholders in both languages and preserves uncatalogued text', () => {
    expect(translateBetrayals('bg', 'Day {day}', { day: 7 })).toBe('Ден 7')
    expect(translateBetrayals('en', 'Day {day}', { day: 7 })).toBe('Day 7')
    expect(translateBetrayals('bg', 'A personal note')).toBe('A personal note')
  })

  it('localizes turn results while keeping guest names and point amounts', () => {
    expect(translateBetrayals('bg', 'Ash guessed LOWER — missed; Safety recovered 80.')).toBe(
      'Ash сгреши с „по-ниско“. Защитата спаси 80 точки.'
    )
    expect(translateBetrayals('bg', 'Chain Broken. Lost 12.')).toBe(
      'Веригата се прекъсна. Загубени точки: 12.'
    )
  })

  it('preserves interpolation keys across the Bulgarian copy', () => {
    const slots = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort()
    const mismatches = Object.entries(betrayalsBg).filter(
      ([source, translated]) => slots(source).join() !== slots(translated).join()
    )
    expect(mismatches).toEqual([])
  })
})
