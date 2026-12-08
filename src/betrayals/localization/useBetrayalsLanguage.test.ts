import { describe, expect, it } from 'vitest'
import { castleSocialMoment } from '../castleLife'
import { startRun, type Run } from '../run'
import { betrayalsBg } from './betrayalsBg'
import { betrayalsCastNames } from './castNamesBg'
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

  it('localizes only known cast names in saved sentences and display templates', () => {
    const seats = [
      { id: 'human', name: 'Finn' },
      { id: 'finn', name: 'Finn' },
      { id: 'mimi', name: 'Mimi' },
    ]
    const cast = betrayalsCastNames(seats, 'human')
    const source = "The guests gathered at dawn. Mimi's chair stayed empty."
    expect(translateBetrayals('bg', source, undefined, cast)).toContain('Столът на Мими')
    expect(translateBetrayals('en', source, undefined, cast)).toBe(source)
    expect(translateBetrayals('bg', 'What about {name}?', { name: 'Mimi' }, cast)).toBe(
      'А какво ще кажете за Мими?'
    )
    expect(translateBetrayals('bg', 'What about Finn?', undefined, cast)).toContain('Finn')
    expect(translateBetrayals('bg', 'Mimi is my custom note.', undefined, cast)).toBe(
      'Mimi is my custom note.'
    )
    expect(cast.byId.get('finn')).toBe('Фин')
    expect(cast.byId.has('human')).toBe(false)
    expect(seats.map(({ name }) => name)).toEqual(['Finn', 'Finn', 'Mimi'])
  })

  it('uses Bulgarian Conclave wording without assigning a masculine pronoun', () => {
    const source = "The table let them through. I'd take the opportunity while we still have it."
    expect(translateBetrayals('bg', source)).toBe(
      'Остана в играта след Кръглата маса. Да използваме възможността, докато я имаме.'
    )
  })

  it('uses the right Bulgarian pronoun in a returning guest’s Inbox callback', () => {
    const start = startRun(
      { id: 'human', name: 'Human' },
      [
        { id: 'rae', name: 'Rae' },
        { id: 'rey', name: 'Rey' },
        ...Array.from({ length: 22 }, (_, i) => ({ id: 'guest-' + i, name: 'Guest ' + i })),
      ],
      { realityMode: 'off' },
      { id: 'inbox-gender', roleSeed: 11, publicSeed: 17 }
    )
    const cast = betrayalsCastNames(start.seats, start.humanId)
    const callback = (contactId: string) => {
      const run: Run = {
        ...start,
        day: 2,
        phase: 'dawn',
        castleMoments: [
          {
            day: 1,
            scene: 'first-kettle',
            contactId,
            response: { choice: 'rapport', result: 'shared', confidence: true },
          },
          { day: 2, scene: 'first-kettle', contactId },
        ],
      }
      return castleSocialMoment(run, (source, params) =>
        translateBetrayals('bg', source, params, cast)
      )?.callback
    }
    expect(callback('rae')).toBe('Рей помни, че отдели време да я изслушаш.')
    expect(callback('rey')).toBe('Рей Сантос помни, че отдели време да го изслушаш.')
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
