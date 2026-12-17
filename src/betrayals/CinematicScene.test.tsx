import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nContext } from '../i18n/I18nContext'
import { translate } from '../i18n/messages'
import { BETRAYALS_PORTRAITS, getBetrayalsPortrait } from './betrayalsAppearance'
import { ConclaveDiscussion } from './BetrayalsConclave'
import { BETRAYALS_AI_POOL } from './cast'
import { BriefRosterExit, CinematicScene } from './CinematicScene'
import { betrayalRevealCut } from './betrayalRevealDirection'
import { conclaveOpeningBeats, conclaveRevealed, conclaveTableHold } from './conclaveDirection'
import { HotelBedroom } from './HotelBedroom'
import { cinematicFor, dawnBroadcast, presentationAfter } from './presentation'
import { startRun, viewFor } from './run'

vi.mock('./BanishmentExitFilm', () => ({
  BanishmentExitFilm: ({
    castId,
    onStart,
    onComplete,
  }: {
    castId: string
    onStart: () => void
    onComplete: () => void
  }) => (
    <>
      <button type="button" onClick={onStart}>
        Start shared exit
      </button>
      <button type="button" data-cast={castId} onClick={onComplete}>
        Finish shared exit
      </button>
    </>
  ),
}))

const known = { id: 'ash', name: 'Ash', portrait: '/assets/skins/Ash_avatar.webp' }
const hidden = { id: 'alien', name: 'Hidden identity', portrait: '/hidden.webp', concealed: true }
const wingRevealId = [
  'wing-exit-0',
  'wing-exit-1',
  'wing-exit-2',
  'wing-exit-3',
  'wing-exit-4',
].find((id) => betrayalRevealCut(id) === 'wings')!
const hoodRevealId = [
  'hood-exit-0',
  'hood-exit-1',
  'hood-exit-2',
  'hood-exit-3',
  'hood-exit-4',
].find((id) => betrayalRevealCut(id) === 'hood')!

describe('Betrayals cinematic scenes', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('uses the canonical Kian artwork in the Round Table composition', () => {
    const kian = BETRAYALS_AI_POOL.find(({ id }) => id === 'kian')!
    const { container } = render(
      <CinematicScene
        scene={{ id: 'kian-table', kind: 'round-table', cast: [known, kian] }}
        onComplete={vi.fn()}
      />
    )
    const seat = container.querySelector('.round-table-shot__figure[data-guest="kian"]')
    expect(seat).toHaveAttribute('data-cutout-crop', 'bust')
    expect(seat?.querySelector('img')).toHaveAttribute(
      'src',
      expect.stringContaining('/ceremonies/characters/kian/ceremony-front.webp')
    )
  })

  it.each([true, false])('shows the recruiter an in-person response (accepted: %s)', (accepted) => {
    vi.useFakeTimers()
    const { container } = render(
      <CinematicScene
        scene={{
          id: 'answered-ultimatum',
          kind: 'recruitment-answer',
          subject: known,
          recruitment: {
            kind: 'ultimatum',
            showDelivery: true,
            recruiter: { ...known, id: 'ivy', name: 'Ivy' },
            accepted,
            continueTonight: accepted,
          },
        }}
        onComplete={vi.fn()}
      />
    )
    expect(screen.getByRole('heading', { name: 'The guest wing' })).toBeVisible()
    act(() => vi.advanceTimersByTime(2200))
    act(() => vi.advanceTimersByTime(2450))
    act(() => vi.advanceTimersByTime(2650))
    expect(screen.getByText('Join me or leave the castle at dawn.')).toBeVisible()
    act(() => vi.advanceTimersByTime(1600))
    expect(container.querySelector('[data-answering="true"] img')).toHaveAttribute(
      'src',
      expect.stringContaining('/hotel-chair.webp')
    )
    expect(screen.getByText(accepted ? 'I will join you.' : 'I will stay Loyal.')).toBeVisible()
    act(() => vi.advanceTimersByTime(2300))
    expect(
      screen.getByRole('heading', {
        name: accepted ? 'The ultimatum was accepted' : 'The ultimatum was refused',
      })
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeVisible()
  })

  it('localizes the night verdict and controls while keeping the guest name intact', () => {
    render(
      <I18nContext.Provider
        value={{
          preference: 'bg-BG',
          language: 'bg-BG',
          systemLanguage: 'bg-BG',
          t: (key, params) => translate('bg-BG', key, params),
          formatNumber: (value) => value.toLocaleString('bg-BG'),
          formatDate: (value) => new Date(value).toLocaleDateString('bg-BG'),
        }}
      >
        <CinematicScene
          scene={{ id: 'bg-verdict', kind: 'death-letter', subject: known }}
          onComplete={vi.fn()}
          reducedMotion
        />
      </I18nContext.Provider>
    )
    expect(screen.getByText('Убийство')).toBeVisible()
    expect(screen.getByText(known.name)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Продължи' })).toBeVisible()
  })

  it('reveals only known conclave participants and advances after the closing shot', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const { container } = render(
      <CinematicScene
        scene={{
          id: 'conclave',
          kind: 'conclave-arrival',
          conclaveOpening: true,
          cast: [known, hidden],
        }}
        onComplete={onComplete}
      />
    )
    expect(screen.queryByText(known.name)).not.toBeInTheDocument()
    const camera = container.querySelector('.conclave-film')
    expect(camera).toHaveAttribute('data-frame', 'corridor')
    act(() => vi.advanceTimersByTime(1700))
    expect(camera).toHaveAttribute('data-frame', 'latch')
    act(() => vi.advanceTimersByTime(1020))
    expect(camera).toHaveAttribute('data-frame', 'entry')
    act(() => vi.advanceTimersByTime(2600))
    expect(camera).toHaveAttribute('data-frame', 'table')
    act(() => vi.advanceTimersByTime(1850))
    expect(camera).toHaveAttribute('data-frame', 'hood')
    expect(screen.queryByText(known.name)).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(2150))
    expect(screen.getByText(known.name)).toBeInTheDocument()
    expect(camera).toHaveAttribute('data-frame', 'portrait')
    expect(camera).toHaveAttribute('data-focus', known.id)
    expect(screen.queryByText(hidden.name)).not.toBeInTheDocument()
    expect(container.querySelector(`[src="${hidden.portrait}"]`)).not.toBeInTheDocument()
    expect(onComplete).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(2550))
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    act(() => vi.advanceTimersByTime(conclaveTableHold - 1))
    expect(onComplete).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('played')
  })

  it('uncovers the known guests one at a time while preserving hidden identities', () => {
    const player = { id: 'human', name: 'Player', human: true }
    const second = { id: 'finn', name: 'Finn' }
    const cast = [known, hidden, player, second]
    const first = conclaveOpeningBeats(cast, true)
    const revealed = (frame: (typeof first)[number]) => [
      ...conclaveRevealed(cast, frame.visibleCount),
    ]
    expect(
      first
        .filter(({ frame }) => frame !== 'portrait')
        .slice(0, -1)
        .map(revealed)
    ).toEqual([[player.id], [player.id], [player.id], [player.id], [player.id]])
    expect(first.filter(({ frame }) => frame === 'portrait').map(revealed)).toEqual([
      [player.id, known.id],
      [player.id, known.id, second.id],
    ])
    expect(conclaveOpeningBeats(cast, false).map(revealed)).toEqual([
      [player.id, known.id, second.id],
      [player.id, known.id, second.id],
    ])
  })

  it('opens later conclaves with the current guests already unmasked', () => {
    vi.useFakeTimers()
    const { container } = render(
      <CinematicScene
        scene={{
          id: 'later-conclave',
          kind: 'conclave-arrival',
          conclaveOpening: false,
          cast: [known, { id: 'finn', name: 'Finn' }, { id: 'rune', name: 'Rune' }],
        }}
        onComplete={vi.fn()}
      />
    )
    expect(container.querySelector('[data-group="3"]')).toHaveAttribute('data-frame', 'table')
    act(() => vi.advanceTimersByTime(700))
    expect(screen.getByText('Ash · Finn · Rune')).toBeVisible()
  })

  it('keeps the discussion and ballot accessible after skipping the opening film', () => {
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.open = true
    })
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'conclave-ballot', roleSeed: 32, publicSeed: 12 }
    )
    const [, candidate, runoffCandidate] = run.seats
    const line = {
      speakerId: known.id,
      speakerName: known.name,
      portrait: known.portrait,
      argument: 'What about Finn?',
    }
    const props = {
      cast: [known],
      view: viewFor(run, run.humanId),
      vote: { targetIds: [candidate.id], proposals: [], discussion: [line] },
      step: 0,
      total: 1,
      onSelect: vi.fn(),
      onAdvance: vi.fn(),
      onBack: vi.fn(),
      onSkip: vi.fn(),
      onFinishFilm: vi.fn(),
    }
    const { container, rerender } = render(<ConclaveDiscussion {...props} opening="first" />)
    const openingSkip = screen.getByRole('button', { name: 'Skip cinematic' })
    expect(openingSkip).toHaveClass('cinematic-skip-button')
    expect(openingSkip.closest('header')).not.toBeNull()
    fireEvent.click(openingSkip)
    expect(props.onFinishFilm).toHaveBeenCalledWith('skipped')

    rerender(<ConclaveDiscussion {...props} line={line} subphase="Under the Hoods" />)
    expect(screen.queryByRole('heading', { name: 'Under the Hoods' })).not.toBeInTheDocument()
    expect(screen.getByText(line.argument)).toBeVisible()
    expect(container.querySelector('.conclave-film')).toHaveAttribute('data-focus', line.speakerId)
    expect(container.querySelector('.betrayals-conclave-dialog__caption img')).toHaveAttribute(
      'src',
      line.portrait
    )
    fireEvent.click(screen.getByRole('button', { name: 'Skip to ballot' }))
    expect(props.onSkip).toHaveBeenCalledOnce()

    rerender(<ConclaveDiscussion {...props} step={1} />)
    const back = screen.getByRole('button', { name: 'Back' })
    expect(back).toHaveClass('game-back-button')
    expect(back.closest('header')).not.toBeNull()
    fireEvent.click(back)
    expect(props.onBack).toHaveBeenCalledOnce()
    const lock = screen.getByRole('button', { name: 'Lock Night choice' })
    expect(lock).toBeDisabled()
    expect(within(lock.closest('footer')!).getAllByRole('button')).toEqual([lock])
    expect(screen.queryByRole('button', { name: 'Scroll portraits right' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose another guest' })).not.toBeInTheDocument()
    const painting = screen.getByRole('button', { name: candidate.name })
    expect(within(painting).getByText(candidate.name)).toHaveClass(
      'betrayals-ceremony-action--secondary'
    )
    expect(painting).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(painting)
    expect(props.onSelect).toHaveBeenLastCalledWith(candidate.id)
    rerender(<ConclaveDiscussion {...props} selectedId={candidate.id} step={1} />)
    expect(painting).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(painting)
    expect(props.onSelect).toHaveBeenLastCalledWith('')
    fireEvent.click(screen.getByRole('button', { name: 'Lock Night choice' }))
    expect(props.onAdvance).toHaveBeenCalledOnce()

    const runoff = { ...props.vote, targetIds: [runoffCandidate.id], runoff: runoffCandidate.name }
    rerender(<ConclaveDiscussion {...props} vote={runoff} selectedId={candidate.id} step={1} />)
    expect(screen.queryByRole('button', { name: candidate.name })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lock runoff vote' })).toBeDisabled()
    rerender(
      <ConclaveDiscussion {...props} vote={runoff} selectedId={runoffCandidate.id} step={1} />
    )
    expect(screen.getByRole('button', { name: runoffCandidate.name, pressed: true })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Lock runoff vote' })).toBeEnabled()

    rerender(<ConclaveDiscussion {...props} verdict="Finn was chosen." />)
    expect(screen.getByText('Finn was chosen.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(props.onFinishFilm).toHaveBeenLastCalledWith('played')
  })

  it('lets a Live Conclave open the ballot with cinematics off', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'live-conclave', roleSeed: 32, publicSeed: 12 }
    )
    const [, guest, candidate] = run.seats
    const line = { speakerId: guest.id, speakerName: guest.name, argument: 'What about Finn?' }
    const props = {
      cast: [guest],
      view: viewFor(run, run.humanId),
      vote: { targetIds: [candidate.id], proposals: [], discussion: [line] },
      showFilm: false,
      step: 0,
      total: 1,
      onSelect: vi.fn(),
      onAdvance: vi.fn(),
      onBack: vi.fn(),
      onSkip: vi.fn(),
      onFinishFilm: vi.fn(),
      liveRoom: {
        seasonId: run.id,
        day: run.day,
        room: 'conclave' as const,
        scope: 'conclave:1',
        locale: 'en' as const,
        speakers: [{ id: guest.id, name: guest.name, context: '' }],
        context: '',
      },
    }
    const { rerender } = render(<ConclaveDiscussion {...props} line={line} />)
    expect(screen.getByRole('region', { name: 'Live conversation' })).toBeVisible()
    fireEvent.click(await screen.findByRole('button', { name: 'Castle discussion' }))
    expect(screen.getByText(line.argument)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Live discussion' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open ballot' }))
    expect(props.onSkip).toHaveBeenCalledOnce()
    expect(props.onAdvance).not.toHaveBeenCalled()

    rerender(<ConclaveDiscussion {...props} step={1} />)
    expect(screen.queryByRole('region', { name: 'Live conversation' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lock Night choice' })).toBeDisabled()
  })

  it('queues every night’s conclave for active Betrayers and omits secret and banished identities', () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'conclave-replay', roleSeed: 32, publicSeed: 12 }
    )
    const [, ash, banished, hidden, loyal] = run.seats
    const before = {
      ...run,
      day: 2,
      phase: 'table-reveal' as const,
      private: {
        ...run.private,
        betrayers: [run.humanId, ash.id, hidden.id, banished.id],
        hiddenBetrayerIds: [hidden.id],
        humanConclaveGuestIds: [run.humanId, ash.id],
      },
    }
    const night = {
      ...before,
      phase: 'night' as const,
      seats: run.seats.map((seat) =>
        seat.id === banished.id ? { ...seat, exit: { cause: 'banished' as const, day: 2 } } : seat
      ),
    }
    expect(presentationAfter(before, night)).toEqual(['departure', 'nightfall', 'conclave-arrival'])
    expect(presentationAfter(before, night, false)).toEqual(['departure'])
    expect(
      presentationAfter({ ...before, humanId: loyal.id }, { ...night, humanId: loyal.id })
    ).toEqual(['departure', 'nightfall'])
    const scene = cinematicFor(night, 'conclave-arrival', night.humanId, '')
    expect(scene.conclaveOpening).toBe(false)
    expect(scene.cast?.filter(({ concealed }) => !concealed).map(({ id }) => id)).toEqual([
      night.humanId,
      ash.id,
    ])
    expect(scene.cast?.find(({ concealed }) => concealed)).toEqual({
      id: expect.stringMatching(/^hooded-/),
      name: 'Hooded guest',
      concealed: true,
      conclaveSeat: 3,
    })
    expect(cinematicFor(night, 'conclave-arrival', loyal.id, '').cast).toEqual([])
    expect(cinematicFor(night, 'conclave-arrival', banished.id, '').cast).toEqual([])
  })

  it('uses the same anonymous Conclave for a Loyal regardless of the number of Betrayers', () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'anonymous-conclave', roleSeed: 32, publicSeed: 12 }
    )
    const strangers = run.seats.slice(1, 5).map(({ id }) => id)
    const [, , , , , victim] = run.seats
    const night = {
      ...run,
      phase: 'night' as const,
      dayFlow: { day: 1, castleDay: true as const },
      private: { ...run.private, betrayers: strangers.slice(0, 3) },
    }
    const after = {
      ...night,
      phase: 'night-resolved' as const,
      private: { ...night.private, pendingNight: { targetId: victim.id, blocked: false } },
    }
    const larger = { ...after, private: { ...after.private, betrayers: strangers } }
    expect(presentationAfter(night, after)).toEqual(['conclave-shadow', 'death-letter'])
    expect(presentationAfter(night, after, false)).toEqual(['death-letter'])
    expect(cinematicFor(after, 'conclave-shadow', run.humanId, '')).toEqual(
      cinematicFor(larger, 'conclave-shadow', run.humanId, '')
    )
    expect(cinematicFor(after, 'conclave-shadow', run.humanId, '').cast).toBeUndefined()
    expect(cinematicFor(after, 'death-letter', run.humanId, '').subject?.id).toBe(victim.id)
    expect(
      presentationAfter(night, {
        ...after,
        private: { ...after.private, pendingNight: { targetId: victim.id, blocked: true } },
      })
    ).toEqual(['conclave-shadow'])
  })

  it('keeps a concealed shield recipient absent even when the animation is reduced', () => {
    const { container } = render(
      <CinematicScene
        scene={{ id: 'shield', kind: 'shield', subject: hidden, concealed: true }}
        reducedMotion
        onComplete={vi.fn()}
      />
    )
    expect(screen.getByRole('heading', { name: 'Full Immunity' })).toBeInTheDocument()
    expect(screen.queryByText(hidden.name)).not.toBeInTheDocument()
    expect(container.querySelector(`[src="${hidden.portrait}"]`)).not.toBeInTheDocument()
  })

  it('lights the surviving contestant seats and leaves the night victim dark', () => {
    render(
      <CinematicScene
        scene={{
          id: 'wake',
          kind: 'awakening',
          cast: [
            known,
            { id: 'finn', name: 'Finn' },
            { id: 'nova', name: 'Nova', portrait: '/assets/skins/Nova_avatar.webp' },
            { id: 'human', name: 'Player', portrait: '/custom-portrait.webp' },
          ],
          darkSeatId: 'finn',
        }}
        reducedMotion
        onComplete={vi.fn()}
      />
    )
    const roster = within(screen.getByRole('list', { name: 'Morning roll call' }))
    expect(roster.getByText('Ash').closest('li')).toHaveAttribute('data-awake', 'true')
    expect(
      roster.getByText('Ash').closest('li')?.querySelector('.betrayals-sleep-mask img')
    ).toHaveAttribute('src', expect.stringContaining('assets/betrayals/sleep-mask.webp'))
    const mask = (name: string) =>
      roster.getByText(name).closest('li')?.querySelector<HTMLElement>('.betrayals-sleep-mask')
    expect(mask('Ash')?.style.getPropertyValue('--sleep-eye-y')).toBe('0.33')
    expect(mask('Nova')?.style.getPropertyValue('--sleep-eye-y')).toBe('0.365')
    expect(mask('Player')).toHaveAttribute('data-symbolic', 'true')
    expect(roster.getByText('Finn').closest('li')).toHaveAttribute('data-awake', 'false')
    expect(
      roster.getByText('Finn').closest('li')?.querySelector('.betrayals-cine__dark-mark')
    ).toBeInTheDocument()
  })

  it.each(['elimination', 'death-letter'] as const)(
    'shows the murder verdict for %s with reduced motion',
    (kind) => {
      render(
        <CinematicScene
          scene={{ id: kind, kind, subject: known }}
          reducedMotion
          onComplete={vi.fn()}
        />
      )
      expect(screen.getByRole('img', { name: 'Murdered' })).toHaveAttribute(
        'src',
        expect.stringContaining('verdict-murdered.png')
      )
    }
  )

  it('turns the false Loyal reveal into a Betrayer verdict before the shared exit film', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const playEffect = vi.fn()
    const onDepartureWalkChange = vi.fn()
    const onDepartureBetrayalChange = vi.fn()
    const { container } = render(
      <CinematicScene
        scene={{
          id: wingRevealId,
          kind: 'departure',
          role: 'Betrayer',
          subject: {
            id: 'human',
            human: true,
            name: 'Georgi',
            portrait: '/assets/player_characters/character%2015/main.webp',
          },
        }}
        onComplete={onComplete}
        playEffect={playEffect}
        onDepartureWalkChange={onDepartureWalkChange}
        onDepartureBetrayalChange={onDepartureBetrayalChange}
      />
    )
    expect(container.querySelector('.betrayals-cine__reveal-actor img')).toHaveAttribute(
      'src',
      expect.stringContaining('character-15/ceremony-front.webp')
    )
    const dialog = screen.getByRole('dialog')
    expect(screen.getByText(/I stood with you at that table/)).toBeVisible()
    expect(dialog).not.toHaveAttribute('data-role-revealed')
    expect(playEffect).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(2199))
    expect(container.querySelector('.betrayals-cine__loyal-light')).toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(container.querySelector('.betrayals-cine__loyal-light img')).toBeInTheDocument()
    expect(dialog).not.toHaveAttribute('data-role-revealed')
    expect(playEffect).toHaveBeenCalledExactlyOnceWith('tv:betrayals_role_loyal', 0.82)
    expect(onDepartureBetrayalChange).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(2000))
    expect(dialog).toHaveAttribute('data-betrayal-turn', 'true')
    expect(container.querySelector('.betrayals-cine__thorn-halo')).toHaveAttribute(
      'src',
      expect.stringContaining('betrayer-thorn-halo.webp')
    )
    expect(playEffect).toHaveBeenCalledWith('tv:betrayals_role_betrayer', 0.82)
    expect(onDepartureBetrayalChange).toHaveBeenCalledExactlyOnceWith(wingRevealId)
    act(() => vi.advanceTimersByTime(630))
    expect(playEffect).toHaveBeenCalledWith('minigame:risk_wheel_666', 0.46)
    act(() => vi.advanceTimersByTime(800))
    expect(dialog).toHaveAttribute('data-role-revealed', 'betrayer')
    expect(screen.getByText('Betrayer', { exact: true })).toBeVisible()
    expect(screen.getByText(/never asked which side/)).toBeVisible()
    act(() => vi.advanceTimersByTime(3299))
    expect(container.querySelector('.betrayals-cine__reveal-actor img')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(1))
    const film = screen.getByRole('button', { name: 'Finish shared exit' })
    expect(film).toHaveAttribute('data-cast', 'character-15')
    expect(screen.getByRole('button', { name: 'Skip cinematic' })).toBeVisible()
    expect(onDepartureWalkChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Start shared exit' }))
    expect(onDepartureWalkChange).toHaveBeenCalledExactlyOnceWith(wingRevealId)
    fireEvent.click(film)
    expect(onDepartureWalkChange).toHaveBeenCalledExactlyOnceWith(wingRevealId)
    expect(screen.getByText('The Big Eye')).toBeInTheDocument()
    expect(container.querySelector('.banishment-ident__envelope')).toBeInTheDocument()
    expect(container.querySelector('.betrayals-cine__caption')).not.toBeInTheDocument()
    expect(screen.queryByText('Georgi')).not.toBeInTheDocument()
    expect(screen.queryByText('Banished')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(3350))
    expect(onDepartureWalkChange.mock.calls).toEqual([[wingRevealId], [undefined]])
    expect(onDepartureBetrayalChange.mock.calls).toEqual([[wingRevealId], [undefined]])
    expect(onComplete).toHaveBeenCalledWith('played')
  })

  it('misdirects with the red reveal, flashes the hood for 240 ms and returns to the guest', () => {
    vi.useFakeTimers()
    const playEffect = vi.fn()
    const onDepartureBetrayalChange = vi.fn()
    const onComplete = vi.fn()
    const { container } = render(
      <CinematicScene
        scene={{ id: hoodRevealId, kind: 'departure', role: 'Betrayer', subject: known }}
        playEffect={playEffect}
        onDepartureBetrayalChange={onDepartureBetrayalChange}
        onComplete={onComplete}
      />
    )
    const dialog = screen.getByRole('dialog')
    expect(screen.getByText(/looking in the wrong direction/)).toBeVisible()
    expect(container.querySelector('.betrayals-cine__loyal-light')).toBeNull()
    const guest = container.querySelector('.betrayals-cine__reveal-front')
    expect(guest).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(3450))
    expect(dialog).toHaveAttribute('data-betrayal-turn', 'true')
    expect(onDepartureBetrayalChange).toHaveBeenCalledExactlyOnceWith(hoodRevealId)
    expect(playEffect).toHaveBeenCalledExactlyOnceWith('tv:betrayals_role_betrayer', 0.82)
    act(() => vi.advanceTimersByTime(420))
    expect(dialog).toHaveAttribute('data-betrayal-hood', 'true')
    expect(container.querySelector('.betrayals-cine__betrayer-hood')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(239))
    expect(dialog).toHaveAttribute('data-betrayal-hood', 'true')
    act(() => vi.advanceTimersByTime(1))
    expect(dialog).not.toHaveAttribute('data-betrayal-hood')
    expect(container.querySelector('.betrayals-cine__reveal-front')).toBe(guest)
    expect(dialog).not.toHaveAttribute('data-role-revealed')
    act(() => vi.advanceTimersByTime(660))
    expect(screen.getByText(/Because I pointed you there/)).toBeVisible()
    expect(dialog).toHaveAttribute('data-role-revealed', 'betrayer')
    fireEvent.click(screen.getByRole('button', { name: 'Skip cinematic' }))
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('skipped')
    expect(onDepartureBetrayalChange.mock.calls).toEqual([[hoodRevealId], [undefined]])
  })

  it('stops the departure cue when the player skips the walk', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const onDepartureWalkChange = vi.fn()
    render(
      <CinematicScene
        scene={{ id: 'skip-walk', kind: 'departure', role: 'Loyal', subject: known }}
        onComplete={onComplete}
        onDepartureWalkChange={onDepartureWalkChange}
      />
    )
    act(() => vi.advanceTimersByTime(2100))
    act(() => vi.advanceTimersByTime(3100))
    fireEvent.click(screen.getByRole('button', { name: 'Start shared exit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Skip cinematic' }))
    expect(onDepartureWalkChange.mock.calls).toEqual([['skip-walk'], [undefined]])
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('skipped')
  })

  it('lights the Loyal reveal with wings and a separate sound cue', () => {
    vi.useFakeTimers()
    const playEffect = vi.fn()
    const { container } = render(
      <CinematicScene
        scene={{ id: 'loyal-exit', kind: 'departure', role: 'Loyal', subject: known }}
        playEffect={playEffect}
        onComplete={vi.fn()}
      />
    )
    expect(container.querySelector('.betrayals-cine__loyal-light')).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(2100))
    expect(container.querySelector('.betrayals-cine__loyal-wings')).toBeInTheDocument()
    expect(container.querySelector('.betrayals-cine__loyal-halo')).toBeInTheDocument()
    expect(playEffect).toHaveBeenCalledWith('tv:betrayals_role_loyal', 0.82)
    act(() => vi.advanceTimersByTime(3100))
    expect(container.querySelector('.betrayals-cine__loyal-light')).not.toBeInTheDocument()
  })

  it('uses only the neutral stinger for a compact sealed departure', () => {
    const playEffect = vi.fn()
    render(
      <BriefRosterExit
        scene={{ id: 'sealed-exit', kind: 'departure', subject: known }}
        playEffect={playEffect}
        onComplete={vi.fn()}
      />
    )
    expect(screen.getByRole('dialog')).toHaveTextContent('was banished')
    expect(playEffect).toHaveBeenCalledExactlyOnceWith('tv:betrayals_role_sealed', 0.82)
  })

  it('reports the finale reveal when the winning side is visible', () => {
    vi.useFakeTimers()
    const onFinaleReveal = vi.fn()
    render(
      <CinematicScene
        scene={{
          id: 'finale',
          kind: 'finale',
          title: 'The Betrayers win',
          verdict: 'betrayer',
        }}
        onComplete={vi.fn()}
        onFinaleReveal={onFinaleReveal}
      />
    )
    expect(screen.queryByText('The Betrayers win')).not.toBeInTheDocument()
    expect(onFinaleReveal).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(900))
    expect(screen.getByText('The Betrayers win')).toBeVisible()
    expect(onFinaleReveal).toHaveBeenCalledExactlyOnceWith('finale')
  })

  it('keeps the Loyal Conclave image in place and gives both titles time', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const { container } = render(
      <CinematicScene
        scene={{ id: 'shadow-conclave', kind: 'conclave-shadow', repeat: true }}
        onComplete={onComplete}
      />
    )
    const figure = container.querySelector('.betrayals-cine__shadow-hood')
    act(() => vi.advanceTimersByTime(3000))
    expect(screen.getByRole('heading', { name: 'Behind closed doors' })).toBeVisible()
    act(() => vi.advanceTimersByTime(100))
    expect(screen.getByRole('heading', { name: 'The Conclave' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(container.querySelector('.betrayals-cine__shadow-hood')).toBe(figure)
    act(() => vi.advanceTimersByTime(2449))
    expect(onComplete).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onComplete).toHaveBeenCalledWith('played')
  })

  it('keeps snow inside the hotel window and reserves the nightcap for nightfall', () => {
    vi.useFakeTimers()
    const { container } = render(
      <CinematicScene
        scene={{
          id: 'snowy-hotel',
          kind: 'death-letter',
          weather: 'snow',
          nightRoom: { sky: 'full', silhouette: 'narrow' },
        }}
        onComplete={vi.fn()}
      />
    )
    act(() => vi.advanceTimersByTime(2200))
    expect(container.querySelector('.betrayals-nightfall__cap')).toBeNull()
    expect(
      container.querySelector('.betrayals-hotel__window [data-weather-particles="snow"]')
    ).toBeInTheDocument()
  })

  it.each(['clear', 'rain'] as const)('plays the %s nightfall before advancing', (weather) => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const { container } = render(
      <CinematicScene scene={{ id: weather, kind: 'nightfall', weather }} onComplete={onComplete} />
    )
    expect(container.querySelector('.betrayals-nightfall')).toHaveAttribute('data-weather', weather)
    expect(container.querySelectorAll('.betrayals-nightfall__windows')).toHaveLength(3)
    expect(Boolean(container.querySelector('.betrayals-nightfall__cap'))).toBe(weather === 'clear')
    expect(container.querySelector('.betrayals-nightfall__dream')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Night falls' })).toBeVisible()
    act(() => vi.advanceTimersByTime(3600))
    expect(screen.getByRole('heading', { name: 'Lights out' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(screen.getByRole('dialog')).toHaveAttribute('data-fade-out', 'true')
    expect(screen.getByRole('dialog')).toHaveAttribute('data-fade-backdrop', 'true')
    act(() => vi.advanceTimersByTime(1399))
    expect(onComplete).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onComplete).toHaveBeenCalledWith('played')
  })

  it('transitions from the moonlit castle into the morning weather', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const { container } = render(
      <CinematicScene
        scene={{ id: 'dawn', kind: 'castle-wakes', nightWeather: 'clear', weather: 'mist' }}
        fadeToGame={false}
        onComplete={onComplete}
      />
    )
    expect(container.querySelector('.betrayals-nightfall')).toHaveAttribute('data-morning')
    expect(container.querySelector('.betrayals-nightfall__departing-moon')).toBeInTheDocument()
    expect(container.querySelector('.betrayals-nightfall')).toHaveAttribute(
      'data-morning-weather',
      'mist'
    )
    expect(container.querySelector('.betrayals-nightfall__sky-light')?.tagName).toBe('DIV')
    expect(container.querySelector('.betrayals-nightfall__plane > img')).toHaveAttribute(
      'src',
      expect.stringContaining('castle-nightfall.jpg')
    )
    expect(screen.getByRole('heading', { name: 'The castle wakes' })).toBeVisible()
    act(() => vi.advanceTimersByTime(3370))
    expect(screen.getByRole('heading', { name: 'Dawn' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(screen.getByRole('dialog')).toHaveAttribute('data-fade-out', 'true')
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-fade-backdrop')
    act(() => vi.advanceTimersByTime(1399))
    expect(onComplete).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onComplete).toHaveBeenCalledWith('played')
  })

  it('rotates the exterior framing and matches every dawn to the preceding dusk', () => {
    const run = startRun(
      { id: 'human', name: 'Player' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'castle-views', roleSeed: 18, publicSeed: 728 }
    )
    const shots = [1, 2, 3, 4, 5].map((day) => {
      const dusk = cinematicFor({ ...run, day }, 'nightfall', 'human', '')
      const dawn = cinematicFor({ ...run, day: day + 1 }, 'castle-wakes', 'human', '')
      expect(dawn.castleNightShot).toBe(dusk.castleNightShot)
      expect(dawn.nightWeather).toBe(dusk.weather)
      return dusk.castleNightShot
    })
    expect(new Set(shots)).toEqual(
      new Set(['courtyard', 'ridge', 'west-tower', 'gate', 'east-wing'])
    )
  })

  it.each([
    ['west-tower', 'west'],
    ['east-wing', 'east'],
    ['ridge', 'ridge'],
    ['gate', 'gate'],
  ] as const)('uses separate %s art and window layers during dawn weather', (shot, angle) => {
    const { container } = render(
      <CinematicScene
        scene={{
          id: 'alternate-dawn',
          kind: 'castle-wakes',
          castleNightShot: shot,
          nightWeather: 'snow',
          weather: 'mist',
        }}
        onComplete={vi.fn()}
      />
    )
    expect(container.querySelector('.betrayals-nightfall__plane > img')).toHaveAttribute(
      'src',
      expect.stringContaining('castle-nightfall-' + angle + '.webp')
    )
    expect(container.querySelector('.betrayals-nightfall__windows')).toHaveAttribute(
      'src',
      expect.stringContaining('castle-nightfall-' + angle + '-unlit.webp')
    )
    expect(container.querySelector('[data-weather-particles="snow"]')).toBeInTheDocument()
    expect(container.querySelector('[data-weather-particles="mist"]')).toBeInTheDocument()
  })

  it.each(['footboard', 'bedside', 'overhead', 'pillow'] as const)(
    'keeps rain inside the %s shot’s bedroom window',
    (angle) => {
      vi.useFakeTimers()
      const { container } = render(
        <CinematicScene
          scene={{
            id: 'alternate-hotel',
            kind: 'death-letter',
            nightRoom: { angle, sky: 'storm', silhouette: 'narrow' },
          }}
          onComplete={vi.fn()}
        />
      )
      act(() => vi.advanceTimersByTime(2200))
      const bedroom = container.querySelector('.betrayals-hotel__bedroom')
      expect(bedroom).toHaveAttribute('data-angle', angle)
      expect(bedroom?.querySelector('img')).toHaveAttribute(
        'src',
        expect.stringContaining('asleep-' + angle + '.webp')
      )
      expect(
        bedroom?.querySelector('.betrayals-hotel__window [data-weather-particles="rain"]')
      ).toBeInTheDocument()
      const curtains = Array.from(bedroom?.querySelectorAll('[data-curtain-side]') ?? [])
      expect(curtains.map((curtain) => curtain.getAttribute('data-curtain-side'))).toEqual(
        angle === 'pillow' ? ['right'] : ['left', 'right']
      )
      expect(
        curtains.every((curtain) => curtain.getAttribute('src')?.endsWith('-breeze.webp'))
      ).toBe(true)
      expect(bedroom?.querySelector('.betrayals-hotel__room-light')?.nextElementSibling).toBe(
        curtains[0]
      )
    }
  )

  it('uses the gentle fabric motion for mist and stronger wind for rain and storms', () => {
    const { container, rerender } = render(
      <HotelBedroom src="/bedroom.webp" weather="mist" reducedMotion={false} />
    )
    const bedroom = () => container.querySelector('.betrayals-hotel__bedroom')
    const curtain = () => bedroom()?.querySelector('[data-curtain-side="left"]')
    expect(bedroom()).toHaveAttribute('data-weather', 'mist')
    expect(curtain()).toHaveAttribute('src', expect.stringContaining('/curtains/left-still.webp'))

    rerender(<HotelBedroom src="/bedroom.webp" weather="snow" reducedMotion={false} />)
    expect(bedroom()).toHaveAttribute('data-weather', 'snow')
    expect(curtain()).toHaveAttribute('src', expect.stringContaining('/curtains/left-breeze.webp'))

    rerender(
      <HotelBedroom
        src="/bedroom.webp"
        weather="clear"
        nightRoom={{ sky: 'storm', silhouette: 'narrow' }}
        reducedMotion={false}
      />
    )
    expect(bedroom()).toHaveAttribute('data-weather', 'rain')
    expect(bedroom()).toHaveAttribute('data-sky', 'storm')
    expect(bedroom()?.lastElementChild).toHaveClass('betrayals-hotel__room-shadow')
    expect(curtain()).toHaveAttribute('src', expect.stringContaining('/curtains/left-breeze.webp'))
  })

  it('uses the embroidered still curtains when the bedroom motion is reduced', () => {
    const { container } = render(<HotelBedroom src="/bedroom.webp" weather="rain" reducedMotion />)
    const bedroom = container.querySelector('.betrayals-hotel__bedroom')
    expect(bedroom).toHaveAttribute('data-motion', 'off')
    expect(bedroom?.querySelector('[data-curtain-side="left"]')).toHaveAttribute(
      'src',
      expect.stringContaining('/curtains/left-still.webp')
    )
    expect(bedroom?.querySelector('[data-weather-particles]')).toBeNull()
  })

  it('skips the castle transition without waiting when motion is reduced', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    render(
      <CinematicScene
        scene={{ id: 'dawn', kind: 'castle-wakes' }}
        reducedMotion
        onComplete={onComplete}
      />
    )
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-fade-out')
    act(() => vi.advanceTimersByTime(0))
    expect(onComplete).toHaveBeenCalledWith('skipped')
  })

  it('automatically sends the Great Hall verdict to Ivy’s roster tile', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const seat = document.createElement('button')
    vi.spyOn(seat, 'getBoundingClientRect').mockReturnValue(new DOMRect(28, 415, 68, 78))
    const getRosterSeat = vi.fn(() => seat)
    const subject = { ...known, id: 'ivy', name: 'Ivy' }
    const { container } = render(
      <CinematicScene
        scene={{ id: 'great-hall-ivy', kind: 'great-hall-verdict', subject }}
        getRosterSeat={getRosterSeat}
        onComplete={onComplete}
      />
    )
    expect(screen.getByRole('img', { name: 'Murdered' })).toBeVisible()
    expect(screen.queryByRole('button')).toBeNull()
    vi.spyOn(
      container.querySelector('.betrayals-cine__verdict')!,
      'getBoundingClientRect'
    ).mockReturnValue(new DOMRect(80, 230, 180, 210))
    act(() => vi.advanceTimersByTime(1400))
    expect(getRosterSeat).toHaveBeenCalledExactlyOnceWith('ivy')
    expect(screen.getByRole('dialog')).toHaveAttribute('data-handoff')
    expect(container.querySelector('.betrayals-cine__handoff')).toHaveStyle('--exit-to-x: 28px')
    expect(onComplete).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1100))
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('played')
  })

  it('plays the hotel shots, opens the letter, then stamps the victim’s portrait', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const seat = document.createElement('button')
    vi.spyOn(seat, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 400, 67, 77))
    const { container } = render(
      <CinematicScene
        scene={{
          id: 'hotel',
          kind: 'death-letter',
          openingTitle: 'What happened during the night…',
          subject: known,
          nightRoom: { sky: 'storm', silhouette: 'broad' },
        }}
        onComplete={onComplete}
        getRosterSeat={() => seat}
      />
    )
    const backdrop = () => container.querySelector('.betrayals-cine__backdrop')
    expect(backdrop()).toHaveAttribute('src', expect.stringContaining('hotel-night/arrival.webp'))
    expect(screen.getByRole('heading', { name: 'What happened during the night…' })).toBeVisible()
    act(() => vi.advanceTimersByTime(2200))
    expect(backdrop()).toHaveAttribute(
      'src',
      expect.stringContaining('hotel-night/asleep-broad-storm.webp')
    )
    expect(screen.getByRole('heading', { name: 'Asleep inside' })).toBeVisible()
    expect(container.querySelectorAll('[data-curtain-side]')).toHaveLength(2)
    expect(container.querySelector('[data-weather-particles="rain"]')).toBeInTheDocument()
    expect(container.querySelector('.betrayals-nightfall__cap')).toBeNull()
    expect(screen.queryByText(/Ash/)).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(2450))
    expect(backdrop()).toHaveAttribute('src', expect.stringContaining('hotel-night/executor.webp'))
    expect(container.querySelector('[data-curtain-side]')).toBeNull()
    act(() => vi.advanceTimersByTime(2650))
    expect(backdrop()).toHaveAttribute(
      'src',
      expect.stringContaining('hotel-night/ash-sealed.webp')
    )
    act(() => vi.advanceTimersByTime(3600))
    expect(screen.getByText('Ash has been murdered.')).toBeVisible()
    expect(backdrop()).toHaveAttribute('src', expect.stringContaining('hotel-night/ash-open.webp'))
    act(() => vi.advanceTimersByTime(5000))
    expect(screen.getByRole('img', { name: 'Murdered' })).toBeVisible()
    expect(onComplete).not.toHaveBeenCalled()
    vi.spyOn(
      container.querySelector('.betrayals-cine__verdict')!,
      'getBoundingClientRect'
    ).mockReturnValue(new DOMRect(80, 230, 180, 210))
    const continueButton = screen.getByRole('button', { name: 'Continue' })
    expect(continueButton).toHaveClass('betrayals-ceremony-action--primary')
    expect(screen.queryByRole('button', { name: 'Skip cinematic' })).not.toBeInTheDocument()
    fireEvent.click(continueButton)
    expect(container.querySelector('.betrayals-cine__handoff')).toHaveStyle('--exit-to-y: 400px')
    act(() => vi.advanceTimersByTime(1100))
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('played')
  })

  it.each([
    ...BETRAYALS_AI_POOL,
    ...BETRAYALS_PORTRAITS.map(({ id, name }) => ({
      id,
      name,
      portrait: getBetrayalsPortrait(id),
      human: true,
    })),
  ])('shows both illustrated letter shots for $name', (subject) => {
    vi.useFakeTimers()
    const { container } = render(
      <CinematicScene
        scene={{ id: 'hotel-' + subject.id, kind: 'death-letter', subject }}
        onComplete={vi.fn()}
      />
    )
    const backdrop = () => container.querySelector('.betrayals-cine__backdrop')
    for (const duration of [2200, 2450, 2650]) {
      act(() => vi.advanceTimersByTime(duration))
    }
    const sealed = 'assets/betrayals/hotel-night/' + subject.id + '-sealed.webp'
    expect(backdrop()).toHaveAttribute('src', expect.stringContaining(sealed))
    expect(backdrop()?.closest('[data-shot]')).toHaveAttribute('data-letter-portrait', 'true')
    act(() => vi.advanceTimersByTime(3600))
    const reaction = 'assets/betrayals/hotel-night/' + subject.id + '-open.webp'
    expect(backdrop()).toHaveAttribute('src', expect.stringContaining(reaction))
    expect(backdrop()?.closest('[data-shot]')).toHaveAttribute('data-letter-portrait', 'true')
  })

  it('cycles through six night skies and keeps the bedroom anonymous across dawn', () => {
    const season = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'hotel-skies', roleSeed: 32, publicSeed: 12 }
    )
    const days = Array.from({ length: 12 }, (_, index) => index + 1)
    const rooms = days.map((day) => {
      const night = { ...season, day, phase: 'night-resolved' as const }
      const dawn = {
        ...night,
        day: day + 1,
        phase: 'dawn' as const,
        lastDawn: { day: day + 1, eliminatedId: season.seats[1].id },
      }
      const sleeping = cinematicFor(night, 'death-letter', null, '')
      const recalled = cinematicFor(dawn, 'death-letter', null, '')
      expect(sleeping.subject?.id).not.toBe(recalled.subject?.id)
      expect(sleeping.openingTitle).toBeUndefined()
      expect(recalled.openingTitle).toBe('What happened during the night…')
      expect(sleeping.nightRoom).toEqual(recalled.nightRoom)
      expect(sleeping.weather).toBe(recalled.weather)
      return sleeping.nightRoom!
    })
    expect(new Set(rooms.map(({ angle }) => angle))).toEqual(
      new Set([undefined, 'footboard', 'bedside', 'overhead', 'pillow'])
    )
    expect(new Set(rooms.map(({ sky }) => sky)).size).toBe(6)
    expect(new Set(rooms.map(({ sky, silhouette }) => sky + ':' + silhouette)).size).toBe(12)
  })

  it('varies the dawn broadcast while keeping a morning’s wording stable', () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'dawn-broadcast', roleSeed: 32, publicSeed: 12 }
    )
    const guest = run.seats[1]
    const mornings = [2, 3, 4, 5].map((day) => ({
      ...run,
      lastDawn: { day, eliminatedId: guest.id },
    }))
    const messages = mornings.map(dawnBroadcast)
    expect(new Set(messages).size).toBe(4)
    expect(messages.every((message) => message.includes(guest.name))).toBe(true)
    expect(dawnBroadcast(mornings[0])).toBe(messages[0])
    expect(dawnBroadcast({ ...run, lastDawn: { day: 2, eliminatedId: null } })).toBe(
      'Everyone returned.'
    )
  })

  it('reports an interrupted hotel film as skipped', () => {
    const onComplete = vi.fn()
    render(
      <CinematicScene
        scene={{ id: 'skip-hotel', kind: 'death-letter', subject: known }}
        onComplete={onComplete}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Skip cinematic' }))
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('skipped')
  })

  it('starts nightfall with focus on the scene away from the skip control', () => {
    const { container } = render(
      <CinematicScene scene={{ id: 'night', kind: 'nightfall' }} onComplete={vi.fn()} />
    )
    expect(container.querySelector('.betrayals-cine__frame')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Skip cinematic' })).not.toHaveFocus()
  })

  it('presents five winners and the Betrayer reveal before waiting for The End', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    const onFinaleReveal = vi.fn()
    const winners = BETRAYALS_AI_POOL.slice(0, 5)
    const revealedBetrayers = BETRAYALS_AI_POOL.slice(5, 8)
    render(
      <CinematicScene
        scene={{
          id: 'finale',
          kind: 'finale',
          title: 'The Loyals win',
          verdict: 'loyal',
          winners,
          winnerPayouts: Object.fromEntries(winners.map(({ id }, index) => [id, 1200 + index])),
          revealedBetrayers,
        }}
        autoAdvance
        onComplete={onComplete}
        onFinaleReveal={onFinaleReveal}
      />
    )
    expect(screen.queryByRole('list', { name: 'Winners' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skip cinematic' })).not.toBeInTheDocument()
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('list', { name: 'Winners' })).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(900))
    const gallery = within(screen.getByRole('list', { name: 'Winners' }))
    const frames = gallery.getAllByRole('listitem')
    expect(frames).toHaveLength(5)
    winners.forEach(({ name }, index) => {
      expect(within(frames[index]).getByText(name)).toBeInTheDocument()
      expect(
        within(frames[index]).getByText('+' + (1200 + index).toLocaleString('en-US') + ' Eyeros')
      ).toBeInTheDocument()
    })
    expect(screen.getByRole('list', { name: 'Betrayers revealed' })).toHaveTextContent(
      revealedBetrayers[0].name
    )
    expect(onFinaleReveal).toHaveBeenCalledExactlyOnceWith('finale')
    act(() => vi.advanceTimersByTime(10_000))
    expect(onComplete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'The End' }))
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('played')
  })

  it('keeps every winner accessible in a legacy early victory', () => {
    const winners = BETRAYALS_AI_POOL.slice(0, 12)
    render(
      <CinematicScene
        scene={{ id: 'legacy-finale', kind: 'finale', title: 'The Loyals win', winners }}
        reducedMotion
        onComplete={vi.fn()}
      />
    )
    const seen = []
    for (let page = 0; page < 3; page++) {
      const list = within(screen.getByRole('list', { name: 'Winners' }))
      seen.push(...list.getAllByRole('listitem').map(({ textContent }) => textContent))
      fireEvent.click(screen.getByRole('button', { name: 'Next winners' }))
    }
    expect(seen).toEqual(winners.map(({ name }) => name))
  })

  it('hands off an intermediate scene once after its final beat', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    render(
      <CinematicScene
        scene={{ id: 'transition', kind: 'interlude' }}
        autoAdvance
        onComplete={onComplete}
      />
    )
    act(() => vi.advanceTimersByTime(1200))
    act(() => vi.advanceTimersByTime(2199))
    expect(onComplete).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(onComplete).toHaveBeenCalledOnce()
  })
})
