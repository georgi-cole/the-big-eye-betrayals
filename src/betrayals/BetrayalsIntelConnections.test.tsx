import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { BetrayalsIntelConnections } from './BetrayalsIntelConnections'
import type { IntelConnection } from './intelConnections'

const pressure: IntelConnection = {
  id: 'public-pressure-day-2',
  day: 2,
  kind: 'public-pressure',
  guestIds: ['echo', 'dex'],
  ballots: [
    { voterId: 'echo', targetId: 'human' },
    { voterId: 'dex', targetId: 'human' },
  ],
}

const names: Record<string, string> = { echo: 'Echo', dex: 'Dex', human: 'you' }
const name = (id: string) => names[id] ?? id

it('uses the same revealed ballots in the two versions of the public pressure card', () => {
  const view = render(
    <BetrayalsIntelConnections
      connections={[pressure]}
      coverFocus={false}
      accounts={[]}
      name={name}
    />
  )
  expect(screen.getByText('Your name at the Round Table')).toBeVisible()
  expect(screen.getByText(/Ask a voter/)).toBeVisible()
  fireEvent.click(screen.getByText('Review sources'))
  const sources = within(screen.getByRole('region', { name: 'Round Table ballots' }))
  expect(sources.getByText('Echo voted for you.')).toBeVisible()
  expect(sources.getByText('Dex voted for you.')).toBeVisible()

  view.rerender(
    <BetrayalsIntelConnections connections={[pressure]} coverFocus accounts={[]} name={name} />
  )
  expect(screen.getByText('Public attention on you')).toBeVisible()
  expect(screen.getByText(/Review what you said in public/)).toBeVisible()
  expect(sources.getByText('Echo voted for you.')).toBeVisible()
})

it('only offers the existing investigation action when the phase permits it', () => {
  const act = vi.fn()
  const source: IntelConnection = {
    id: 'source',
    day: 2,
    kind: 'unconfirmed-source',
    guestId: 'echo',
    guestIds: ['echo'],
    followUp: { kind: 'source', reportId: 'intel:1' },
  }
  const component = (open: boolean) => (
    <BetrayalsIntelConnections
      connections={[source]}
      coverFocus={false}
      accounts={[]}
      name={name}
      investigation={{ act, reason: () => undefined, open }}
    />
  )
  const view = render(component(false))
  fireEvent.click(screen.getByText('Review sources'))
  expect(screen.queryByRole('button', { name: /Trace the source/ })).toBeNull()

  view.rerender(component(true))
  fireEvent.click(screen.getByRole('button', { name: /Trace the source/ }))
  expect(act).toHaveBeenCalledExactlyOnceWith({ kind: 'source', reportId: 'intel:1' })
})
