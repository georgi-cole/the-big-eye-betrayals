import type { ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { I18nContext } from '../i18n/I18nContext'
import { translate } from '../i18n/messages'
import { getGame } from '../minigames/registryBase'
import { BetrayalsChallengeStage } from './BetrayalsChallengeStage'
import { BetrayalsIncomingInteractions } from './BetrayalsIncomingInteractions'
import { BetrayalsPulse } from './BetrayalsPulse'
import { BetrayalsSocialPanel } from './BetrayalsSocialPanel'
import type { SocialEntry } from './run'

function Bulgarian({ children }: { children: ReactNode }) {
  return (
    <I18nContext.Provider
      value={{
        preference: 'bg-BG',
        language: 'bg-BG',
        systemLanguage: 'bg-BG',
        t: (source, params) => translate('bg-BG', source, params),
        formatNumber: (value) => new Intl.NumberFormat('bg-BG').format(value),
        formatDate: (value) => new Intl.DateTimeFormat('bg-BG').format(value),
      }}
    >
      {children}
    </I18nContext.Provider>
  )
}

beforeEach(() => {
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

afterEach(() => vi.restoreAllMocks())

it('translates both challenge forfeit choices', () => {
  const onForfeit = vi.fn()
  render(
    <Bulgarian>
      <BetrayalsChallengeStage title="Immunity" game={getGame('quickTap')!} onForfeit={onForfeit}>
        <span>Game</span>
      </BetrayalsChallengeStage>
    </Bulgarian>
  )
  fireEvent.click(screen.getByRole('button', { name: 'Open minigame menu' }))
  fireEvent.click(screen.getByRole('menuitem', { name: /Откажи се/ }))
  const prompt = within(screen.getByRole('dialog'))
  expect(prompt.getByRole('button', { name: 'Продължи да играеш' })).toBeVisible()
  fireEvent.click(prompt.getByRole('button', { name: 'Потвърди отказа' }))
  expect(onForfeit).toHaveBeenCalledOnce()
})

it('translates a resolved Inbox vote offer', () => {
  render(
    <Bulgarian>
      <BetrayalsIncomingInteractions
        interactions={[
          {
            id: 'vote-offer',
            kind: 'vote-plan',
            title: 'Two Offers',
            speaker: { id: 'dex', name: 'Декс' },
            target: { id: 'quinn', name: 'Куин' },
            text: 'I want to vote for Куин.',
            response: 'listen',
          },
        ]}
        onRespond={vi.fn()}
        onClose={vi.fn()}
      />
    </Bulgarian>
  )
  fireEvent.click(screen.getByText('История · 1'))
  expect(screen.getByText('Две предложения')).toBeVisible()
  expect(screen.getByText('Декс сподели подозренията си за Куин.')).toBeVisible()
})

it('translates the heading, claim, provenance and save action in My Pulse', () => {
  render(
    <Bulgarian>
      <BetrayalsPulse
        day={3}
        humanId="human"
        entries={[]}
        initial={{ tab: 'Intel' }}
        view={{
          guests: [
            { id: 'remy', name: 'Реми' },
            { id: 'ash', name: 'Аш' },
            { id: 'blue', name: 'Блу' },
            { id: 'ivy', name: 'Айви' },
          ],
          activePacts: [],
          alliances: [],
          commitments: [],
          coverFocus: false,
          connections: [
            {
              id: 'public-pressure-day-2',
              kind: 'public-pressure',
              day: 2,
              guestIds: ['ivy', 'blue'],
              ballots: [
                { voterId: 'ivy', targetId: 'human' },
                { voterId: 'blue', targetId: 'human' },
              ],
            },
          ],
          accounts: [
            {
              id: 'account',
              day: 3,
              guestId: 'remy',
              method: 'ask',
              access: 'hearsay',
              speakerId: 'blue',
              sourceId: 'ivy',
              claim: { day: 3, behavior: 'lobbied', topicId: 'ash' },
            },
            {
              id: 'alternate-account',
              day: 3,
              guestId: 'remy',
              method: 'ask',
              access: 'firsthand',
              speakerId: 'ivy',
              claim: { day: 3, behavior: 'lobbied', topicId: 'blue' },
            },
          ],
          saved: ['account'],
          watches: [],
          witnesses: [],
          notes: {},
          votes: [],
        }}
        onAction={vi.fn()}
        onUnlock={vi.fn()}
        onClose={vi.fn()}
      />
    </Bulgarian>
  )
  expect(screen.getByText('Твоето име на Кръглата маса')).toBeVisible()
  expect(screen.getByText(/2 гости гласуваха срещу теб/)).toBeVisible()
  expect(screen.getByText('Сведение от втора ръка')).toBeVisible()
  expect(screen.getByText('Реми предложи на друг гост да гласува срещу Аш.')).toBeVisible()
  expect(screen.getByText('Блу, чрез Айви')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Запазено' })).toBeVisible()
  const first = screen.getAllByRole('button', { name: 'Сравни' })[0]
  fireEvent.click(first)
  expect(first).toHaveAttribute('aria-pressed', 'true')
  expect(document.querySelector('.pulse-comparison')).not.toBeInTheDocument()
  fireEvent.click(screen.getAllByRole('button', { name: 'Сравни' })[1])
  const tray = document.querySelector('.pulse-comparison')!
  expect(tray.querySelectorAll('.investigation-account')).toHaveLength(2)
  expect(screen.getAllByRole('button', { name: 'Премахни от сравнението' })).toHaveLength(2)
  expect(document.querySelector('.pulse-accounts .investigation-account')).not.toBeInTheDocument()
})

it('localizes a generated alliance name from an older season and preserves a chosen name', () => {
  const group = {
    id: 'castle-alliance:14',
    name: "Kaia's alliance",
    leaderId: 'human',
    memberIds: ['human', 'dex', 'bea'],
  }
  const founding: SocialEntry = {
    day: 2,
    actorId: 'human',
    recipientId: 'human',
    kind: 'found-alliance',
    accepted: true,
    alliance: group,
  }
  const renamed: SocialEntry = {
    ...founding,
    day: 3,
    kind: 'alliance-update',
    allianceChange: 'rename',
    alliance: { ...group, name: "The Moon's alliance" },
  }
  const panel = (conversation: SocialEntry[]) => (
    <Bulgarian>
      <BetrayalsSocialPanel
        actorId="human"
        prospects={[
          { id: 'human', name: 'Kaia' },
          { id: 'dex', name: 'Декс' },
          { id: 'bea', name: 'Беа' },
        ]}
        resources={{ energy: 0, info: 0, influence: 0 }}
        conversation={conversation}
        energyRecharge={{
          notice:
            'Advertising privacy choices could not load. Check your connection and try again.',
          dailyLimit: false,
          pending: false,
          watch: vi.fn(),
        }}
        onClose={vi.fn()}
        onMove={vi.fn()}
      />
    </Bulgarian>
  )
  const { rerender } = render(panel([founding]))
  const alliances = within(screen.getByRole('region', { name: 'Твоите съюзи' }))
  fireEvent.click(alliances.getByRole('button', { name: 'Съюзът на Kaia' }))
  expect(screen.getByRole('heading', { name: 'Съюзът на Kaia' })).toBeVisible()
  expect(screen.getByText(/Настройките за поверителност на рекламите не се заредиха/)).toBeVisible()
  rerender(panel([founding, renamed]))
  expect(alliances.getByRole('button', { name: "The Moon's alliance" })).toBeVisible()
  expect(screen.getByRole('heading', { name: "The Moon's alliance" })).toBeVisible()
})
