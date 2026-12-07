import { fireEvent, render, screen, within, act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PropsWithChildren } from 'react'
import GridOfLuck from '../../src/components/GridOfLuck/GridOfLuck'
import { simulateBoardOutcome } from '../../src/betrayals/challengeBoardScores'
import { createInitialState } from '../../src/components/GridOfLuck/gridOfLuckLogic'
import { I18nContext, useI18n } from '../../src/i18n/I18nContext'

function BulgarianLocale({ children }: PropsWithChildren) {
  const fallback = useI18n()
  return (
    <I18nContext.Provider value={{ ...fallback, language: 'bg-BG' }}>
      {children}
    </I18nContext.Provider>
  )
}

describe('GridOfLuck component', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('finishes a new-season board with the same scores and placement order as the seeded season simulation', () => {
    const seed = 42
    const players = Array.from({ length: 5 }, (_, i) => ({
      id: 'p' + i,
      name: 'Guest ' + i,
      isHuman: false,
      precomputedScore: 80 - i,
      previousPR: null,
      competitionProfile: {
        physical: 0.5,
        mental: 0.5,
        precision: 0.5,
        nerve: 0.5,
        consistency: 0.5,
        clutch: 0.5,
        chokeRisk: 0.5,
        luck: 0.5,
      },
    }))
    const expected = simulateBoardOutcome('gridOfLuck', players, seed)!
    const onFinish = vi.fn()
    render(
      <GridOfLuck
        betrayalsPrizeRulesVersion={2}
        participants={players}
        seed={seed}
        onFinish={onFinish}
      />
    )
    fireEvent.click(screen.getByRole('checkbox'))
    for (
      let step = 0;
      step < 100 && !screen.queryByRole('button', { name: 'Continue', exact: true });
      step++
    ) {
      act(() => vi.advanceTimersByTime(3500))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Continue', exact: true }))
    expect(onFinish).toHaveBeenCalledWith(
      expect.any(Number),
      undefined,
      expect.objectContaining({
        rawResults: expected.rawResults,
        authoritativeRankedIds: expected.rankedIds,
      })
    )
  })

  it('stages the box reveal before showing the compact ritual update and continue CTA', () => {
    render(
      <GridOfLuck
        participants={[
          { id: 'human', name: 'You', isHuman: true, precomputedScore: 88, previousPR: 88 },
          { id: 'p2', name: 'Nyx', isHuman: false, precomputedScore: 80, previousPR: 80 },
          { id: 'p3', name: 'Vex', isHuman: false, precomputedScore: 72, previousPR: 72 },
          { id: 'p4', name: 'Mara', isHuman: false, precomputedScore: 68, previousPR: 68 },
          { id: 'p5', name: 'Orion', isHuman: false, precomputedScore: 61, previousPR: 61 },
          { id: 'p6', name: 'Sable', isHuman: false, precomputedScore: 54, previousPR: 54 },
        ]}
        seed={42}
        onFinish={() => {}}
      />
    )

    const boxes = screen.getAllByTestId('grid-of-luck-box')
    expect(boxes).toHaveLength(20)
    expect(boxes[0]).toHaveTextContent('Sealed')
    expect(screen.queryByText('Grid of Luck')).toBeNull()
    expect(screen.getByText('Mystic Chamber')).toBeTruthy()
    expect(screen.getByTestId('grid-of-luck-event-card')).toHaveTextContent(
      /Current turn|Your turn/i
    )
    expect(screen.getByText('Choose a sealed box to start your turn.')).toBeVisible()
    expect(screen.queryByText(/^Active$/i)).toBeNull()
    expect(screen.queryByText(/^Alive$/i)).toBeNull()
    expect(screen.queryByText(/No active effects/i)).toBeNull()
    expect(screen.getByRole('button', { name: /You 500 LP No active effects/i })).toBeTruthy()

    fireEvent.click(boxes[10])

    const eventCard = screen.getByTestId('grid-of-luck-event-card')
    expect(eventCard).toHaveTextContent(/choice locked/i)
    expect(eventCard).toHaveTextContent(/you reach for box 11/i)
    expect(eventCard).toHaveTextContent(/hidden boon/i)
    expect(screen.queryByRole('button', { name: /continue ritual/i })).toBeNull()

    act(() => {
      vi.advanceTimersByTime(749)
    })
    expect(eventCard).toHaveTextContent(/choice locked/i)
    act(() => vi.advanceTimersByTime(1))

    expect(eventCard).toHaveTextContent(/seal opening/i)
    expect(eventCard).toHaveTextContent(/box 11 opens and reveals/i)

    act(() => {
      vi.advanceTimersByTime(1050)
    })

    expect(boxes[10]).not.toHaveTextContent('Sealed')
    const resolvedEventCard = screen.getByTestId('grid-of-luck-event-card')
    expect(resolvedEventCard).not.toHaveTextContent(/turn resolved/i)
    expect(resolvedEventCard).not.toHaveTextContent(/effect resolved/i)
    expect(resolvedEventCard).not.toHaveTextContent(/^up next$/i)
    expect(resolvedEventCard).toHaveTextContent(/\+\d+ lp/i)
    expect(resolvedEventCard).not.toHaveTextContent(/worth \+\d+ lp/i)
    expect(resolvedEventCard).toHaveTextContent(/You uncover a hidden bonus\./i)
    expect(resolvedEventCard).toHaveTextContent(/next:/i)
    expect(screen.getByText('Read what changed, then continue to the next guest.')).toBeVisible()
    expect(screen.getByRole('button', { name: /continue ritual/i })).toBeTruthy()
    const feed = screen.getByTestId('grid-of-luck-ritual-feed')
    feed.setAttribute('open', '')
    const ritualFeed = within(feed)
    expect(ritualFeed.getAllByRole('listitem')).toHaveLength(2)
    expect(ritualFeed.getAllByRole('listitem')[0]).toHaveTextContent(/You uncover a hidden bonus/i)
    expect(ritualFeed.getAllByRole('listitem')[1]).toHaveTextContent(/The chamber awakens/i)
    fireEvent.click(screen.getByRole('button', { name: /continue ritual/i }))
    expect(screen.queryByText('First turn')).not.toBeInTheDocument()
  }, 10_000)

  it('localizes the visible ritual, reveal and event history in Bulgarian', () => {
    render(<GridOfLuck seed={42} />, { wrapper: BulgarianLocale })
    const card = screen.getByTestId('grid-of-luck-event-card')
    const ritualFeed = screen.getByTestId('grid-of-luck-ritual-feed')
    ritualFeed.setAttribute('open', '')
    const feed = within(ritualFeed)
    expect(card).toHaveTextContent('Избери кутия, за да започне ритуалът.')

    fireEvent.click(screen.getAllByTestId('grid-of-luck-box')[10])
    act(() => vi.advanceTimersByTime(750))
    expect(card).toHaveTextContent('Кутия 11 се отваря и разкрива „Скрит бонус“.')

    act(() => vi.advanceTimersByTime(1050))
    expect(card).toHaveTextContent('Откриваш скрит бонус.')
    expect(feed.getAllByRole('listitem')[0]).toHaveTextContent('Откриваш скрит бонус.')
    expect(card).toHaveTextContent(/Следва: Nyx · \d+ точки/)
    expect(screen.getByRole('button', { name: 'Продължи ритуала' })).toBeEnabled()
  })

  it('keeps the human player card first even when another player acts first', () => {
    render(
      <GridOfLuck
        participants={[
          { id: 'human', name: 'You', isHuman: true, precomputedScore: 40, previousPR: 40 },
          { id: 'p2', name: 'Nyx', isHuman: false, precomputedScore: 90, previousPR: 90 },
          { id: 'p3', name: 'Vex', isHuman: false, precomputedScore: 80, previousPR: 80 },
        ]}
        seed={11}
        onFinish={() => {}}
      />
    )

    const playerCards = screen.getAllByTestId('grid-of-luck-player-card')
    expect(playerCards[0]).toHaveAccessibleName(/you 500 lp/i)
    expect(playerCards[1]).toHaveAccessibleName(/nyx 500 lp/i)
    expect(playerCards[2]).toHaveAccessibleName(/vex 500 lp/i)
  })

  it('auto-advances a rival result and then waits at the human box choice', () => {
    render(
      <GridOfLuck
        participants={[
          { id: 'human', name: 'You', isHuman: true, precomputedScore: 70, previousPR: null },
          { id: 'p2', name: 'Nyx', isHuman: false, precomputedScore: 90, previousPR: null },
        ]}
        seed={42}
      />
    )

    fireEvent.click(screen.getByRole('checkbox', { name: 'Auto-advance rivals' }))
    const eventCard = screen.getByTestId('grid-of-luck-event-card')
    const boxes = screen.getAllByTestId('grid-of-luck-box')
    expect(boxes.every((box) => box.hasAttribute('disabled'))).toBe(true)
    act(() => vi.advanceTimersByTime(1500))
    act(() => vi.advanceTimersByTime(1800))
    expect(screen.getByRole('button', { name: 'Continue now' })).toBeVisible()
    act(() => vi.advanceTimersByTime(2399))
    expect(screen.getByRole('button', { name: 'Continue now' })).toBeVisible()
    act(() => vi.advanceTimersByTime(1))
    expect(eventCard).toHaveTextContent('Your turn')
    expect(boxes.some((box) => !box.hasAttribute('disabled'))).toBe(true)
    act(() => vi.advanceTimersByTime(10000))
    expect(eventCard).toHaveTextContent('Your turn')
    expect(boxes.filter((box) => box.classList.contains('is-opened'))).toHaveLength(1)
  })

  it('waits for the human target and result confirmation with auto-advance enabled', () => {
    const participants = [
      { id: 'human', name: 'You', isHuman: true, precomputedScore: 90 },
      { id: 'p2', name: 'Nyx', isHuman: false, precomputedScore: 70 },
    ]
    const initial = createInitialState(
      participants.map((participant) => ({ ...participant, avatar: '' })),
      42
    )
    const targetBox = initial.gridBoxes.find((box) => box.type === 'steal150')!
    render(
      <GridOfLuck
        participants={participants.map((participant) => ({ ...participant, previousPR: null }))}
        seed={42}
      />
    )

    fireEvent.click(screen.getByRole('checkbox', { name: 'Auto-advance rivals' }))
    fireEvent.click(screen.getAllByTestId('grid-of-luck-box')[targetBox.id])
    act(() => vi.advanceTimersByTime(1800))
    const target = screen.getByRole('button', { name: /Nyx 500 LP/ })
    expect(target).toBeEnabled()
    expect(
      screen.getByText('Tap a highlighted player to choose who gets the effect.')
    ).toBeVisible()
    act(() => vi.advanceTimersByTime(10000))
    expect(target).toBeEnabled()
    fireEvent.click(target)
    act(() => vi.advanceTimersByTime(10000))
    expect(screen.getByTestId('grid-of-luck-event-card')).toHaveTextContent('You steal 150 LP')
    expect(screen.getByRole('button', { name: 'Continue Ritual' })).toBeEnabled()
  })

  it('prefers the lighter local WebP avatar candidates for named houseguests', () => {
    render(
      <GridOfLuck
        participants={[
          { id: 'user', name: 'You', isHuman: true, precomputedScore: 88, previousPR: 88 },
          { id: 'kian', name: 'Kian', isHuman: false, precomputedScore: 80, previousPR: 80 },
          { id: 'aria', name: 'Aria', isHuman: false, precomputedScore: 72, previousPR: 72 },
        ]}
        seed={7}
        onFinish={() => {}}
      />
    )

    expect(screen.getByAltText('Kian').getAttribute('src')).toContain(
      'assets/skins/backup-grey-lux/Kian_avatar.webp'
    )
    expect(screen.getByAltText('Aria').getAttribute('src')).toContain(
      'assets/skins/backup-grey-lux/Aria_avatar.webp'
    )
  })
})
