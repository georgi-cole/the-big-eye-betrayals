import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import houseguestGridStyles from '../components/HouseguestGrid/HouseguestGrid.module.css'
import { BETRAYALS_AI_POOL } from './cast'
import { rememberHumanConclave } from './night'
import { restoreRun, saveRun } from './persistence'
import { Roster } from './Roster'
import { startRun, viewFor } from './run'
import type { Run } from './run'

describe('Betrayals roster', () => {
  it('opens a guest profile in browse mode and keeps target selection available', () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'profile', roleSeed: 81, publicSeed: 45 }
    )
    const [human, guest] = run.seats
    const props = { view: viewFor(run, human.id), humanId: human.id, onSelect: vi.fn() }
    const onOpenProfile = vi.fn()
    const roster = render(<Roster {...props} onOpenProfile={onOpenProfile} />)

    const avatar = screen.getByRole('button', { name: guest.name })
    expect(avatar).toHaveAttribute('aria-haspopup', 'dialog')
    fireEvent.click(avatar)
    expect(onOpenProfile).toHaveBeenCalledWith(guest.id)
    expect(props.onSelect).not.toHaveBeenCalled()

    roster.rerender(<Roster {...props} onOpenProfile={onOpenProfile} selectableIds={[guest.id]} />)
    expect(avatar).not.toHaveAttribute('aria-haspopup')
    fireEvent.click(avatar)
    expect(props.onSelect).toHaveBeenCalledWith(guest.id)
    expect(onOpenProfile).toHaveBeenCalledTimes(1)
  })

  it('only badges the Betrayers the player has met at the Conclave', () => {
    const opening = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test', roleSeed: 81, publicSeed: 45 }
    )
    const [human, teammate, recruit, loyal, otherTeammate] = opening.seats
    const night: Run = {
      ...opening,
      phase: 'night',
      private: { ...opening.private, betrayers: [human.id, teammate.id, otherTeammate.id] },
    }
    const roster = render(
      <Roster view={viewFor(night, human.id)} humanId={human.id} onSelect={vi.fn()} />
    )
    expect(roster.container.querySelector('[data-private-betrayer]')).toBeNull()

    const met = rememberHumanConclave(night)
    saveRun(localStorage, 'conclave-roster-test', met)
    const restored = restoreRun(localStorage, 'conclave-roster-test')
    expect(restored).toMatchObject({
      status: 'ready',
      run: { private: { humanConclaveGuestIds: [human.id, teammate.id, otherTeammate.id] } },
    })
    const later: Run = {
      ...met,
      day: 2,
      phase: 'social',
      private: { ...met.private, betrayers: [...met.private.betrayers, recruit.id] },
    }
    roster.rerender(
      <Roster view={viewFor(later, human.id)} humanId={human.id} onSelect={vi.fn()} />
    )
    const teammateSeat = screen.getByRole('button', { name: teammate.name + ', Betrayer' })
    expect(teammateSeat.querySelector('[data-private-betrayer]')).toBeInTheDocument()
    expect(teammateSeat).not.toHaveAttribute('data-role')
    expect(screen.getByRole('button', { name: recruit.name })).toBeInTheDocument()
    expect(viewFor(later, loyal.id).knownConclaveBetrayerIds).toEqual([])
    expect(viewFor(later, null).knownConclaveBetrayerIds).toEqual([])
    expect(
      viewFor(rememberHumanConclave({ ...later, phase: 'night' }), human.id)
        .knownConclaveBetrayerIds
    ).toContain(recruit.id)
  })

  it('keeps hoods secret from a concealed Secret Betrayer', () => {
    const opening = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off', castleRoles: true },
      { id: 'test', roleSeed: 81, publicSeed: 45, previewCastleRole: 'secret-betrayer' }
    )
    const night: Run = { ...opening, phase: 'night' }
    expect(rememberHumanConclave(night)).toBe(night)
    expect(viewFor(night, night.humanId).knownConclaveBetrayerIds).toEqual([])
  })

  it('fits the canonical cast into 25 seats and displays a Night Shield privately', () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test', roleSeed: 81, publicSeed: 45 }
    )
    const recipient = run.seats[1]
    const roundTable: Run = {
      ...run,
      phase: 'round-table',
      immunityId: run.seats[2].id,
      private: { ...run.private, nightShieldIds: [run.humanId, recipient.id] },
    }
    const onSelect = vi.fn()
    const roster = render(
      <Roster view={viewFor(roundTable, run.humanId)} humanId={run.humanId} onSelect={onSelect} />
    )
    const grid = screen.getByRole('list', { name: 'Contestant roster' })
    expect(within(grid).getAllByRole('button')).toHaveLength(25)
    const humanSeat = within(grid).getByRole('button', { name: 'Georgi, Night Shield' })
    expect(within(humanSeat).getByText('Georgi')).toHaveClass(houseguestGridStyles.nameOverlay)
    expect(within(grid).getByRole('button', { name: recipient.name })).toBeInTheDocument()
    expect(within(grid).getByRole('button', { name: /Full Immunity/ })).toBeInTheDocument()
    roster.rerender(
      <Roster view={viewFor(roundTable, null)} humanId={run.humanId} onSelect={onSelect} />
    )
    expect(within(grid).queryByRole('button', { name: /Night Shield/ })).toBeNull()
  })

  it('keeps both tied badges but highlights only eligible targets on the open runoff ballot', () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'runoff-markers', roleSeed: 81, publicSeed: 45 }
    )
    const [human, rival] = run.seats
    const runoffIds = [human.id, rival.id]
    const props = { view: viewFor(run, human.id), humanId: human.id, runoffIds, onSelect: vi.fn() }
    const roster = render(<Roster {...props} selectableIds={[]} />)
    const player = screen.getByRole('button', { name: 'Georgi, Tied in the runoff' })
    const nominee = screen.getByRole('button', { name: rival.name + ', Tied in the runoff' })
    expect(player).toHaveAttribute('data-runoff', 'tied')
    expect(nominee).toHaveAttribute('data-runoff', 'tied')

    roster.rerender(<Roster {...props} selectableIds={[rival.id]} />)
    expect(player).toHaveAttribute('data-runoff', 'other')
    expect(player).toHaveAttribute('aria-disabled', 'true')
    expect(within(player).getByText('Tied')).toBeVisible()
    expect(nominee).toHaveAttribute('data-runoff', 'tied')
    expect(nominee).not.toHaveAttribute('aria-disabled')
  })

  it('keeps eliminated seats in place and only names a role once revealed', () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test', roleSeed: 81, publicSeed: 45 }
    )
    const [, nightExit, blindBanishment, revealedBanishment] = run.seats
    const onSelect = vi.fn()
    const roster = render(
      <Roster view={viewFor(run, run.humanId)} humanId={run.humanId} onSelect={onSelect} />
    )
    const grid = within(screen.getByRole('list', { name: 'Contestant roster' }))
    const original = grid.getAllByRole('button')
    const exits: Record<string, Run['seats'][number]['exit']> = {
      [nightExit.id]: { cause: 'night', day: 1 },
      [blindBanishment.id]: { cause: 'banished', day: 2 },
      [revealedBanishment.id]: { cause: 'banished', day: 3, revealedRole: 'loyal' },
    }
    const after = { ...run, seats: run.seats.map((seat) => ({ ...seat, exit: exits[seat.id] })) }
    roster.rerender(
      <Roster view={viewFor(after, run.humanId)} humanId={run.humanId} onSelect={onSelect} />
    )

    const updated = grid.getAllByRole('button')
    expect(updated).toHaveLength(25)
    updated.forEach((button, index) => expect(button).toBe(original[index]))
    expect(updated[1]).toHaveAccessibleName(`${nightExit.name}, Eliminated at Night`)
    expect(updated[2]).toHaveAccessibleName(`${blindBanishment.name}, Banished`)
    expect(updated[3]).toHaveAccessibleName(`${revealedBanishment.name}, Banished, Loyal`)
    expect(updated[2]).not.toHaveAttribute('data-role')
    expect(updated[3]).toHaveAttribute('data-role', 'loyal')

    fireEvent.click(updated[2])
    expect(onSelect).toHaveBeenCalledWith(blindBanishment.id)
    onSelect.mockClear()
    roster.rerender(
      <Roster
        view={viewFor(after, run.humanId)}
        humanId={run.humanId}
        onSelect={onSelect}
        selectableIds={[run.humanId]}
      />
    )
    expect(updated[2]).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(updated[2])
    expect(onSelect).not.toHaveBeenCalled()
  })
})
