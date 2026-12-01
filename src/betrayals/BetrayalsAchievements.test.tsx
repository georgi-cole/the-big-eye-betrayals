import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { BetrayalsAchievements } from './BetrayalsAchievements'
import { buildCastleBadgeCase } from './castleBadges'

it('counts recorded Betrayals milestones across seasons without counting the same reward twice', () => {
  const victory = 'betrayals:latest:reward:season-winner'
  render(
    <BetrayalsAchievements
      milestones={{
        runId: 'latest',
        dayReached: 9,
        won: true,
        rewards: [
          {
            id: victory,
            code: 'season-winner',
            day: 9,
            ordinal: 1,
            amount: 10_000,
            label: 'Victory',
          },
        ],
      }}
      wallet={{
        balance: 0,
        claimRewards: vi.fn(),
        spend: vi.fn(),
        recordedTransactionIds: [
          victory,
          'betrayals:earlier:reward:season-winner',
          'betrayals:earlier:reward:day:1:survived-night:1',
          'betrayals:earlier:reward:day:2:immunity-win:1',
          'betrayals:earlier:night-shield:2',
          'original:season-winner',
        ],
      }}
    />
  )
  expect(screen.getByText('Season victories').parentElement?.querySelector('dd')).toHaveTextContent(
    '2'
  )
  expect(screen.getByText('Nights survived').parentElement?.querySelector('dd')).toHaveTextContent(
    '1'
  )
  expect(screen.getByText('Immunity wins').parentElement?.querySelector('dd')).toHaveTextContent(
    '1'
  )
  expect(screen.getByText('Castle champion').closest('li')).toHaveTextContent('Earned')
  expect(screen.getByText('Night Shield').closest('li')).toHaveTextContent('Locked')
})

it('presents five groups of six with arrow controls and follows horizontal swipes', () => {
  const { container } = render(<BetrayalsAchievements />)
  const badges = within(screen.getByRole('region', { name: 'Castle badges' }))
  const viewport = container.querySelector<HTMLDivElement>('.betrayals-honors__badge-viewport')!
  Object.defineProperties(viewport, {
    clientWidth: { value: 300 },
    scrollTo: {
      value: ({ left }: ScrollToOptions) => {
        viewport.scrollLeft = left ?? 0
        fireEvent.scroll(viewport)
      },
    },
  })

  const next = badges.getByRole('button', { name: 'Next badge group' })
  const previous = badges.getByRole('button', { name: 'Previous badge group' })
  expect(badges.getByText('0 of 30 earned')).toBeVisible()
  expect(badges.getByRole('list').children).toHaveLength(6)
  expect(previous).toBeDisabled()
  fireEvent.click(next)
  expect(badges.getByText('Castle regular')).toBeVisible()
  expect(within(badges.getByRole('list')).getAllByRole('listitem')).toHaveLength(6)

  viewport.scrollLeft = 1200
  fireEvent.scroll(viewport)
  expect(badges.getByText('Castle legend')).toBeVisible()
  expect(within(badges.getByRole('list')).getByText('Sovereign')).toBeVisible()
  expect(next).toBeDisabled()
  fireEvent.click(previous)
  expect(badges.getByText('Castle elite')).toBeVisible()
})

it('uses distinct saved seasons for difficult feats', () => {
  const seasonReceipt = (season: string, reward: string) => `betrayals:${season}:reward:${reward}`
  const immunities = (season: string, count: number) =>
    Array.from({ length: count }, (_, index) =>
      seasonReceipt(season, `day:${index + 1}:immunity-win:1`)
    )
  const successfulSeason = [
    seasonReceipt('first', 'season-winner'),
    seasonReceipt('first', 'day:10:final-challenge-win:1'),
    ...immunities('first', 4),
  ]
  const receipts = [
    ...successfulSeason,
    ...successfulSeason,
    seasonReceipt('second', 'season-winner'),
    ...immunities('second', 4),
    seasonReceipt('third', 'day:10:final-challenge-win:1'),
  ]
  const wallet = { balance: 0, claimRewards: vi.fn(), spend: vi.fn() }
  const progress = (receipts: string[], id: string) =>
    buildCastleBadgeCase(undefined, { ...wallet, recordedTransactionIds: receipts })
      .groups.flatMap((group) => group.badges)
      .find((badge) => badge.id === id)?.progress

  expect(progress(receipts, 'sovereign')).toBe(1)
  expect(progress(receipts, 'three-crowns')).toBe(4)
  expect(progress(receipts, 'crown-regent')).toBe(8)
  expect(
    progress([...receipts, seasonReceipt('second', 'day:10:final-challenge-win:1')], 'sovereign')
  ).toBe(2)
})
