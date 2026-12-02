import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { I18nContext } from '../i18n/I18nContext'
import { translate } from '../i18n/messages'
import { BetrayalsRules } from './BetrayalsRules'
import { DRAMA_ROLE_ODDS } from './castleRoles'

it('keeps the Drama odds, recruitment and finale rules in the Bulgarian handbook', () => {
  render(
    <I18nContext.Provider
      value={{
        preference: 'bg-BG',
        language: 'bg-BG',
        systemLanguage: 'bg-BG',
        t: (key, params) => translate('bg-BG', key, params),
        formatNumber: (value) => new Intl.NumberFormat('bg-BG').format(value),
        formatDate: (value) => new Intl.DateTimeFormat('bg-BG').format(value),
      }}
    >
      <BetrayalsRules />
    </I18nContext.Provider>
  )

  const chapters = within(screen.getByRole('navigation', { name: 'Раздели на наръчника' }))
  fireEvent.click(chapters.getByRole('button', { name: 'Специални правила' }))
  const specials = within(screen.getByRole('article', { name: 'Специални правила' }))
  const resources = specials.getByRole('heading', { name: 'Ресурси за общуване' }).parentElement
  expect(resources).toHaveTextContent('Всяка сутрин възстановяваш енергия.')
  expect(resources).toHaveTextContent('„Спечели доверие“, за да натрупаш влияние.')
  expect(resources).toHaveTextContent('„Чуй подозрение“ или „Разгледай замъка“')
  expect(specials.getByRole('heading', { name: 'Режим „Драма“' })).toBeVisible()
  const odds = [
    ['Специална роля', DRAMA_ROLE_ODDS.special],
    ['Обикновен предател', DRAMA_ROLE_ODDS.betrayer],
    ['Обикновен лоялен', DRAMA_ROLE_ODDS.loyal],
  ] as const
  for (const [label, chance] of odds) {
    expect(specials.getByText(label).parentElement).toHaveTextContent(chance + '%')
  }
  expect(specials.getByText(/Включи режим „Драма“/)).toHaveTextContent('Всеки нов сезон')
  const protection = specials.getByText('Защита и разследване').parentElement
  expect(protection).toBeInstanceOf(HTMLDetailsElement)
  protection?.setAttribute('open', '')
  expect(specials.getByText('Лекар')).toBeVisible()
  expect(specials.getByText(/Пази по един гост всяка нощ/)).toBeVisible()
  expect(specials.queryByText('Ясновидец')).not.toBeInTheDocument()
  expect(specials.getByText(/можеш да гледаш реклама на екрана с резултатите/)).toHaveTextContent(
    'неразкритите победители остават в тайна'
  )

  fireEvent.click(chapters.getByRole('button', { name: 'Лоялни' }))
  expect(screen.getByText(/^Анонимната покана ти дава избор/)).toBeVisible()
  expect(screen.getByText(/^При ултиматум последният Предател/)).toBeVisible()

  fireEvent.click(chapters.getByRole('button', { name: 'Сезонът' }))
  expect(screen.getByText(/^Ако останат само Предатели и всички излеят вода/)).toBeVisible()
})
