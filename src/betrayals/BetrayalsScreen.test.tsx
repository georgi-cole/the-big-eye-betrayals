import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nContext } from '../i18n/I18nContext'
import { translate } from '../i18n/messages'
import { declarePlayerAge } from '../safety/playerSafety'
import * as accountConfig from '../services/backend/config'
import * as playerSignIn from '../services/backend/playerSignIn'
import { SoundManager } from '../services/sound/SoundManager'
import * as durablePersistence from '../store/durablePersistence'
import BetrayalsScreen from './BetrayalsScreen'
import { BETRAYALS_AI_POOL } from './cast'
import { castleRoleFor, type CastleRolePreview } from './castleRoles'
import { openDayFlow } from './dayFlow'
import { challengeGame } from './challengeRotation'
import { challengeContestantIds, resolveChallenge } from './challenges'
import { advanceOpening, firstSeasonOpening } from './firstSeasonOpening'
import { investigationFor } from './investigationRecords'
import { getConclaveView, resolveNightCastleRole } from './night'
import { restoreRun, saveRun } from './persistence'
import { nightBroadcast, presentationAfter } from './presentation'
import { recruitmentPlaytestNight } from './recruitmentPlaytest'
import { commandToken, startRun } from './run'
import { resolveEndVote, settleRun } from './settlement'
import { recordSeasonCheckpoints } from './seasonRewards'
import { applySocialMove } from './social'
import { socialWalletFor } from './socialResources'
import { resolveTable, revealTable } from './table'
import { preparePaidNightShieldPurchase, recordBetrayalsEconomy } from './economy'
import type { IntroPortrait } from '../remotion/betrayalsSeasonIntroTiming'

const qaFlags = vi.hoisted(() => ({ liveLocal: false }))
vi.mock('./qaBuild', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./qaBuild')>()),
  get IS_BETRAYALS_LIVE_LOCAL() {
    return qaFlags.liveLocal
  },
}))

// The Christmas HomeHub suite covers the seasonal calendar and entry animation.
vi.mock('./useBetrayalsChristmas', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./useBetrayalsChristmas')>()),
  useBetrayalsChristmas: () => false,
}))

vi.mock('./BetrayalsSeasonOpening', () => ({
  default: ({
    cast,
    seasonNumber,
    reducedMotion,
    onComplete,
  }: {
    cast: IntroPortrait[]
    seasonNumber: number
    reducedMotion: boolean
    onComplete: () => void
  }) => (
    <main
      aria-label="Season intro"
      data-season={seasonNumber}
      data-motion={reducedMotion ? 'off' : 'on'}
    >
      <ul>
        {cast.map(({ id, name }) => (
          <li key={id}>{name}</li>
        ))}
      </ul>
      <button onClick={onComplete}>Skip season intro</button>
    </main>
  ),
}))

const prepareRoleCinematicMedia = vi.hoisted(() => vi.fn())
vi.mock('./roleCinematicPack', () => ({ prepareRoleCinematicMedia }))

const recharge = vi.hoisted(() => ({ request: vi.fn(), dailyLimitReached: vi.fn() }))
vi.mock('../services/ads/useRewardedAd', () => ({
  useRewardedAd: () => ({ ...recharge, pending: false, available: () => true }),
}))

const commerce = vi.hoisted(() => ({
  ready: true,
  vip: true,
  myPulse: true,
  realityMode: true,
  dramaMode: true,
  noAds: true,
  premiumGames: false,
  paidLooks: true,
  billingAvailable: false,
  products: {},
  loading: false,
  purchasing: null,
  error: null,
  notice: null,
  vipUpgradeAvailable: false,
  purchase: vi.fn(),
  restore: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock('./commerce/useBetrayalsCommerce', () => ({ useBetrayalsCommerce: () => commerce }))

vi.mock('../services/sound/SoundManager', () => ({
  SoundManager: {
    init: vi.fn(),
    unlockFromGesture: vi.fn(),
    stopAllMusic: vi.fn(),
    setMusicVolume: vi.fn(),
    setMusicMuted: vi.fn(),
    setDesiredMusic: vi.fn(),
    syncMusic: vi.fn(),
    claimExternalMusic: vi.fn(),
    setExternalMusicVolume: vi.fn(),
    releaseExternalMusic: vi.fn(),
    setCategoryEnabled: vi.fn(),
    setCategoryVolume: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
  },
}))

vi.mock('../components/HoldTheWallComp/HoldTheWallComp', () => ({
  default: ({
    participants,
    onComplete,
  }: {
    participants: { id: string; name: string }[]
    onComplete: (result: { authoritativeRankedIds: string[] }) => void
  }) => (
    <>
      <ul aria-label="On the wall">
        {participants.map(({ id, name }) => (
          <li key={id}>{name}</li>
        ))}
      </ul>
      <button
        onClick={() => onComplete({ authoritativeRankedIds: participants.map(({ id }) => id) })}
      >
        Finish challenge
      </button>
    </>
  ),
}))

vi.mock('../components/MajorityRulesComp/MajorityRulesComp', () => ({
  default: ({
    participantIds,
    onComplete,
  }: {
    participantIds: string[]
    onComplete: (result: { authoritativeRankedIds: string[] }) => void
  }) => (
    <button onClick={() => onComplete({ authoritativeRankedIds: participantIds })}>
      Finish challenge
    </button>
  ),
}))

vi.mock('../minigames/quickTapRace/QuickTapRaceCanvasGame', () => ({
  default: ({ onFinish }: { onFinish: (score: number) => void }) => (
    <button onClick={() => onFinish(1000)}>Finish challenge</button>
  ),
}))

vi.mock('../components/TiltLabyrinthComp/TiltLabyrinthComp', async () => {
  const { useState } = await import('react')
  const { default: MinigameCompleteWrapper } =
    await import('../components/MinigameHost/MinigameCompleteWrapper')
  return {
    default: function TiltFixture({
      participants,
    }: {
      participants: { id: string; isHuman: boolean }[]
    }) {
      const [finished, setFinished] = useState(false)
      if (!finished) return <button onClick={() => setFinished(true)}>Finish maze</button>
      const winner = participants.find(({ isHuman }) => isHuman)!
      const rankedIds = [
        winner.id,
        ...participants.filter(({ isHuman }) => !isHuman).map(({ id }) => id),
      ]
      return (
        <MinigameCompleteWrapper
          result={{
            rawValue: 160_007,
            partial: false,
            completion: {
              authoritativeRankedIds: rankedIds,
              rawResults: Object.fromEntries(rankedIds.map((id, i) => [id, 160_007 + i * 10000])),
            },
          }}
          onContinue={vi.fn()}
          placementsNode={<p>Maze standings</p>}
        >
          <h2>Maze results</h2>
        </MinigameCompleteWrapper>
      )
    },
  }
})

async function clickAndSave(target: HTMLElement) {
  await act(async () => {
    fireEvent.click(target)
  })
}

async function bankChallengeOnTV() {
  const bank = screen.getByRole('button', { name: 'Play: bank the challenge prize' })
  await clickAndSave(bank)
  await waitFor(
    () =>
      expect(screen.queryByRole('button', { name: 'Play: bank the challenge prize' })).toBeNull(),
    { timeout: 2500 }
  )
}

function finishRoundTableSpeech() {
  const table = within(screen.getByRole('dialog', { name: 'Round Table' }))
  const reveal = table.queryByRole('button', { name: 'Read all' })
  if (reveal) fireEvent.click(reveal)
}

async function finishCinematic() {
  const scene = within(screen.getByRole('dialog'))
  await clickAndSave(
    scene.queryByRole('button', { name: 'Skip cinematic' }) ??
      scene.getByRole('button', { name: 'Continue' })
  )
}

function startCastleRoleNight(role: CastleRolePreview) {
  const run = startRun(
    { id: 'human', name: 'Georgi' },
    BETRAYALS_AI_POOL,
    { realityMode: 'off', castleRoles: true },
    { id: 'castle-role-preview', roleSeed: 32, publicSeed: 12, previewCastleRole: role }
  )
  const night = { ...run, phase: 'night' as const, day: 2 }
  saveRun(localStorage, 'edition-local', night)
  return night
}

describe('Betrayals season review', () => {
  it('switches visible guest names without renaming anyone in the saved season', () => {
    const run = startRun(
      { id: 'human', name: 'Finn' },
      BETRAYALS_AI_POOL.filter(({ id }) => id !== 'rey'),
      { realityMode: 'off' },
      { id: 'cast-localization', roleSeed: 32, publicSeed: 12 }
    )
    saveRun(localStorage, 'edition-local', run)
    const saved = restoreRun(localStorage, 'edition-local')
    const game = (language: 'en-US' | 'bg-BG') => (
      <I18nContext.Provider
        value={{
          preference: language,
          language,
          systemLanguage: language,
          t: (key, params) => translate(language, key, params),
          formatNumber: (value) => value.toLocaleString(language),
          formatDate: (value) => new Date(value).toLocaleDateString(language),
        }}
      >
        <BetrayalsScreen />
      </I18nContext.Provider>
    )
    const { rerender } = render(game('en-US'))
    const englishRoster = within(screen.getByRole('list', { name: 'Contestant roster' }))
    expect(englishRoster.getByRole('button', { name: /^Mimi(?:,|$)/ })).toBeVisible()
    rerender(game('bg-BG'))
    const bulgarianRoster = within(screen.getByRole('list', { name: 'Участници' }))
    expect(bulgarianRoster.getByRole('button', { name: /^Мими(?:,|$)/ })).toBeVisible()
    expect(bulgarianRoster.getByRole('button', { name: /^Фин(?:,|$)/ })).toBeVisible()
    expect(bulgarianRoster.getByRole('button', { name: /^Finn(?:,|$)/ })).toBeVisible()
    expect(restoreRun(localStorage, 'edition-local')).toEqual(saved)
  })

  it('opens the private gallery only after Nightfall and the Sealed Ballot cinematic', async () => {
    const run = { ...startCastleRoleNight('secret-betrayer'), presentation: ['nightfall' as const] }
    saveRun(localStorage, 'edition-local', run)
    const ballot = getConclaveView(run, run.humanId)
    if (!ballot?.sealed) throw new Error('Expected a private ballot')
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    render(<BetrayalsScreen />)
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'nightfall')
    const castle = screen.getByRole('main', { hidden: true })
    expect(castle).toHaveAttribute('data-conclave-cover', 'true')
    expect(castle.querySelectorAll('[data-asleep]')).toHaveLength(run.seats.length)
    await finishCinematic()
    expect(screen.queryByRole('dialog', { name: 'The Conclave' })).not.toBeInTheDocument()
    const scene = screen.getByRole('dialog', { name: 'The Sealed Ballot' })
    expect(scene).toHaveAttribute('data-frame', 'latch')
    expect(scene.querySelector('.conclave-film')).toHaveAttribute('data-group', '0')
    expect(
      within(scene).queryByRole('region', { name: 'Murder shortlist' })
    ).not.toBeInTheDocument()
    await clickAndSave(within(scene).getByRole('button', { name: 'Skip cinematic' }))
    expect(screen.getByRole('dialog', { name: 'The Sealed Ballot' })).toBe(scene)
    const gallery = within(scene).getByRole('region', { name: 'Murder shortlist' })
    const names = run.seats
      .filter(({ id }) => ballot.targetIds.includes(id))
      .map(({ name }) => name)
    expect(within(gallery).getAllByRole('button')).toHaveLength(names.length)
    const vote = within(scene).getByRole('button', { name: 'Cast sealed vote' })
    expect(vote).toBeDisabled()
    const target = run.seats.find(({ id }) => id === ballot.targetIds[0])!
    fireEvent.click(within(gallery).getByRole('button', { name: target.name }))
    expect(vote).toBeEnabled()
    await clickAndSave(vote)
    const saved = restoreRun(localStorage, 'edition-local')
    if (saved.status !== 'ready') throw new Error('Expected a saved sealed ballot')
    expect(saved.run.private.pendingNight?.sealedBallot?.targetId).toBe(target.id)
    expect(scene).toHaveAttribute('data-stage', 'verdict')
    expect(within(scene).queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
  })

  it('keeps the private gallery available with reduced motion', () => {
    startCastleRoleNight('secret-betrayer')
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    render(<BetrayalsScreen />)
    const scene = screen.getByRole('dialog', { name: 'The Sealed Ballot' })
    expect(scene).toHaveAttribute('data-stage', 'ballot')
    expect(within(scene).getByRole('region', { name: 'Murder shortlist' })).toBeVisible()
    expect(within(scene).queryByRole('button', { name: 'Skip cinematic' })).not.toBeInTheDocument()
  })

  it('saves the next dawn when a full day is simulated in Castle QA', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'qa-next-dawn', roleSeed: 32, publicSeed: 12 }
    )
    saveRun(localStorage, 'edition-local', run)
    render(<BetrayalsScreen />)
    await clickAndSave(screen.getByRole('button', { name: 'Open Castle QA' }))
    const qa = within(await screen.findByRole('dialog', { name: 'Castle QA' }))
    await clickAndSave(qa.getByRole('button', { name: 'Simulate full day' }))
    expect(await qa.findByText(/Day 2/)).toBeVisible()
    expect(qa.getByRole('status')).toHaveTextContent('Simulation saved.')
    const saved = restoreRun(localStorage, 'edition-local')
    expect(saved.status).toBe('ready')
    if (saved.status === 'ready') expect(saved.run.phase).toBe('dawn')
  })

  it('jumps to the Immunity Challenge and lets QA select an eligible game', async () => {
    const run = openDayFlow(
      startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: 'qa-immunity', roleSeed: 32, publicSeed: 12 }
      )
    )
    saveRun(localStorage, 'edition-local', run)
    render(<BetrayalsScreen />)
    fireEvent.keyDown(window, { code: 'KeyD', ctrlKey: true, shiftKey: true })
    const qa = within(await screen.findByRole('dialog', { name: 'Castle QA' }))
    fireEvent.change(qa.getByLabelText('Jump to'), { target: { value: 'immunity' } })
    await clickAndSave(qa.getByRole('button', { name: 'Jump' }))
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { phase: 'immunity', day: 1 },
    })
    const games = qa.getByLabelText('Current minigame')
    expect(within(games).queryByRole('option', { name: 'Grid of Luck' })).not.toBeInTheDocument()
    fireEvent.change(games, { target: { value: 'quickTap' } })
    const quickTap = within(games).getByRole('option', { selected: true }).textContent
    await clickAndSave(qa.getByRole('button', { name: 'Close QA' }))
    expect(screen.getByRole('button', { name: `Play ${quickTap}` })).toBeVisible()
  })

  it('queues the winner reveal and both outro videos from the Castle QA result', async () => {
    const run = settleRun(
      startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: 'qa-replay', roleSeed: 32, publicSeed: 12 }
      ),
      'unanimous'
    )
    saveRun(localStorage, 'edition-local', run)
    render(<BetrayalsScreen />)
    fireEvent.keyDown(window, { code: 'KeyD', ctrlKey: true, shiftKey: true })
    const qa = within(await screen.findByRole('dialog', { name: 'Castle QA' }))
    await clickAndSave(qa.getByRole('button', { name: 'Replay winner reveal, credits and promo' }))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'finale')
    const replay = restoreRun(localStorage, 'edition-local')
    expect(replay).toMatchObject({
      status: 'ready',
      run: {
        result: run.result,
        presentation: ['finale', 'credits', 'promo'],
      },
    })
    if (replay.status === 'ready') expect(replay.run.economy).toEqual(run.economy)
  })

  it('lets the Bad Witch cast the sleep spell from the start of the Round Table', async () => {
    const run = {
      ...startCastleRoleNight('bad-witch'),
      phase: 'round-table' as const,
      tableSway: undefined,
    }
    saveRun(localStorage, 'edition-local', run)
    render(<BetrayalsScreen />)
    const table = within(screen.getByRole('dialog', { name: 'Round Table' }))
    await clickAndSave(table.getByRole('button', { name: 'Cast sleep spell' }))
    const saved = restoreRun(localStorage, 'edition-local')
    expect(saved.status).toBe('ready')
    if (saved.status === 'ready') {
      expect(castleRoleFor(saved.run, run.humanId)?.used?.roleId).toBe('bad-witch')
      expect(saved.run.private.pendingTable).toBeUndefined()
    }
  })

  it('blocks a required breakfast reply until the player declines in the Inbox', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'inbox-breakfast', roleSeed: 32, publicSeed: 12 }
    )
    const guest = run.seats[1]
    saveRun(
      localStorage,
      'edition-local',
      openDayFlow({
        ...run,
        phase: 'dawn',
        day: 2,
        dayFlow: { day: 2, delivery: { kind: 'meeting', guestId: guest.id } },
      })
    )
    render(<BetrayalsScreen />)
    const play = screen.getByRole('button', { name: 'Reply in the Inbox to continue' })
    const broadcast = within(screen.getByRole('region', { name: 'Faux TV' }))
    const inboxButton = screen.getByRole('button', { name: /^Inbox/ })
    expect(play).toBeDisabled()
    expect(broadcast.getByText('Reply in the Inbox to continue')).toBeVisible()
    fireEvent.click(inboxButton)
    const inbox = within(screen.getByRole('dialog', { name: 'Incoming interactions' }))
    expect(inbox.getByText('Reply required')).toBeVisible()
    fireEvent.click(inbox.getByRole('button', { name: 'Close inbox' }))
    expect(play).toBeDisabled()
    expect(inboxButton).toHaveAttribute('data-reply-required', 'true')

    fireEvent.click(inboxButton)
    const reopened = within(screen.getByRole('dialog', { name: 'Incoming interactions' }))
    await clickAndSave(reopened.getByRole('button', { name: 'Decline' }))
    expect(reopened.getByText('You let the moment pass.')).toBeVisible()
    fireEvent.click(reopened.getByRole('button', { name: 'Close inbox' }))
    expect(broadcast.queryByText('Reply in the Inbox to continue')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to Immunity Challenge' })).toBeEnabled()
  })
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ roleCinematics: false }))
    prepareRoleCinematicMedia.mockReset()
    recharge.request.mockReset()
    recharge.dailyLimitReached.mockReset().mockReturnValue(false)
    Object.assign(commerce, {
      vip: true,
      myPulse: true,
      realityMode: true,
      dramaMode: true,
      noAds: true,
      paidLooks: true,
    })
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

  afterEach(() => {
    qaFlags.liveLocal = false
    vi.restoreAllMocks()
  })

  it('keeps the incoming popup open with the saved scripted reply until continued', async () => {
    qaFlags.liveLocal = true
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ roleCinematics: false }))
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ available: true }))
    const initial = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'incoming-bread-popup', roleSeed: 32, publicSeed: 12 }
    )
    const [, guest, subject] = initial.seats
    const run = {
      ...initial,
      phase: 'after-immunity' as const,
      castleMoments: [
        {
          day: initial.day,
          scene: 'bread-basket' as const,
          contactId: guest.id,
          subjectId: subject.id,
        },
      ],
    }
    saveRun(localStorage, 'edition-local', run)
    render(<BetrayalsScreen />)

    const element = await screen.findByRole('region', { name: 'Incoming message' })
    const popup = within(element)
    await clickAndSave(popup.getByRole('button', { name: /^Share the bread with/ }))
    const reply = await popup.findByLabelText('Response')
    expect(reply).toHaveTextContent(/glad you stopped/)
    expect(element).toBeVisible()
    expect(popup.queryByRole('button', { name: /^Share the bread with/ })).toBeNull()
    const saved = restoreRun(localStorage, 'edition-local')
    expect(saved).toMatchObject({
      status: 'ready',
      run: { castleMoments: [{ response: { choice: 'rapport' } }] },
    })
    if (saved.status !== 'ready') throw new Error('Expected the lunch reply to save')
    expect(socialWalletFor(saved.run, run.humanId).energy).toBe(
      socialWalletFor(run, run.humanId).energy - 1
    )
    const continueButton = popup.getByRole('button', { name: 'Continue' })
    expect(continueButton).toHaveFocus()
    fireEvent.click(continueButton)
    expect(screen.queryByRole('region', { name: 'Incoming message' })).toBeNull()
    expect(fetch).toHaveBeenCalledOnce()
  })

  it.each([false, true])('gates the Drama Mode switch by ownership (%s)', async (entitled) => {
    commerce.dramaMode = entitled
    render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const toggle = screen.queryByRole('switch', { name: 'Drama Mode' })
    if (!entitled) {
      expect(toggle).toBeNull()
      return
    }
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(toggle!)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }))
    await clickAndSave(screen.getByRole('button', { name: 'Start season' }))
    const saved = restoreRun(localStorage, 'edition-local')
    expect(saved).toMatchObject({ status: 'ready', run: { options: { castleRoles: true } } })
  })

  it.each([false, true])(
    'gates a private Castle Role reveal by entitlement (%s)',
    async (entitled) => {
      commerce.dramaMode = entitled
      commerce.realityMode = false
      const run = startCastleRoleNight('doctor')
      saveRun(localStorage, 'edition-local', { ...run, phase: 'social' })
      const guest = run.seats[1]
      render(<BetrayalsScreen />)
      fireEvent.click(screen.getByRole('button', { name: /^Social/ }))
      const social = within(screen.getByRole('dialog', { name: 'Social' }))
      fireEvent.click(social.getByRole('button', { name: new RegExp('^' + guest.name) }))
      const card = social.queryByRole('button', { name: /Reveal role/ })
      if (!entitled) {
        expect(card).toBeNull()
        return
      }
      expect(card).toBeVisible()
      fireEvent.click(card!)
      await clickAndSave(social.getByRole('button', { name: 'Tell guest' }))
      expect(social.getByText(`You told ${guest.name} your Castle Role is Doctor.`)).toBeVisible()
    }
  )

  it('sounds the private role on a fresh season and stays quiet on restore', async () => {
    vi.mocked(SoundManager.play).mockClear()
    const visit = render(<BetrayalsScreen />)
    await clickAndSave(screen.getByRole('button', { name: 'Start season' }))
    expect(screen.queryByText(/You are a (Loyal|Betrayer)\./)).toBeNull()
    expect(SoundManager.play).not.toHaveBeenCalledWith(
      expect.stringMatching(/^tv:betrayals_role_/),
      expect.anything()
    )
    const intro = within(screen.getByRole('main', { name: 'Season intro' }))
    const save = restoreRun(localStorage, 'edition-local')
    if (save.status !== 'ready') throw new Error('Expected the new season to be saved')
    expect(intro.getAllByRole('listitem').map((item) => item.textContent)).toEqual(
      save.run.seats.map(({ name }) => name)
    )
    await clickAndSave(intro.getByRole('button', { name: 'Skip season intro' }))
    const roleMessage = screen.getByText(/You are a (Loyal|Betrayer)\./)
    const role = roleMessage.textContent?.includes('Betrayer') ? 'betrayer' : 'loyal'
    expect(SoundManager.play).toHaveBeenCalledWith('tv:betrayals_role_' + role, { volume: 0.82 })
    visit.unmount()

    vi.mocked(SoundManager.play).mockClear()
    render(<BetrayalsScreen />)
    expect(screen.queryByRole('main', { name: 'Season intro' })).toBeNull()
    expect(screen.getByText(/You are a (Loyal|Betrayer)\./)).toBeVisible()
    expect(SoundManager.play).not.toHaveBeenCalledWith(
      expect.stringMatching(/^tv:betrayals_role_/),
      expect.anything()
    )
  })

  it('uses the reduced-motion intro before the role reveal', async () => {
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    render(<BetrayalsScreen />)
    await clickAndSave(screen.getByRole('button', { name: 'Start season' }))
    const intro = screen.getByRole('main', { name: 'Season intro' })
    expect(intro).toHaveAttribute('data-season', '1')
    expect(intro).toHaveAttribute('data-motion', 'off')
    expect(screen.queryByRole('heading', { name: 'Your role' })).toBeNull()
    await clickAndSave(within(intro).getByRole('button', { name: 'Skip season intro' }))
    expect(screen.getByRole('heading', { name: 'Your role' })).toBeVisible()
  })

  it('saves and resumes the same season, then starts at Day 1 after abandonment', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'season-to-resume', roleSeed: 32, publicSeed: 12 }
    )
    const saved = { ...run, day: 2, phase: 'social' as const }
    saveRun(localStorage, 'edition-local', saved)
    saveRun(localStorage, 'profile-other', { ...run, id: 'other-season' })
    const visit = render(<BetrayalsScreen />)

    expect(screen.getByText('Season 1')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Leave the castle?' }))
    expect(dialog.getByRole('button', { name: 'Save for later' })).toHaveFocus()
    fireEvent.click(dialog.getByRole('button', { name: 'Stay in the castle' }))
    expect(screen.queryByRole('dialog', { name: 'Leave the castle?' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    await clickAndSave(screen.getByRole('button', { name: 'Save for later' }))
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { id: saved.id, day: 2 },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continue season' }))
    expect(screen.getByText('Season 1')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    await clickAndSave(screen.getByRole('button', { name: 'Abandon the castle' }))
    expect(screen.getByRole('button', { name: 'Start season' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Continue season' })).toBeNull()
    expect(restoreRun(localStorage, 'profile-other')).toMatchObject({
      status: 'ready',
      run: { id: 'other-season' },
    })

    visit.unmount()
    render(<BetrayalsScreen />)
    await clickAndSave(screen.getByRole('button', { name: 'Start season' }))
    expect(screen.getByRole('main', { name: 'Season intro' })).toHaveAttribute('data-season', '2')
    await clickAndSave(screen.getByRole('button', { name: 'Skip season intro' }))
    expect(screen.getByText('Season 2')).toBeVisible()
    const restarted = restoreRun(localStorage, 'edition-local')
    expect(restarted).toMatchObject({
      status: 'ready',
      run: { seasonNumber: 2, day: 1, phase: 'role-reveal' },
    })
    expect(restarted.status === 'ready' && restarted.run.id).not.toBe(saved.id)
  })

  it('keeps the active season open if abandoning cannot be saved', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'retry-abandon', roleSeed: 32, publicSeed: 12 }
    )
    saveRun(localStorage, 'edition-local', run)
    render(<BetrayalsScreen />)
    vi.spyOn(durablePersistence, 'setDurableItem').mockReturnValueOnce(false)

    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    await clickAndSave(screen.getByRole('button', { name: 'Abandon the castle' }))
    expect(screen.getByRole('alert')).toHaveTextContent('could not end this season')
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { id: run.id },
    })
    await clickAndSave(screen.getByRole('button', { name: 'Abandon the castle' }))
    expect(screen.getByRole('button', { name: 'Start season' })).toBeVisible()
  })

  it.each(['rewind', 'set up privacy and rewind', 'leave'] as const)(
    'opens the dawn decision and lets the player %s',
    async (choice) => {
      const run = startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: 'rewind-decision', roleSeed: 32, publicSeed: 12 }
      )
      const morning = recordSeasonCheckpoints(null, {
        ...run,
        day: 3,
        seasonNumber: 2,
        phase: 'dawn',
      })
      saveRun(localStorage, 'edition-local', {
        ...morning,
        phase: 'night-resolved',
        private: {
          ...run.private,
          pendingNight: { targetId: run.humanId, blocked: false, filmPlayed: true },
        },
      })
      render(<BetrayalsScreen />)
      const dialog = within(screen.getByRole('dialog', { name: 'A second chance' }))
      expect(dialog.getByRole('button', { name: 'Rewind to dawn' }).parentElement).toHaveClass(
        'betrayals-leave__actions--stacked'
      )
      if (choice !== 'leave') {
        if (choice === 'set up privacy and rewind') {
          await clickAndSave(dialog.getByRole('button', { name: 'Rewind to dawn' }))
          const setup = within(screen.getByRole('dialog', { name: 'Advertising privacy' }))
          expect(recharge.request).not.toHaveBeenCalled()
          fireEvent.change(setup.getByLabelText('Your age'), { target: { value: '28' } })
          fireEvent.click(setup.getByRole('button', { name: 'Save age' }))
          expect(setup.queryByLabelText('Your age')).not.toBeInTheDocument()
          fireEvent.click(setup.getByRole('button', { name: 'Back to rewind' }))
          expect(screen.getByRole('dialog', { name: 'A second chance' })).toBeVisible()
        } else {
          declarePlayerAge(28)
        }
        recharge.request.mockResolvedValueOnce(true)
        await clickAndSave(dialog.getByRole('button', { name: 'Rewind to dawn' }))
        expect(recharge.request).toHaveBeenCalledWith('betrayals_rewind')
        expect(screen.queryByRole('dialog', { name: 'A second chance' })).toBeNull()
        expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
          status: 'ready',
          run: { id: run.id, day: 3, phase: 'dawn', seasonNumber: 2 },
        })
      } else {
        await clickAndSave(dialog.getByRole('button', { name: 'Leave the castle' }))
        expect(recharge.request).not.toHaveBeenCalled()
        expect(screen.getByRole('button', { name: 'Start season' })).toBeVisible()
        expect(restoreRun(localStorage, 'edition-local')).toEqual({
          status: 'empty',
          lastSeasonNumber: 2,
        })
      }
    }
  )

  it('offers the same morning and reopens immunity after a rewarded banishment rewind', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'rewind-banishment', roleSeed: 32, publicSeed: 12 }
    )
    const dawn = openDayFlow({ ...run, day: 3, phase: 'dawn' })
    const table = recordSeasonCheckpoints(dawn, { ...dawn, phase: 'round-table', pot: 200 })
    const counted = resolveTable(
      { ...table, tableSway: null },
      commandToken(table),
      table.seats.map(({ id }) => ({
        voterId: id,
        targetId: id === run.humanId ? run.seats[1].id : run.humanId,
      }))
    )
    const banished = revealTable(counted, commandToken(counted))
    saveRun(localStorage, 'edition-local', banished)
    declarePlayerAge(28)
    recharge.request.mockResolvedValueOnce(true)
    render(<BetrayalsScreen />)

    const dialog = within(screen.getByRole('dialog', { name: 'A second chance' }))
    await clickAndSave(dialog.getByRole('button', { name: 'Rewind to dawn' }))
    expect(recharge.request).toHaveBeenCalledWith('betrayals_rewind')
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { id: run.id, day: dawn.day, phase: 'dawn', pot: dawn.pot },
    })
    await clickAndSave(screen.getByRole('button', { name: 'Go to Immunity Challenge' }))
    const saved = restoreRun(localStorage, 'edition-local')
    if (saved.status !== 'ready') throw new Error('Expected the replayed morning to save.')
    expect(saved.run.phase).toBe('immunity')
    expect(challengeContestantIds(saved.run)).toContain(run.humanId)
  })

  it('starts a Castle Roles preview with the requested human role', async () => {
    render(<BetrayalsScreen />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Castle Roles playtest' }), {
      target: { value: 'doctor' },
    })
    await clickAndSave(screen.getByRole('button', { name: 'Start season' }))
    await clickAndSave(screen.getByRole('button', { name: 'Skip season intro' }))
    const broadcast = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(broadcast.getByText('You are a Loyal.')).toBeVisible()
    expect(broadcast.getByText('Doctor · Ready')).toBeVisible()
  })

  it('keeps the Fatigued film queued until the challenge prize finishes banking', async () => {
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ roleCinematics: true }))
    prepareRoleCinematicMedia.mockResolvedValue({
      wide: '/armoury.webp',
      detail: '/council.webp',
      crown: '/crown.webp',
      shield: '/shield.webp',
    })
    const start = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off', castleRoles: true },
      { id: 'fatigued-prize', roleSeed: 32, publicSeed: 12, previewCastleRole: 'fatigued' }
    )
    const run = { ...start, phase: 'immunity' as const, pot: 150 }
    render(<BetrayalsScreen playtestRun={run} playtestSetup={{ challengeKey: 'quickTap' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Play Quick Tap Race' }))
    vi.useFakeTimers()
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Start competition' }))
      act(() => vi.advanceTimersByTime(3600))
    } finally {
      vi.useRealTimers()
    }
    await clickAndSave(await screen.findByRole('button', { name: 'Finish challenge' }))
    expect(
      await screen.findByRole('dialog', { name: 'Full Immunity' }, { timeout: 2500 })
    ).toBeVisible()
    expect(prepareRoleCinematicMedia).not.toHaveBeenCalled()
    const result = restoreRun(localStorage, run.id)
    if (result.status !== 'ready') throw new Error('Challenge result was not saved')
    const amount = result.run.pendingChallengePrize?.amount ?? 0
    expect(amount).toBeGreaterThan(0)
    expect(castleRoleFor(result.run, run.humanId)?.used).toMatchObject({
      roleId: 'fatigued',
      challenge: 'immunity',
    })

    await finishCinematic()
    const message = amount.toLocaleString('en-US') + ' Eyeros earned for the season pot'
    expect(screen.getByText(message)).toBeVisible()
    expect(prepareRoleCinematicMedia).not.toHaveBeenCalled()
    await clickAndSave(screen.getByRole('button', { name: 'Play: bank the challenge prize' }))
    const bankedMessage = amount.toLocaleString('en-US') + ' Eyeros added to the season pot'
    expect(screen.getByText(bankedMessage)).toBeVisible()
    expect(prepareRoleCinematicMedia).not.toHaveBeenCalled()
    const banked = restoreRun(localStorage, run.id)
    if (banked.status !== 'ready') throw new Error('Banked challenge prize was not saved')
    expect(banked.run.pot).toBe(run.pot + amount)
    expect(banked.run.pendingChallengePrize).toBeUndefined()

    const film = await screen.findByRole('dialog', { name: 'The Fatigued' }, { timeout: 2500 })
    expect(film).toHaveAttribute('data-role-cinematic', 'fatigued')
    expect(prepareRoleCinematicMedia.mock.calls).toEqual([['fatigued']])
    expect(screen.queryByText(bankedMessage)).toBeNull()
    fireEvent.click(within(film).getByRole('button', { name: 'Skip cinematic' }))
    expect(screen.getByRole('region', { name: 'Faux TV' })).toHaveTextContent('won Immunity')
  })

  it.each([
    ['loyal', 'Loyal'],
    ['betrayer', 'Betrayer'],
  ] as const)('keeps the own %s role visible after the reveal', (role, roleTitle) => {
    const run = startCastleRoleNight(role)
    saveRun(localStorage, 'edition-local', { ...run, phase: 'dawn' })
    const { container } = render(<BetrayalsScreen />)
    const shortcut = screen.getByRole('button', { name: 'View your Castle Role' })
    expect(shortcut).toHaveAttribute('data-role-shortcut', role)
    expect(container.querySelectorAll('[data-role-shortcut]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-role-sigil]')).toHaveLength(0)
    fireEvent.click(shortcut)
    const card = within(screen.getByRole('dialog', { name: 'Your Castle Role' }))
    expect(card.getByText(roleTitle)).toBeVisible()
    fireEvent.click(card.getByRole('button', { name: 'Close Castle Role' }))
    expect(screen.queryByRole('dialog', { name: 'Your Castle Role' })).not.toBeInTheDocument()
  })

  it('identifies a recruited player by current allegiance while keeping the retired role', () => {
    const run = startCastleRoleNight('extrasense')
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'dawn',
      private: {
        ...run.private,
        betrayers: [...run.private.betrayers, run.humanId],
        castleRoles: run.private.castleRoles?.map((card) =>
          card.guestId === run.humanId ? { ...card, status: 'retired' } : card
        ),
      },
    })
    render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'View your Castle Role' }))
    const card = within(screen.getByRole('dialog', { name: 'Your Castle Role' }))
    expect(card.getByText('Current allegiance: Betrayer')).toBeVisible()
    expect(card.getByText('Extrasense · Retired')).toBeVisible()
  })

  it('uses Extrasense through the roster, retains its private result, and offers it next night', async () => {
    const run = startCastleRoleNight('extrasense')
    const target = run.seats[1]
    const hasRole = Boolean(castleRoleFor(run, target.id))
    const firstView = render(<BetrayalsScreen />)
    const broadcast = within(screen.getByRole('region', { name: 'Faux TV' }))
    const roster = within(screen.getByRole('list', { name: 'Contestant roster' }))
    expect(broadcast.queryByRole('button')).toBeNull()
    expect(screen.getByRole('button', { name: 'Skip Extrasense and advance' })).toBeEnabled()
    expect(roster.getByRole('button', { name: /^Georgi/ })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(roster.getByRole('button', { name: new RegExp(`^${target.name}`) }))
    await clickAndSave(screen.getByRole('button', { name: 'Check for a Castle Role' }))
    const result = hasRole ? 'held a Castle Role' : 'held no Castle Role'
    expect(broadcast.getByText(`Night 2. ${target.name} ${result}.`)).toBeVisible()
    expect(broadcast.getByRole('heading', { name: 'Extrasense' })).toBeVisible()
    expect(broadcast.queryByText(nightBroadcast(run))).not.toBeInTheDocument()
    firstView.unmount()
    const sameNight = render(<BetrayalsScreen />)
    expect(screen.queryByRole('button', { name: 'Skip Extrasense and advance' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'View your Castle Role' }))
    const card = within(screen.getByRole('dialog', { name: 'Your Castle Role' }))
    expect(card.getByText('Current allegiance: Loyal')).toBeVisible()
    expect(card.getByText('Extrasense · Used tonight')).toBeVisible()
    expect(card.getByText(`Night 2. ${target.name} ${result}.`)).toBeVisible()
    sameNight.unmount()

    const saved = restoreRun(localStorage, 'edition-local')
    if (saved.status !== 'ready') throw new Error('Expected the saved Night 2 result')
    saveRun(localStorage, 'edition-local', { ...saved.run, day: 3 })
    render(<BetrayalsScreen />)
    expect(screen.getByRole('button', { name: 'Skip Extrasense and advance' })).toBeEnabled()
  })

  it('arms the Good Witch spell on the TV and casts it with Play', async () => {
    startCastleRoleNight('good-witch')
    render(<BetrayalsScreen />)
    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(tv.getByText('Good Witch')).toBeVisible()
    const dock = within(screen.getByRole('navigation', { name: 'Season actions' }))
    expect(dock.queryByRole('button', { name: 'Arm the spell' })).toBeNull()
    const arm = tv.getByRole('button', { name: 'Arm the spell', pressed: false })
    fireEvent.click(arm)
    expect(arm).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(arm)
    expect(dock.getByRole('button', { name: 'Skip power and advance' })).toBeEnabled()
    fireEvent.click(arm)
    await clickAndSave(dock.getByRole('button', { name: 'Cast sleep spell' }))
    expect(tv.getByText('Night 2. You stopped the Conclave.')).toBeVisible()
    expect(screen.queryByRole('dialog', { name: 'The Conclave' })).toBeNull()
    expect(dock.getByRole('button', { name: 'Open Dawn' })).toBeEnabled()
  })

  it('loads only the assigned role after the season opening and reveals it when offline', async () => {
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ roleCinematics: true }))
    prepareRoleCinematicMedia.mockRejectedValue(new Error('Offline'))
    render(<BetrayalsScreen />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Castle Roles playtest' }), {
      target: { value: 'doctor' },
    })
    await clickAndSave(screen.getByRole('button', { name: 'Start season' }))
    expect(prepareRoleCinematicMedia).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Skip season intro' }))
    expect(screen.getByText('Loading cinematics', { exact: true })).toBeVisible()
    expect(screen.queryByRole('region', { name: 'Faux TV' })).toBeNull()
    expect(await screen.findByText(/Doctor.*Ready/)).toBeVisible()
    expect(prepareRoleCinematicMedia.mock.calls).toEqual([['doctor']])
  })

  it('plays the Good Witch film after the spell commits and resumes the saved result', async () => {
    startCastleRoleNight('good-witch')
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ roleCinematics: true }))
    prepareRoleCinematicMedia.mockResolvedValue({
      wide: '/opening.webp',
      detail: '/room.webp',
      front: '/front.webp',
    })
    render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Arm the spell' }))
    expect(prepareRoleCinematicMedia).not.toHaveBeenCalled()
    await clickAndSave(screen.getByRole('button', { name: 'Cast sleep spell' }))
    const film = await screen.findByRole('dialog', { name: 'Good Witch' })
    expect(film).toHaveAttribute('data-role-cinematic', 'good-witch')
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: {
        phase: 'night-resolved',
        private: { pendingNight: { castleEffect: { kind: 'good-witch' } } },
      },
    })
    fireEvent.click(within(film).getByRole('button', { name: 'Skip cinematic' }))
    expect(screen.getByText('Night 2. You stopped the Conclave.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Open Dawn' })).toBeEnabled()
    expect(prepareRoleCinematicMedia.mock.calls).toEqual([['good-witch']])
  })

  it.each(['no entitlement', 'reduced motion'])(
    'keeps the spell playable with %s',
    async (mode) => {
      startCastleRoleNight('good-witch')
      commerce.dramaMode = mode !== 'no entitlement'
      localStorage.setItem(
        'betrayals.preferences.v1',
        JSON.stringify({ roleCinematics: true, reducedMotion: mode === 'reduced motion' })
      )
      render(<BetrayalsScreen />)
      fireEvent.click(screen.getByRole('button', { name: 'Arm the spell' }))
      await clickAndSave(screen.getByRole('button', { name: 'Cast sleep spell' }))
      expect(screen.getByText('Night 2. You stopped the Conclave.')).toBeVisible()
      expect(prepareRoleCinematicMedia).not.toHaveBeenCalled()
    }
  )

  it('uses Play to skip the Illusionist while keeping the decoy available', async () => {
    const run = startCastleRoleNight('illusionist')
    render(<BetrayalsScreen />)
    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(tv.getByText('Illusionist')).toBeVisible()
    const dock = within(screen.getByRole('navigation', { name: 'Season actions' }))
    expect(dock.queryByRole('button', { name: 'Ready the decoy' })).toBeNull()
    const decoy = tv.getByRole('button', { name: 'Ready the decoy' })
    fireEvent.click(decoy)
    expect(dock.getByRole('button', { name: 'Redirect the letter' })).toBeEnabled()
    fireEvent.click(decoy)
    await clickAndSave(dock.getByRole('button', { name: 'Skip power and advance' }))
    const saved = restoreRun(localStorage, 'edition-local')
    if (saved.status !== 'ready') throw new Error('Expected the saved Night result')
    expect(castleRoleFor(saved.run, run.humanId)).toMatchObject({ status: 'ready', passedDay: 2 })
  })

  it('lets Columbus select exactly five portraits and shows the private result', async () => {
    const run = startCastleRoleNight('columbus')
    render(<BetrayalsScreen />)
    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    const cast = within(screen.getByRole('region', { name: 'Cast seats' }))
    const group = run.seats.slice(1, 6)
    const first = cast.getByRole('button', { name: new RegExp(`^${group[0].name}`) })
    fireEvent.click(first)
    expect(cast.getByText(group[0].name).closest('button')).toBe(first)
    expect(screen.getByRole('button', { name: 'Check the Columbus group' })).toBeDisabled()
    fireEvent.click(first)
    expect(screen.getByRole('button', { name: 'Skip Columbus and advance' })).toBeEnabled()
    for (const guest of group)
      fireEvent.click(cast.getByRole('button', { name: new RegExp(`^${guest.name}`) }))
    expect(tv.getByText(/5\/5 selected/)).toBeVisible()
    await clickAndSave(screen.getByRole('button', { name: 'Check the Columbus group' }))
    expect(tv.getByText(/Betrayer.*in your group/)).toBeVisible()
    const saved = restoreRun(localStorage, 'edition-local')
    if (saved.status !== 'ready') throw new Error('Expected a saved Columbus reading')
    expect(castleRoleFor(saved.run, run.humanId)?.used).toMatchObject({
      roleId: 'columbus',
      guestIds: group.map(({ id }) => id),
    })
  })

  it('reveals only the original shield winners after a completed ad', async () => {
    const opening = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'peek-at-shields', roleSeed: 32, publicSeed: 12 }
    )
    const run = { ...opening, phase: 'safety' as const }
    const eligible = challengeContestantIds(run)
    const [first, second, other] = run.seats.filter(
      ({ id }) => id !== run.humanId && eligible.includes(id) && !run.private.betrayers.includes(id)
    )
    const awarded = resolveChallenge(
      run,
      commandToken(run),
      eligible.map((contestantId) => ({
        contestantId,
        score: contestantId === first.id ? 3 : contestantId === second.id ? 2 : 1,
        potContribution: 0,
      }))
    )
    saveRun(localStorage, 'edition-local', {
      ...awarded,
      presentation: ['safety-results'],
    })
    recharge.request.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const view = render(<BetrayalsScreen />)
    const results = within(screen.getByRole('dialog', { name: 'Safety Challenge results' }))
    const reveal = results.getByRole('button', { name: 'Watch ad to reveal shield winners' })
    expect(results.getByRole('button', { name: 'Continue' })).toBeEnabled()
    expect(results.queryByRole('rowheader', { name: first.name })).toBeNull()
    expect(recharge.request).not.toHaveBeenCalled()

    await clickAndSave(reveal)
    expect(recharge.request).toHaveBeenLastCalledWith('betrayals_reveal_shield_winners')
    expect(results.queryByRole('rowheader', { name: first.name })).toBeNull()
    expect(results.getByRole('button', { name: 'Continue' })).toBeEnabled()

    await clickAndSave(reveal)
    expect(results.getByRole('rowheader', { name: first.name })).toBeVisible()
    expect(results.getByRole('rowheader', { name: second.name })).toBeVisible()
    expect(results.queryByRole('rowheader', { name: other.name })).toBeNull()
    expect(results.queryByRole('button', { name: 'Watch ad to reveal shield winners' })).toBeNull()

    view.unmount()
    render(<BetrayalsScreen />)
    const reopened = within(screen.getByRole('dialog', { name: 'Safety Challenge results' }))
    expect(reopened.getByRole('rowheader', { name: first.name })).toBeVisible()
    expect(reopened.getByRole('rowheader', { name: second.name })).toBeVisible()
    expect(recharge.request).toHaveBeenCalledTimes(2)
  })

  it.each(['uses', 'skips'] as const)(
    '%s the Mayor power with Play at the Table',
    async (choice) => {
      const run = startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off', castleRoles: true },
        { id: 'castle-role-mayor', roleSeed: 32, publicSeed: 12, previewCastleRole: 'mayor' }
      )
      saveRun(localStorage, 'edition-local', { ...run, phase: 'round-table', tableSway: null })
      render(<BetrayalsScreen />)
      const broadcast = within(screen.getByRole('region', { name: 'Faux TV' }))
      expect(broadcast.getByText(/Select a guest for a double vote/)).toBeVisible()
      expect(broadcast.queryByRole('button')).toBeNull()
      const target = run.seats[1]
      const portrait = screen.getByRole('button', { name: new RegExp(`^${target.name}`) })
      fireEvent.click(portrait)
      const doubleVote = screen.getByRole('button', { name: 'Lock double vote' })
      if (choice === 'uses') {
        await clickAndSave(doubleVote)
      } else {
        fireEvent.click(portrait)
        await clickAndSave(
          screen.getByRole('button', { name: 'Skip Mayor power and open regular ballot' })
        )
        expect(screen.getByRole('button', { name: 'Lock vote' })).toBeDisabled()
        fireEvent.click(portrait)
        await clickAndSave(screen.getByRole('button', { name: 'Lock vote' }))
      }
      const saved = restoreRun(localStorage, 'edition-local')
      if (saved.status !== 'ready') throw new Error('Expected a saved first ballot')
      const ballot = saved.run.tableCount?.ballots.find(({ voterId }) => voterId === run.humanId)
      expect(ballot).toMatchObject({ targetId: target.id })
      expect(ballot?.weight ?? 1).toBe(choice === 'uses' ? 2 : 1)
    }
  )

  it('directs the Politician’s vote from the faux TV and the roster', async () => {
    const run = {
      ...startCastleRoleNight('politician'),
      phase: 'round-table' as const,
      tableSway: null,
    }
    saveRun(localStorage, 'edition-local', run)
    render(<BetrayalsScreen />)
    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    const dock = within(screen.getByRole('navigation', { name: 'Season actions' }))
    const [voter, target] = run.seats.slice(1)
    fireEvent.click(tv.getByRole('button', { name: 'Direct a vote' }))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${voter.name}`) }))
    fireEvent.click(dock.getByRole('button', { name: 'Choose the voter' }))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${target.name}`) }))
    await clickAndSave(dock.getByRole('button', { name: 'Confirm voting instruction' }))
    const saved = restoreRun(localStorage, 'edition-local')
    if (saved.status !== 'ready') throw new Error('Expected a saved voting instruction')
    expect(castleRoleFor(saved.run, run.humanId)?.used).toMatchObject({
      roleId: 'politician',
      voterId: voter.id,
      targetId: target.id,
    })
  })

  it.each(['pass', 'protect'] as const)(
    'uses Play to %s at Night as the Doctor',
    async (choice) => {
      const run = startCastleRoleNight('doctor')
      render(<BetrayalsScreen />)
      const broadcast = within(screen.getByRole('region', { name: 'Faux TV' }))
      expect(broadcast.queryByRole('button')).toBeNull()
      const target = run.seats[1]
      if (choice === 'protect') {
        const portrait = screen.getByRole('button', { name: new RegExp('^' + target.name) })
        fireEvent.click(portrait)
        expect(screen.getByRole('button', { name: 'Confirm protection and advance' })).toBeEnabled()
        fireEvent.click(portrait)
        expect(screen.getByRole('button', { name: 'Skip protection and advance' })).toBeEnabled()
        fireEvent.click(portrait)
      }
      await clickAndSave(
        screen.getByRole('button', {
          name:
            choice === 'protect' ? 'Confirm protection and advance' : 'Skip protection and advance',
        })
      )
      const saved = restoreRun(localStorage, 'edition-local')
      expect(saved).toMatchObject({ status: 'ready', run: { phase: 'night-resolved' } })
      if (saved.status !== 'ready') throw new Error('Expected the Night result')
      const role = castleRoleFor(saved.run, run.humanId)
      if (choice === 'protect')
        expect(role?.used).toMatchObject({ targetId: target.id, day: run.day })
      else expect(role?.passedDay).toBe(run.day)
    }
  )

  it('puts a private invitation ahead of the spent Doctor card', () => {
    const run = startCastleRoleNight('doctor')
    const warded = resolveNightCastleRole(run, commandToken(run), run.humanId)
    expect(castleRoleFor(warded, run.humanId)?.used?.roleId).toBe('doctor')
    const departed = warded.private.betrayers.slice(1)
    saveRun(localStorage, 'edition-local', {
      ...warded,
      seats: warded.seats.map((seat) =>
        departed.includes(seat.id) ? { ...seat, exit: { cause: 'banished', day: 1 } } : seat
      ),
      private: { ...warded.private, humanRecruitmentOffered: true },
    })

    render(<BetrayalsScreen />)
    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(tv.getByText('A sealed invitation')).toBeVisible()
    expect(tv.getByText(/If you decline, you leave the castle/)).toBeVisible()
    expect(tv.queryByText(/You warded/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Decline and leave' })).toBeEnabled()
  })

  it('retries a first-season beat without advancing or applying an unsaved choice', async () => {
    vi.spyOn(accountConfig, 'isPlayerSignInConfigured').mockReturnValue(true)
    vi.spyOn(playerSignIn, 'getCurrentPlayerAccount').mockResolvedValue(null)
    sessionStorage.setItem('betrayals.observatoryOpening.v1', 'true')
    const openAccount = vi.fn()
    render(
      <BetrayalsScreen
        profiles={{
          player: { id: 'welcome-profile', name: 'Georgi', portrait: '/georgi.webp' },
          openProfile: vi.fn(),
          openAccount,
          openDressingRoom: vi.fn(),
        }}
      />
    )
    const start = screen.getByRole('button', { name: 'Start season' })
    await waitFor(() => expect(start).toBeEnabled())
    expect(screen.queryByText(/Sign in before starting/)).not.toBeInTheDocument()
    await clickAndSave(start)
    const offer = screen.getByRole('dialog', { name: 'Your free first-season upgrade' })
    expect(offer).toHaveTextContent('Reality Mode and Drama Mode for free')
    expect(offer).toHaveTextContent('this season starts without the free upgrade')
    await clickAndSave(within(offer).getByRole('button', { name: 'Sign in' }))
    expect(openAccount).toHaveBeenCalledExactlyOnceWith('welcome')
    await clickAndSave(start)
    await clickAndSave(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    const confirmation = screen.getByRole('dialog', { name: 'Start without the free upgrade?' })
    expect(confirmation).toHaveTextContent('Starting now skips the free upgrade for this season')
    expect(restoreRun(localStorage, 'profile-welcome-profile').status).toBe('empty')
    await clickAndSave(within(confirmation).getByRole('button', { name: 'Start standard season' }))
    const before = restoreRun(localStorage, 'profile-welcome-profile')
    expect(before).toMatchObject({
      status: 'ready',
      run: { firstSeasonOpening: { beat: 'approach' } },
    })
    vi.spyOn(durablePersistence, 'flushDurablePersistence').mockResolvedValueOnce(false)
    await clickAndSave(screen.getByRole('button', { name: 'Skip season intro' }))
    expect(screen.getByText('This device could not save your progress.')).toBeVisible()
    expect(restoreRun(localStorage, 'profile-welcome-profile')).toEqual(before)
    await clickAndSave(screen.getByRole('button', { name: 'Retry save' }))
    expect(screen.getByRole('heading', { name: 'The Great Hall' })).toBeVisible()
    expect(restoreRun(localStorage, 'profile-welcome-profile')).toMatchObject({
      status: 'ready',
      run: { firstSeasonOpening: { beat: 'greeting' } },
    })
  })

  it('starts the first-season opening when the build has no account sign-in service', async () => {
    vi.spyOn(accountConfig, 'isPlayerSignInConfigured').mockReturnValue(false)
    const account = vi.spyOn(playerSignIn, 'getCurrentPlayerAccount')
    sessionStorage.setItem('betrayals.observatoryOpening.v1', 'true')
    render(
      <BetrayalsScreen
        profiles={{
          player: { id: 'local-opening', name: 'Guest', portrait: '/guest.webp' },
          openProfile: vi.fn(),
          openAccount: vi.fn(),
          openDressingRoom: vi.fn(),
        }}
      />
    )
    await clickAndSave(screen.getByRole('button', { name: 'Start season' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(account).not.toHaveBeenCalled()
    await clickAndSave(screen.getByRole('button', { name: 'Skip season intro' }))
    expect(screen.getByRole('heading', { name: 'The Great Hall' })).toBeVisible()
  })

  it('opens the paired Home Hub destinations from a profile', () => {
    const openDressingRoom = vi.fn()
    const openProfile = vi.fn()
    sessionStorage.setItem('betrayals.observatoryOpening.v1', 'true')
    render(
      <BetrayalsScreen
        profiles={{
          player: { id: 'intro-profile', name: 'Georgi', portrait: '/georgi.webp' },
          openProfile,
          openAccount: vi.fn(),
          openDressingRoom,
        }}
      />
    )

    expect(screen.getByRole('button', { name: 'Start season' })).toBeVisible()
    const profileCompass = screen.getByRole('button', { name: 'Profile' })
    expect(profileCompass).toHaveClass('betrayals-home__compass')
    fireEvent.click(profileCompass)
    expect(openProfile).toHaveBeenCalledOnce()
    const shortcuts = within(screen.getByRole('navigation', { name: 'Game controls' }))
    expect(shortcuts.queryByRole('button', { name: 'Profile' })).toBeNull()
    expect(shortcuts.getAllByRole('button')).toHaveLength(5)
    expect(screen.getByRole('link', { name: 'Report a bug' })).toHaveAttribute(
      'href',
      expect.stringContaining('mailto:kolequant@gmail.com')
    )
    expect(screen.getByRole('button', { name: 'Players' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Share The Big Eye' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Achievements' }))
    const achievements = within(screen.getByRole('dialog', { name: 'Achievements' }))
    expect(achievements.getByRole('heading', { name: 'Hall of Fame' })).toBeVisible()
    expect(achievements.getByText('Enter the castle').parentElement).toHaveTextContent('Locked')
    fireEvent.click(achievements.getByRole('button', { name: 'Eyeros rewards' }))
    expect(achievements.getByText('Win the season').parentElement).toHaveTextContent(
      'Your share of the season pot'
    )
    fireEvent.click(achievements.getByRole('button', { name: 'Close achievements' }))

    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    const help = within(screen.getByRole('dialog', { name: 'How to play' }))
    expect(help.getByRole('button', { name: 'Replay season tutorial' })).toBeVisible()
    fireEvent.click(help.getByRole('button', { name: 'Read the rules' }))
    const rules = within(screen.getByRole('dialog', { name: 'Rules' }))
    expect(rules.getByRole('heading', { name: 'The Castle Handbook' })).toBeVisible()
    const bookmarks = within(rules.getByRole('navigation', { name: 'Handbook chapters' }))
    expect(bookmarks.getByRole('button', { name: 'Loyals', pressed: true })).toBeVisible()
    const loyal = rules.getByRole('article', { name: 'The Loyal' })
    expect(loyal).toHaveTextContent('Survive until every Betrayer is out of the castle.')
    expect(loyal).toHaveTextContent('An offer to change allegiance may arrive before the finale.')
    fireEvent.click(bookmarks.getByRole('button', { name: 'Betrayers' }))
    const betrayer = rules.getByRole('article', { name: 'The Betrayer' })
    expect(betrayer).toHaveTextContent('A new season starts with 3 Betrayers')
    expect(betrayer).toHaveTextContent('meet in the secret Conclave')
    expect(betrayer).toHaveTextContent(
      'A lone Betrayer may send an ultimatum while at least 10 guests remain'
    )
    expect(betrayer).toHaveTextContent('both vote on a murder that night')
    expect(betrayer).not.toHaveTextContent(/\b4\b|\bfour\b/i)
    fireEvent.click(bookmarks.getByRole('button', { name: 'The Season' }))
    expect(rules.getByRole('article', { name: 'A Day in the Castle' })).toHaveTextContent(
      'Safety Challenge'
    )
    fireEvent.click(bookmarks.getByRole('button', { name: 'Specials' }))
    const specials = within(rules.getByRole('article', { name: 'Specials' }))
    expect(specials.getByRole('heading', { name: 'Drama Mode' })).toBeVisible()
    expect(specials.getByText(/Each new season deals 4 compatible Castle Roles/)).toBeVisible()
    expect(specials.queryByText(/^\d+%$/)).not.toBeInTheDocument()
    expect(specials.getByText(/A Night Shield protects against the Conclave/)).toBeVisible()
    expect(specials.queryByText(/Public Shield/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close rules' }))

    fireEvent.click(screen.getByRole('button', { name: 'Store' }))
    const store = within(screen.getByRole('dialog', { name: 'Store' }))
    expect(store.getByRole('button', { name: 'View VIP benefits' })).toBeVisible()
    expect(store.getByRole('button', { name: 'Feature unlocks' })).toBeVisible()
    fireEvent.click(store.getByRole('button', { name: /The changing room/ }))
    expect(openDressingRoom).toHaveBeenCalledWith()
  })

  it('moves tutorial spotlights with the real opening and can replay them without resetting the season', async () => {
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    const run = openDayFlow(
      startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off', castleRoles: true },
        { id: 'tutorial-season', roleSeed: 32, publicSeed: 12 }
      )
    )
    saveRun(localStorage, 'edition-local', run)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      return this.matches(
        '.betrayals-broadcast, .betrayals-role-shortcut, .betrayals-dock__play, .minigame-rules-btn-start, [data-target="incoming"], [data-target="settings"]'
      )
        ? new DOMRect(140, 540, 80, 48)
        : new DOMRect()
    })
    render(<BetrayalsScreen />)

    const spot = (title: string | RegExp) => screen.findByRole('heading', { name: title })
    await spot('The Big Eye TV')
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    next()
    await spot('Review your Castle Role')
    fireEvent.click(screen.getByRole('button', { name: 'View your Castle Role' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close Castle Role' }))
    await spot('Adjust Drama Mode')
    next()
    await spot('Move the season forward')
    await clickAndSave(screen.getByRole('button', { name: 'Play: open Day 1' }))
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { id: run.id, phase: 'dawn' },
    })

    expect(await screen.findByRole('complementary', { name: 'Season tutorial' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Skip tutorial' }))
    expect(screen.queryByRole('complementary', { name: 'Season tutorial' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    await clickAndSave(screen.getByRole('button', { name: 'Save for later' }))
    const savedBreakfast = restoreRun(localStorage, 'edition-local')
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    fireEvent.click(screen.getByRole('button', { name: 'Replay season tutorial' }))
    expect(restoreRun(localStorage, 'edition-local')).toEqual(savedBreakfast)

    fireEvent.click(screen.getByRole('button', { name: 'Continue season' }))
    expect(await screen.findByRole('complementary', { name: 'Season tutorial' })).toBeVisible()
    await clickAndSave(screen.getByRole('button', { name: 'Go to Immunity Challenge' }))
    await spot('Play for Full Immunity')
    const immunityTip = screen.getByRole('complementary', { name: 'Season tutorial' })
    expect(immunityTip).toHaveTextContent('The winner is safe at the Round Table and at night.')
    fireEvent.click(screen.getByRole('button', { name: 'Play Majority Rules' }))
    await spot('Read the challenge rules')
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { id: run.id, phase: 'immunity' },
    })
  })

  it.each([
    ['older tutorial progress', false],
    ['the device-level tutorial opt-out on a new profile', true],
  ])('shows the Great Hall guide despite %s and resumes it on reload', async (_, namedProfile) => {
    const profiles = namedProfile
      ? {
          player: { id: 'welcome-smoke', name: 'Georgi', portrait: '/georgi.webp' },
          openProfile: vi.fn(),
          openAccount: vi.fn(),
          openDressingRoom: vi.fn(),
        }
      : undefined
    const saveScope = namedProfile ? 'profile-welcome-smoke' : 'edition-local'
    localStorage.setItem(
      'betrayals.preferences.v1',
      JSON.stringify({ reducedMotion: true, tutorialOn: !namedProfile })
    )
    localStorage.setItem(
      'betrayals.tutorial.v1:edition-local',
      JSON.stringify(['loyal', 'betrayer', 'role-details', 'opening-play'])
    )
    const started = openDayFlow(
      startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: 'great-hall-guide', roleSeed: 32, publicSeed: 12, opening: firstSeasonOpening() }
      )
    )
    const blackout = advanceOpening(started, commandToken(started), { kind: 'skip' })
    const incident = advanceOpening(blackout, commandToken(blackout), { kind: 'continue' })
    const role = advanceOpening(incident, commandToken(incident), { kind: 'continue' })
    saveRun(localStorage, saveScope, role)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      return this.matches('.betrayals-broadcast, .betrayals-role-shortcut, .betrayals-dock__play')
        ? new DOMRect(140, 540, 80, 48)
        : new DOMRect()
    })

    const opening = render(<BetrayalsScreen profiles={profiles} />)
    expect(await screen.findByRole('heading', { name: 'The Big Eye TV' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('heading', { name: 'Review your role' })).toBeVisible()
    opening.unmount()

    const resumed = render(<BetrayalsScreen profiles={profiles} />)
    expect(await screen.findByRole('heading', { name: 'Review your role' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'The Big Eye TV' })).toBeNull()
    expect(restoreRun(localStorage, saveScope)).toMatchObject({
      status: 'ready',
      run: { id: role.id, revision: role.revision, phase: 'role-reveal' },
    })
    if (namedProfile) {
      fireEvent.click(screen.getByRole('button', { name: 'Skip tutorial' }))
      resumed.unmount()
      render(<BetrayalsScreen profiles={profiles} />)
      expect(screen.queryByRole('complementary', { name: 'Season tutorial' })).toBeNull()
    }
  })

  it('spots the voting control inside the Round Table dialog and the roster after it closes', async () => {
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'tutorial-round-table', roleSeed: 32, publicSeed: 12 }
    )
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'round-table',
      dayFlow: { day: 1, castleDay: true },
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      return this.matches('.round-table-room__vote, .betrayals-cast, .betrayals-dock__play')
        ? new DOMRect(40, 440, 104, 60)
        : new DOMRect()
    })
    render(<BetrayalsScreen />)

    const table = within(await screen.findByRole('dialog', { name: 'Round Table' }))
    expect(await table.findByRole('heading', { name: 'Hear the cases' })).toBeVisible()
    await clickAndSave(table.getByRole('button', { name: 'Voting' }))
    expect(await screen.findByRole('heading', { name: 'Choose someone to banish' })).toBeVisible()

    const ballotTip = screen.getByRole('complementary', { name: 'Season tutorial' })
    expect(ballotTip).toHaveTextContent(
      'Guests with Full Immunity are safe from the Round Table vote.'
    )

    const roster = within(screen.getByRole('list', { name: 'Contestant roster' }))
    const eligible = roster
      .getAllByRole('button')
      .find((button) => !button.hasAttribute('aria-disabled'))!
    fireEvent.click(eligible)
    expect(await screen.findByRole('heading', { name: 'Cast your Round Table vote' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Lock vote' })).toBeEnabled()
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { phase: 'round-table' },
    })
  })

  it('opens the profile Wallet through the Store with real activity and a profile destination', () => {
    const openProfile = vi.fn()
    const openWalletProfile = vi.fn()
    sessionStorage.setItem('betrayals.observatoryOpening.v1', 'true')
    render(
      <BetrayalsScreen
        profiles={{
          player: { id: 'wallet-profile', name: 'Georgi', portrait: '/georgi.webp' },
          wallet: {
            balance: 4250,
            transactions: [
              {
                id: 'social-reward',
                amount: 50,
                label: 'Social action',
                source: 'season_reward',
                createdAt: '2026-11-23T12:00:00Z',
              },
            ],
            claimRewards: vi.fn().mockResolvedValue(true),
            spend: vi.fn().mockResolvedValue('paid'),
          },
          openProfile,
          openWalletProfile,
          openAccount: vi.fn(),
          openDressingRoom: vi.fn(),
        }}
      />
    )

    expect(screen.queryByRole('button', { name: /Open wallet/i })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Store' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open wallet, 4,250 Eyeros' }))
    const wallet = within(screen.getByRole('dialog', { name: 'Wallet' }))
    expect(wallet.getByLabelText('4,250 Eyeros available')).toBeVisible()
    expect(wallet.getByRole('heading', { name: 'Recent activity' })).toBeVisible()
    expect(wallet.getByText('Social action')).toBeVisible()
    expect(wallet.queryByRole('region', { name: 'Store overview' })).toBeNull()
    fireEvent.click(wallet.getByRole('button', { name: 'Open profile: Georgi' }))
    expect(openWalletProfile).toHaveBeenCalledOnce()
    expect(openProfile).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Store' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open wallet, 4,250 Eyeros' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to store' }))
    const store = within(screen.getByRole('dialog', { name: 'Store' }))
    expect(store.getByRole('button', { name: 'View VIP benefits' })).toBeVisible()
  })

  it('uses the Wallet return destination when no profile is selected', () => {
    const openProfile = vi.fn()
    const openWalletProfile = vi.fn()
    sessionStorage.setItem('betrayals.observatoryOpening.v1', 'true')
    render(
      <BetrayalsScreen
        profiles={{
          openProfile,
          openWalletProfile,
          openAccount: vi.fn(),
          openDressingRoom: vi.fn(),
        }}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Store' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open wallet, 0 Eyeros' }))
    const wallet = within(screen.getByRole('dialog', { name: 'Wallet' }))
    fireEvent.click(wallet.getByRole('button', { name: 'Choose a profile' }))
    expect(openWalletProfile).toHaveBeenCalledOnce()
    expect(openProfile).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('saves six Social Energy only after a completed ad', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'rewarded-energy', roleSeed: 28, publicSeed: 823 }
    )
    const wallet = { day: 1, energy: 0, energySpent: 5, influence: 12, info: 50 }
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'social',
      socialWallets: { ...run.socialWallets, [run.humanId]: wallet },
    })
    recharge.request.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: /^Social/ }))
    const social = within(screen.getByRole('dialog', { name: 'Social' }))
    const watch = social.getByRole('button', { name: 'Watch ad for +6 Energy' })
    await clickAndSave(watch)
    expect(social.getByLabelText('Energy: 0')).toBeVisible()
    await clickAndSave(watch)
    expect(recharge.request).toHaveBeenLastCalledWith('betrayals_social_energy_recharge')
    expect(social.getByLabelText('Energy: 6')).toBeVisible()
    expect(social.queryByRole('button', { name: 'Watch ad for +6 Energy' })).toBeNull()
    const saved = restoreRun(localStorage, 'edition-local')
    expect(saved.status === 'ready' && saved.run.socialWallets?.human).toEqual({
      ...wallet,
      energy: 6,
    })
  })

  it('shows the Incoming wallet and adds five Energy only after a completed ad', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'inbox-energy', roleSeed: 32, publicSeed: 12 }
    )
    const day = openDayFlow({
      ...run,
      phase: 'dawn',
      day: 2,
      dayFlow: { day: 2, delivery: { kind: 'meeting', guestId: run.seats[1].id } },
    })
    const wallet = { day: day.day, energy: 0, energySpent: 5, influence: 12, info: 50 }
    saveRun(localStorage, 'edition-local', {
      ...day,
      socialWallets: { ...day.socialWallets, [day.humanId]: wallet },
    })
    recharge.request.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: /^Inbox/ }))
    const inbox = within(screen.getByRole('dialog', { name: 'Incoming interactions' }))
    const balances = within(inbox.getByRole('group', { name: 'Social resources' }))
    expect(inbox.queryByRole('button', { name: 'Watch ad for +5 Energy' })).toBeNull()
    expect(balances.getByText(/Energy: 0/)).toBeVisible()
    expect(balances.getByText(/Influence: 12/)).toBeVisible()
    expect(balances.getByText(/Info: 50/)).toBeVisible()
    const blockedReply = inbox.getByRole('button', { name: /^Keep the breakfast appointment/ })
    expect(within(blockedReply).queryByText('Requires 1 Energy.')).toBeNull()
    fireEvent.click(blockedReply)
    const shortage = screen.getByRole('dialog', { name: 'Out of Energy' })
    const watch = within(shortage).getByRole('button', { name: 'Watch ad for +5 Energy' })
    await clickAndSave(watch)
    expect(balances.getByText(/Energy: 0/)).toBeVisible()
    await clickAndSave(watch)
    expect(recharge.request).toHaveBeenLastCalledWith('betrayals_social_energy_recharge')
    expect(balances.getByText(/Energy: 5/)).toBeVisible()
    expect(shortage).not.toBeInTheDocument()
    expect(blockedReply).toBeEnabled()
    const saved = restoreRun(localStorage, 'edition-local')
    expect(saved.status === 'ready' && saved.run.socialWallets?.human).toEqual({
      ...wallet,
      energy: 5,
    })
  })

  it('opens the season log for free and keeps the My Pulse and full-profile upgrades available', async () => {
    Object.assign(commerce, {
      vip: false,
      myPulse: false,
      realityMode: false,
      noAds: false,
      paidLooks: false,
    })
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'free-access', roleSeed: 28, publicSeed: 823 }
    )
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'social',
      activity: [
        { day: 1, kind: 'season', text: 'The season began with 25 guests.' },
        { day: 1, kind: 'conversation', text: 'You made a private voting agreement.' },
      ],
    })
    render(<BetrayalsScreen />)
    expect(screen.queryByRole('button', { name: /Open Wallet,/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Open Store' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Open season log' }))
    const journal = within(screen.getByRole('dialog', { name: 'Season log' }))
    expect(journal.getByText('The season began with 25 guests.')).toBeVisible()
    expect(journal.queryByText('You made a private voting agreement.')).toBeNull()
    expect(journal.queryByRole('button', { name: 'Intel' })).toBeNull()
    fireEvent.click(journal.getByRole('button', { name: 'Unlock My Pulse' }))
    const store = within(screen.getByRole('dialog', { name: 'Store' }))
    expect(store.getByRole('button', { name: 'Explore My Pulse' })).toBeVisible()
    fireEvent.click(store.getByRole('button', { name: 'Close store' }))
    fireEvent.click(screen.getByRole('button', { name: /^Social/ }))
    const social = within(screen.getByRole('dialog', { name: 'Social' }))
    const guest = run.seats[1]
    fireEvent.click(
      within(social.getByRole('region', { name: 'Player roster' })).getByRole('button', {
        name: new RegExp(guest.name),
      })
    )
    const guestProfile = social.getByText('Profile traits', { exact: true }).closest('details')
    expect(guestProfile).not.toHaveAttribute('open')
    fireEvent.click(social.getByRole('button', { name: /Build trust/ }))
    await clickAndSave(social.getByRole('button', { name: 'Execute' }))
    const saved = restoreRun(localStorage, 'edition-local')
    expect(saved.status === 'ready' && saved.run.social?.at(-1)?.kind).toBe('rapport')
    fireEvent.click(social.getByText('Profile traits', { exact: true }))
    const profile = within(social.getByRole('region', { name: `${guest.name} profile traits` }))
    expect(profile.queryByText('Openness')).toBeNull()
    expect(profile.getAllByRole('img', { name: /locked for Reality Mode or VIP/ })).toHaveLength(5)
    expect(profile.queryByRole('meter')).toBeNull()
    expect(profile.getByRole('button', { name: 'Unlock with Reality Mode or VIP' })).toBeVisible()
    expect(social.getByRole('region', { name: 'Social actions' })).toBeVisible()
    expect(social.getByRole('button', { name: /Build trust/ })).toBeVisible()
    fireEvent.click(profile.getByRole('button', { name: 'Unlock with Reality Mode or VIP' }))
    expect(screen.getByRole('dialog', { name: 'Store' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Explore Reality Mode' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Close store' }))

    fireEvent.click(screen.getByRole('button', { name: 'Open Store' }))
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Store' })).getByRole('button', {
        name: /Open wallet, 0 Eyeros/i,
      })
    )
    const wallet = within(screen.getByRole('dialog', { name: 'Wallet' }))
    expect(wallet.getByRole('button', { name: 'Top up Eyeros' })).toBeVisible()
    expect(wallet.queryByRole('button', { name: 'Explore Reality Mode' })).toBeNull()
    fireEvent.click(wallet.getByRole('button', { name: 'Close wallet' }))

    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    await clickAndSave(screen.getByRole('button', { name: 'Save for later' }))
    expect(screen.getByRole('button', { name: 'Continue season' })).toBeVisible()
    expect(screen.getByRole('main')).not.toHaveTextContent(/Day\s+1\s*·\s*Social/)
    fireEvent.click(screen.getByRole('button', { name: 'Store' }))
    expect(screen.getByRole('button', { name: 'Explore VIP' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Explore My Pulse' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close store' }))

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Explore Reality Mode in the Store' }))
    const reality = screen.getByRole('button', { name: 'Explore Reality Mode' })
    expect(reality.closest('article')).toHaveClass('is-targeted')
    fireEvent.click(reality)
    const realityDetails = within(screen.getByRole('dialog', { name: 'Reality Mode' }))
    expect(realityDetails.queryByRole('button', { name: 'Explore VIP' })).toBeNull()
  })

  it('recovers a pending shield by saving one wallet debit before granting protection', async () => {
    const original = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'recover-shield', roleSeed: 28, publicSeed: 823 }
    )
    const night = {
      ...original,
      phase: 'night' as const,
      private: {
        ...original.private,
        betrayers: original.seats.slice(1, 4).map(({ id }) => id),
        nightShieldIds: [],
      },
    }
    const pending = preparePaidNightShieldPurchase(night, commandToken(night), 4_000)
    expect(pending.economy?.paidNightShields[0].status).toBe('pending')
    saveRun(localStorage, 'profile-shield-profile', pending)
    let finishDebit!: (result: 'paid') => void
    const spend = vi.fn(
      () =>
        new Promise<'paid'>((resolve) => {
          finishDebit = resolve
        })
    )
    render(
      <BetrayalsScreen
        profiles={{
          player: { id: 'shield-profile', name: 'Georgi', portrait: '/georgi.webp' },
          wallet: { balance: 4_000, claimRewards: vi.fn().mockResolvedValue(true), spend },
          openProfile: vi.fn(),
          openAccount: vi.fn(),
          openDressingRoom: vi.fn(),
        }}
      />
    )
    await waitFor(() => expect(spend).toHaveBeenCalledTimes(1))
    const beforeDebit = restoreRun(localStorage, 'profile-shield-profile')
    expect(
      beforeDebit.status === 'ready' && beforeDebit.run.economy?.paidNightShields[0].status
    ).toBe('pending')
    await act(async () => {
      finishDebit('paid')
    })
    await waitFor(() => {
      const after = restoreRun(localStorage, 'profile-shield-profile')
      expect(after.status === 'ready' && after.run.economy?.paidNightShields[0].status).toBe(
        'active'
      )
    })
    expect(spend).toHaveBeenCalledWith(
      'betrayals:recover-shield:night-shield:1',
      3_000,
      'Night Shield'
    )
    expect(spend).toHaveBeenCalledTimes(1)
    expect(screen.getByTitle('Purchased Night Shield')).toBeVisible()
  })

  it('does not let an old shield callback overwrite a profile after leaving the screen', async () => {
    const original = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'leave-shield', roleSeed: 28, publicSeed: 823 }
    )
    const night = {
      ...original,
      phase: 'night' as const,
      private: {
        ...original.private,
        betrayers: original.seats.slice(1, 4).map(({ id }) => id),
        nightShieldIds: [],
      },
    }
    const pending = preparePaidNightShieldPurchase(night, commandToken(night), 4_000)
    saveRun(localStorage, 'profile-leaving-profile', pending)
    let finishDebit!: (result: 'paid') => void
    const spend = vi.fn(
      () =>
        new Promise<'paid'>((resolve) => {
          finishDebit = resolve
        })
    )
    const app = render(
      <BetrayalsScreen
        profiles={{
          player: { id: 'leaving-profile', name: 'Georgi', portrait: '/georgi.webp' },
          wallet: { balance: 4_000, claimRewards: vi.fn().mockResolvedValue(true), spend },
          openProfile: vi.fn(),
          openAccount: vi.fn(),
          openDressingRoom: vi.fn(),
        }}
      />
    )
    await waitFor(() => expect(spend).toHaveBeenCalledTimes(1))
    app.unmount()
    const newer = { ...pending, revision: pending.revision + 10, day: 2, phase: 'dawn' as const }
    saveRun(localStorage, 'profile-leaving-profile', newer)
    await act(async () => {
      finishDebit('paid')
    })
    const saved = restoreRun(localStorage, 'profile-leaving-profile')
    expect(saved.status === 'ready' && saved.run.revision).toBe(newer.revision)
    expect(saved.status === 'ready' && saved.run.day).toBe(2)
  })

  it('drains new reward receipts that arrive while an earlier wallet save is pending', async () => {
    const original = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'reward-queue', roleSeed: 28, publicSeed: 823 }
    )
    const socialRun = { ...original, phase: 'social' as const }
    const first = recordBetrayalsEconomy(
      socialRun,
      applySocialMove(socialRun, commandToken(socialRun), {
        actorId: socialRun.humanId,
        recipientId: socialRun.seats[1].id,
        kind: 'rapport',
      })
    )
    saveRun(localStorage, 'profile-reward-profile', first)
    let finishClaim!: (result: boolean) => void
    const claimRewards = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            finishClaim = resolve
          })
      )
      .mockResolvedValue(true)
    render(
      <BetrayalsScreen
        profiles={{
          player: { id: 'reward-profile', name: 'Georgi', portrait: '/georgi.webp' },
          wallet: { balance: 0, claimRewards, spend: vi.fn().mockResolvedValue('insufficient') },
          openProfile: vi.fn(),
          openAccount: vi.fn(),
          openDressingRoom: vi.fn(),
        }}
      />
    )
    await waitFor(() => expect(claimRewards).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: /^Social/ }))
    const social = within(screen.getByRole('dialog', { name: 'Social' }))
    fireEvent.click(
      within(social.getByRole('region', { name: 'Player roster' })).getByRole('button', {
        name: new RegExp(first.seats[2].name),
      })
    )
    fireEvent.click(social.getByRole('button', { name: /Build trust/ }))
    await clickAndSave(social.getByRole('button', { name: 'Execute' }))
    expect(claimRewards).toHaveBeenCalledTimes(1)
    await act(async () => {
      finishClaim(true)
    })
    await waitFor(() => expect(claimRewards).toHaveBeenCalledTimes(2))
    expect(claimRewards.mock.calls[1][0]).toHaveLength(2)
  })

  it('keeps traits in the profile and investigates from the Social action grid', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'pulse-profile', roleSeed: 28, publicSeed: 823 }
    )
    const [, guest, otherGuest] = run.seats
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'social',
      investigation: {
        ...investigationFor(run),
        notes: {
          [guest.id]: { leaning: 'suspect', text: 'Check their version tomorrow.' },
        },
      },
    })
    const app = render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: /^Social/ }))
    const social = within(screen.getByRole('dialog', { name: 'Social' }))
    fireEvent.click(
      within(social.getByRole('region', { name: 'Player roster' })).getByRole('button', {
        name: new RegExp(guest.name),
      })
    )
    fireEvent.click(social.getByText('Profile traits', { exact: true }))
    const traits = within(social.getByRole('region', { name: `${guest.name} profile traits` }))
    expect(traits.queryByText('Openness')).toBeNull()
    expect(traits.getByText('Too little to tell')).toBeVisible()
    expect(traits.queryByRole('button', { name: /Observe|Ask around|Ask to watch/ })).toBeNull()
    expect(social.queryByRole('region', { name: 'Other accounts' })).toBeNull()
    expect(social.queryByRole('combobox')).toBeNull()
    expect(social.queryByRole('textbox', { name: 'Private note' })).toBeNull()
    fireEvent.click(social.getByRole('tab', { name: 'Intel' }))
    const moves = within(social.getByRole('region', { name: 'Social actions' }))
    fireEvent.click(moves.getByRole('button', { name: /^Observe/ }))
    expect(moves.getByRole('group', { name: 'Observation focus' })).toHaveTextContent(
      '3 left today'
    )
    await clickAndSave(moves.getByRole('button', { name: 'Execute' }))
    expect(social.getByText('You observed')).toBeVisible()
    expect(traits.getByRole('meter', { name: 'Strategic play' })).toBeVisible()
    fireEvent.click(moves.getByRole('button', { name: /^Ask around/ }))
    expect(moves.getByRole('button', { name: 'Execute' })).toBeDisabled()
    const partners = within(moves.getByRole('group', { name: 'Speak to a guest' }))
    fireEvent.click(partners.getByRole('button', { name: otherGuest.name }))
    expect(moves.getByRole('button', { name: 'Execute' })).toBeEnabled()
    fireEvent.click(moves.getByRole('button', { name: /^Review accounts/ }))
    expect(moves.getByRole('group', { name: 'Account to use' })).toBeVisible()
    await clickAndSave(social.getByRole('button', { name: 'Save to Intel' }))
    fireEvent.click(social.getByRole('button', { name: 'Open Intel' }))
    const intel = within(screen.getByRole('dialog', { name: 'My Pulse' }))
    expect(intel.getByRole('button', { name: 'Intel' })).toHaveAttribute('aria-pressed', 'true')
    expect(intel.queryByRole('combobox')).toBeNull()
    const guests = within(intel.getByRole('group', { name: 'Filter intel by guest' }))
    expect(guests.getByRole('button', { name: guest.name })).toHaveAttribute('aria-pressed', 'true')
    expect(intel.getByRole('button', { name: 'Saved' })).toBeVisible()
    fireEvent.click(guests.getByRole('button', { name: otherGuest.name }))
    expect(intel.queryByText('You observed')).toBeNull()
    fireEvent.click(guests.getByRole('button', { name: 'All guests' }))
    expect(intel.getByText('You observed')).toBeVisible()
    app.unmount()
    render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Open My Pulse' }))
    const restored = within(screen.getByRole('dialog', { name: 'My Pulse' }))
    expect(restored.getByRole('button', { name: 'Today' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(restored.getByRole('button', { name: 'Intel' }))
    fireEvent.click(restored.getByText('Private notes', { exact: true }))
    expect(restored.getByText(/Check their version tomorrow/)).toBeVisible()
    expect(restored.getByText('You observed')).toBeVisible()
  })

  it.each([
    {
      mode: 'normal motion',
      reducedMotion: false,
      soundOn: true,
      score: 300,
      amount: 1000,
      soundCalls: 1,
    },
    {
      mode: 'reduced motion',
      reducedMotion: true,
      soundOn: true,
      score: 300,
      amount: 1000,
      soundCalls: 1,
    },
    {
      mode: 'muted sound',
      reducedMotion: false,
      soundOn: false,
      score: 300,
      amount: 1000,
      soundCalls: 0,
    },
    { mode: 'zero prize', reducedMotion: false, soundOn: true, score: 0, amount: 0, soundCalls: 0 },
  ])(
    'shows private Safety standings before banking the prize once with $mode',
    async ({ reducedMotion, soundOn, score, amount, soundCalls }) => {
      localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion, soundOn }))
      vi.mocked(SoundManager.play).mockClear()
      const bankSounds = () =>
        vi
          .mocked(SoundManager.play)
          .mock.calls.filter(([key]) => key === 'ui:risk_wheel_stop_and_bank')
      const start = startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: 'pending-safety-prize', roleSeed: 32, publicSeed: 12 }
      )
      const run = { ...start, phase: 'safety' as const, pot: 150 }
      const result = resolveChallenge(
        run,
        commandToken(run),
        challengeContestantIds(run).map((contestantId) => ({
          contestantId,
          score,
          potContribution: 0,
        })),
        'quickTap',
        false
      )
      const prizeMessage = amount.toLocaleString('en-US') + ' Eyeros earned for the season pot'
      saveRun(localStorage, 'edition-local', { ...result, presentation: ['safety-results'] })
      const app = render(<BetrayalsScreen />)
      const standings = within(screen.getByRole('dialog', { name: 'Safety Challenge results' }))
      expect(standings.getAllByLabelText('Hidden').length).toBeGreaterThan(1)
      expect(screen.queryByText(prizeMessage)).toBeNull()
      expect(screen.queryByRole('button', { name: 'Play: bank the challenge prize' })).toBeNull()
      await clickAndSave(standings.getByRole('button', { name: 'Continue' }))
      const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
      expect(tv.getByText(prizeMessage)).toBeVisible()
      expect(screen.queryByRole('dialog', { name: 'Safety Challenge results' })).toBeNull()
      expect(tv.queryByText('More details')).toBeNull()
      expect(tv.queryByText('Field tap progress')).toBeNull()
      for (const guest of run.seats) expect(tv.queryByText(guest.name)).toBeNull()
      expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
        status: 'ready',
        run: { pot: 150, pendingChallengePrize: { amount } },
      })
      expect(bankSounds()).toHaveLength(0)
      app.unmount()
      const restored = render(<BetrayalsScreen />)
      const bank = screen.getByRole('button', { name: 'Play: bank the challenge prize' })
      expect(bankSounds()).toHaveLength(0)
      let finishSave: (saved: boolean) => void = () => {}
      vi.spyOn(durablePersistence, 'flushDurablePersistence').mockReturnValueOnce(
        new Promise((resolve) => {
          finishSave = resolve
        })
      )
      await act(async () => {
        fireEvent.click(bank)
        fireEvent.click(bank)
      })
      expect(bankSounds()).toHaveLength(0)
      expect(screen.getByRole('group', { name: 'Season status' })).toHaveTextContent('150 pot')
      await act(async () => finishSave(true))
      expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
        status: 'ready',
        run: { pot: 150 + amount },
      })
      expect(bankSounds()).toHaveLength(soundCalls)
      if (soundCalls)
        expect(bankSounds()[0]).toEqual(['ui:risk_wheel_stop_and_bank', { volume: 0.72 }])
      restored.unmount()
      render(<BetrayalsScreen />)
      expect(screen.queryByRole('button', { name: 'Play: bank the challenge prize' })).toBeNull()
      expect(screen.queryByRole('dialog', { name: 'Safety Challenge results' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Continue to Round Table' })).toBeVisible()
      expect(bankSounds()).toHaveLength(soundCalls)
    }
  )

  it.each([
    ['forfeited Shared Chain', 'chainOfGreed', false, 425],
    ['Loyal sweep', 'quickTap', true, undefined],
  ] as const)(
    'releases the %s prize after the final challenge results',
    async (_, gameKey, loyalSweep, teamBank) => {
      const start = startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: 'final-prize-' + gameKey, roleSeed: 32, publicSeed: 12 }
      )
      const survivors = start.seats
        .filter(({ id }) => !loyalSweep || !start.private.betrayers.includes(id))
        .slice(0, loyalSweep ? 7 : 5)
      const run = {
        ...start,
        phase: 'final-challenge' as const,
        day: 8,
        pot: 2400,
        loyalSweep: loyalSweep ? {} : undefined,
        seats: start.seats.map((seat) =>
          survivors.includes(seat)
            ? seat
            : { ...seat, exit: { cause: 'banished' as const, day: 7 } }
        ),
      }
      const after = resolveChallenge(
        run,
        commandToken(run),
        challengeContestantIds(run).map((contestantId) => ({
          contestantId,
          score: 300,
          potContribution: 0,
          forfeited: !loyalSweep && contestantId === run.humanId,
        })),
        gameKey,
        false,
        teamBank,
        !loyalSweep
      )
      const award = after.pendingChallengePrize!.amount
      expect(award).toBeGreaterThan(0)
      if (teamBank !== undefined) expect(award).toBe(teamBank)
      saveRun(localStorage, 'edition-local', {
        ...after,
        presentation: after.presentation ?? presentationAfter(run, after),
      })
      render(<BetrayalsScreen />)
      const standings = screen.getByRole('dialog')
      if (!loyalSweep) expect(standings).toHaveAccessibleName('The team bank is sealed.')
      expect(screen.queryByText(/Eyeros earned for the season pot/)).toBeNull()
      await finishCinematic()
      expect(screen.getByRole('region', { name: 'Faux TV' })).toHaveTextContent(
        award.toLocaleString('en-US') + ' Eyeros earned for the season pot'
      )
      await bankChallengeOnTV()
      expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
        status: 'ready',
        run: { phase: 'end-vote', pot: run.pot + award },
      })
      expect(screen.getByRole('button', { name: 'Enter the Dark Forest' })).toBeVisible()
    }
  )

  it('takes over Tilt Labyrinth results once, preserving the time, ranking and shields', async () => {
    const initial = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test-safety-timed-results', roleSeed: 32, publicSeed: 12 }
    )
    const fixture = {
      ...initial,
      phase: 'safety' as const,
      day: 2,
      immunityId: initial.seats[1].id,
      private: { ...initial.private, betrayers: initial.seats.slice(2, 5).map(({ id }) => id) },
    }
    const run = Array.from({ length: 128 }, (_, publicSeed) => ({ ...fixture, publicSeed })).find(
      (entry) => challengeGame(entry)?.key === 'tiltLabyrinth'
    )!
    saveRun(localStorage, 'edition-local', run)
    render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Play Tilt Labyrinth' }))
    vi.useFakeTimers()
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Start competition' }))
      act(() => vi.advanceTimersByTime(3600))
    } finally {
      vi.useRealTimers()
    }
    let finishSave: (result: boolean) => void = () => {}
    vi.spyOn(durablePersistence, 'flushDurablePersistence').mockReturnValueOnce(
      new Promise((resolve) => {
        finishSave = resolve
      })
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Finish maze' }, { timeout: 5000 }))
    expect(screen.getByText('Saving challenge results.')).toBeVisible()
    expect(screen.queryByText('Maze results')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
    await act(async () => finishSave(true))
    const scoreboard = within(screen.getByRole('dialog', { name: 'Safety Challenge results' }))
    expect(scoreboard.getByRole('region', { name: 'Standings' })).toHaveAttribute('tabindex', '0')
    expect(scoreboard.getByRole('columnheader', { name: 'Adjusted time' })).toBeVisible()
    expect(scoreboard.getByRole('row', { name: /Georgi/ })).toHaveTextContent('2:40.01')
    expect(scoreboard.getAllByText('Won')).toHaveLength(1)
    expect(scoreboard.getAllByLabelText('Hidden')).toHaveLength(23)
    await clickAndSave(scoreboard.getByRole('button', { name: 'Continue' }))
    await bankChallengeOnTV()
    expect(
      screen.queryByRole('dialog', { name: 'Safety Challenge results' })
    ).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Shield Deals/ })).toBeVisible()
    await clickAndSave(screen.getByRole('button', { name: 'Continue to Round Table' }))
    expect(screen.getByRole('dialog', { name: 'Round Table' })).toBeVisible()
  }, 10000)

  it('names public Safety winners in the standings and marks their wins on the roster and Faux TV', async () => {
    const initial = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test-safety-public-wall', roleSeed: 32, publicSeed: 12 }
    )
    const [, immune, opponent] = initial.seats
    const run = {
      ...initial,
      phase: 'safety' as const,
      day: 4,
      immunityId: immune.id,
      challengeHistory: [] as string[],
    }
    let game = challengeGame(run)
    while (game && game.key !== 'holdWall' && !run.challengeHistory.includes(game.key)) {
      run.challengeHistory.push(game.key)
      game = challengeGame(run)
    }
    expect(game?.key).toBe('holdWall')
    saveRun(localStorage, 'edition-local', run)
    render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Play Hold the Wall' }))
    vi.useFakeTimers()
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Start competition' }))
      act(() => vi.advanceTimersByTime(3600))
    } finally {
      vi.useRealTimers()
    }
    const finish = await screen.findByRole('button', { name: 'Finish challenge' })
    const wall = within(screen.getByRole('list', { name: 'On the wall' }))
    expect(wall.getByText(opponent.name)).toBeVisible()
    expect(wall.queryByText(immune.name)).not.toBeInTheDocument()
    await clickAndSave(finish)
    const standings = within(screen.getByRole('dialog', { name: 'Safety Challenge results' }))
    expect(standings.getByRole('rowheader', { name: opponent.name })).toBeVisible()
    expect(standings.queryByLabelText('Hidden')).not.toBeInTheDocument()
    await clickAndSave(standings.getByRole('button', { name: 'Continue' }))
    await bankChallengeOnTV()
    expect(screen.getByRole('heading', { name: /Shield Deals/ })).toBeVisible()
    const roster = within(screen.getByRole('list', { name: 'Contestant roster' }))
    expect(
      roster.getByRole('button', { name: `${opponent.name}, Won a Night Shield` })
    ).toBeVisible()
    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(tv.getByText(/They may have passed their shields on in secret/)).toBeVisible()
  })

  it('waits for the save before showing a scene that must survive an immediate reload', async () => {
    render(<BetrayalsScreen />)
    await clickAndSave(screen.getByRole('button', { name: 'Start season' }))
    await clickAndSave(screen.getByRole('button', { name: 'Skip season intro' }))

    let completeSave: (result: boolean) => void = () => {}
    const pendingSave = new Promise<boolean>((resolve) => {
      completeSave = resolve
    })
    const flush = vi
      .spyOn(durablePersistence, 'flushDurablePersistence')
      .mockReturnValueOnce(pendingSave)
    const openDay = screen.getByRole('button', { name: 'Play: open Day 1' })
    fireEvent.click(openDay)
    fireEvent.click(openDay)

    expect(flush).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: 'Your role' })).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await act(async () => completeSave(true))
    expect(
      document.querySelector('.betrayals-broadcast__glass .betrayals-dawn')
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each([
    ['immunity', 'Majority Rules', /You get three hints/],
    ['safety', 'Quick Tap Race', /Wait for the start signal/],
  ] as const)('offers the shared Eye controls during %s', async (phase, game, rule) => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test-challenge-eye', roleSeed: 32, publicSeed: 12 }
    )
    saveRun(localStorage, 'edition-local', { ...run, phase })
    render(<BetrayalsScreen />)

    fireEvent.click(screen.getByRole('button', { name: 'Play ' + game }))
    const openEye = () =>
      fireEvent.click(screen.getByRole('button', { name: 'Open minigame menu' }))
    const rules = () => within(screen.getByRole('dialog', { name: game + ' rules' }))
    expect(rules().getByText(rule)).toBeVisible()
    expect(screen.queryByRole('status', { name: 'Get Ready' })).not.toBeInTheDocument()

    vi.useFakeTimers()
    try {
      fireEvent.click(rules().getByRole('button', { name: 'Start competition' }))
      const ready = () => within(screen.getByRole('status', { name: 'Get Ready' }))
      expect(ready().getByText('3')).toBeVisible()
      act(() => vi.advanceTimersByTime(1000))
      expect(ready().getByText('2')).toBeVisible()
      openEye()
      fireEvent.click(screen.getByRole('menuitem', { name: /View rules/ }))
      act(() => vi.advanceTimersByTime(5000))
      expect(screen.queryByRole('button', { name: 'Finish challenge' })).not.toBeInTheDocument()
      fireEvent.click(rules().getByRole('button', { name: 'Return to countdown' }))
      expect(ready().getByText('3')).toBeVisible()
      act(() => vi.advanceTimersByTime(3000))
      expect(ready().getByText('GO!')).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Finish challenge' })).not.toBeInTheDocument()
      act(() => vi.advanceTimersByTime(600))
    } finally {
      vi.useRealTimers()
    }
    expect(await screen.findByRole('button', { name: 'Finish challenge' })).toBeVisible()
    openEye()
    fireEvent.click(screen.getByRole('menuitem', { name: /View rules/ }))
    fireEvent.click(rules().getByRole('button', { name: 'Return to game' }))
    openEye()
    fireEvent.click(screen.getByRole('menuitem', { name: /Forfeit challenge/ }))
    const confirm = () => within(screen.getByRole('dialog', { name: 'Forfeit ' + game + '?' }))
    fireEvent.click(confirm().getByRole('button', { name: 'Keep playing' }))
    openEye()
    fireEvent.click(screen.getByRole('menuitem', { name: /Forfeit challenge/ }))
    await clickAndSave(confirm().getByRole('button', { name: 'Confirm forfeit' }))
    expect(screen.queryByRole('button', { name: 'Open minigame menu' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeVisible()
    await finishCinematic()
    await bankChallengeOnTV()
  })

  it.each([
    ['lastLight', 'The Last Light'],
    ['rockPaperScissors', 'Rock, Paper, Scissors'],
    ['riskWheelAbyss', 'Risk Wheel: Abyss'],
  ] as const)(
    'launches %s with rules, a ready countdown and a running clock',
    async (key, title) => {
      const initial = startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: key, roleSeed: 32, publicSeed: 12 }
      )
      const run = {
        ...initial,
        day: 3,
        phase: 'immunity' as const,
        seats: initial.seats.map((seat, index) =>
          index < 8 ? seat : { ...seat, exit: { day: 2, cause: 'night' as const } }
        ),
        challengeHistory: [] as string[],
      }
      let game = challengeGame(run)
      while (game && game.key !== key && !run.challengeHistory.includes(game.key)) {
        run.challengeHistory.push(game.key)
        game = challengeGame(run)
      }
      expect(game?.key).toBe(key)
      saveRun(localStorage, 'edition-local', run)
      render(<BetrayalsScreen />)
      fireEvent.click(screen.getByRole('button', { name: 'Play ' + title }))
      const rules = within(screen.getByRole('dialog', { name: title + ' rules' }))
      vi.useFakeTimers()
      try {
        fireEvent.click(rules.getByRole('button', { name: 'Start competition' }))
        expect(screen.getByRole('status', { name: 'Get Ready' })).toBeVisible()
        act(() => vi.advanceTimersByTime(3600))
      } finally {
        vi.useRealTimers()
      }
      const stage = within(await screen.findByRole('region', { name: title }, { timeout: 4_000 }))
      expect(await stage.findByRole('timer', { name: 'Seconds remaining' })).toBeVisible()
    }
  )

  it('plays the credits and promo after a Betrayers win and returns to the hub', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const videoPlays = () => play.mock.contexts.filter((media) => media instanceof HTMLVideoElement)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const finale = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test-finale-outro', roleSeed: 32, publicSeed: 12 }
    )
    const voting = { ...finale, phase: 'end-vote' as const }
    const settled = settleRun(voting, 'unanimous')
    expect(settled.result?.winningRole).toBe('betrayer')
    const presentation = presentationAfter(voting, settled)
    expect(presentation).toEqual(['finale', 'credits', 'promo'])
    saveRun(localStorage, 'edition-local', { ...settled, presentation })
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))

    const app = render(<BetrayalsScreen />)
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'finale')
    expect(screen.getByText('Every remaining guest voted to end the season.')).toBeVisible()
    const revealed = screen.getByRole('list', { name: 'Betrayers revealed' })
    for (const { id, name } of settled.seats) {
      if (settled.private.betrayers.includes(id)) expect(revealed).toHaveTextContent(name)
    }
    expect(screen.queryByLabelText('Season credits', { selector: 'video' })).not.toBeInTheDocument()
    await clickAndSave(screen.getByRole('button', { name: 'The End' }))
    const credits = await screen.findByLabelText('Season credits', { selector: 'video' })
    expect(credits).toHaveAttribute('src', expect.stringMatching(/betrayals-credits\.mp4$/))
    expect(app.container.querySelector('video')).toHaveProperty('muted', true)
    expect(videoPlays()).toHaveLength(1)
    fireEvent.error(credits)
    expect(screen.queryByLabelText('Kolequant Games promo')).not.toBeInTheDocument()
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { presentation: ['credits', 'promo'] },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    const retriedCredits = screen.getByLabelText('Season credits', { selector: 'video' })
    expect(retriedCredits).not.toBe(credits)
    await act(async () => fireEvent.ended(retriedCredits))

    const promo = await screen.findByLabelText('Kolequant Games promo', { selector: 'video' })
    expect(promo).toHaveAttribute('src', expect.stringMatching(/kolequant-promo\.mp4$/))
    expect(videoPlays()).toHaveLength(3)
    app.unmount()
    const reloaded = render(<BetrayalsScreen />)
    const resumed = await screen.findByLabelText('Kolequant Games promo', { selector: 'video' })
    expect(screen.queryByLabelText('Season credits', { selector: 'video' })).not.toBeInTheDocument()
    await act(async () => fireEvent.ended(resumed))

    expect(await screen.findByRole('button', { name: 'Start season' })).toBeVisible()
    expect(
      screen.queryByLabelText('Kolequant Games promo', { selector: 'video' })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'View season result' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Replay credits' })).not.toBeInTheDocument()
    expect(recharge.request).not.toHaveBeenCalled()
    reloaded.unmount()
    render(<BetrayalsScreen />)
    expect(await screen.findByRole('button', { name: 'Start season' })).toBeVisible()
    expect(screen.getByLabelText('Your name')).toHaveValue('Georgi')
    expect(screen.queryByRole('region', { name: 'Faux TV' })).not.toBeInTheDocument()
  })

  it('keeps the result available when the Betrayers score reaches the credits cue', async () => {
    vi.mocked(SoundManager.claimExternalMusic).mockClear()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const active = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test-automatic-credits', roleSeed: 32, publicSeed: 12 }
    )
    const voting = { ...active, phase: 'end-vote' as const }
    const finale = settleRun(voting, 'unanimous')
    const presentation = presentationAfter(voting, finale)
    saveRun(localStorage, 'edition-local', { ...finale, presentation })
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    render(<BetrayalsScreen />)

    const score = vi
      .mocked(SoundManager.claimExternalMusic)
      .mock.calls.map(([, audio]) => audio)
      .find(({ src }) => src.includes('the-betrayers-win-the-hollow-withdrawal'))
    expect(score).toBeDefined()
    Object.defineProperties(score!, { duration: { value: 22 }, paused: { value: false } })
    score!.currentTime = 19.95
    fireEvent.timeUpdate(score!)
    expect(screen.queryByLabelText('Season credits', { selector: 'video' })).toBeNull()

    score!.currentTime = 20
    await act(async () => fireEvent.timeUpdate(score!))
    expect(screen.queryByLabelText('Season credits', { selector: 'video' })).toBeNull()
    expect(screen.getByRole('button', { name: 'The End' })).toBeVisible()
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { presentation: ['finale', 'credits', 'promo'] },
    })
  })

  it('keeps the final-two exile sealed and shows all Betrayers before the complete outro', async () => {
    vi.mocked(SoundManager.claimExternalMusic).mockClear()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const started = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'final-two-complete-outro', roleSeed: 32, publicSeed: 12 }
    )
    const [survivor, banished] = started.private.betrayers.filter((id) => id !== started.humanId)
    const recruited = started.seats.find(
      ({ id }) => id !== started.humanId && !started.private.betrayers.includes(id)
    )!
    const finalists = [started.humanId, survivor, banished]
    const endVote = {
      ...started,
      day: 8,
      phase: 'end-vote' as const,
      pot: 1250,
      seats: started.seats.map((seat) =>
        finalists.includes(seat.id)
          ? seat
          : { ...seat, exit: { cause: 'banished' as const, day: 6 } }
      ),
      private: { ...started.private, betrayers: [...started.private.betrayers, recruited.id] },
    }
    const revote = resolveEndVote(
      endVote,
      commandToken(endVote),
      finalists.map((voterId) => ({
        voterId,
        choice: voterId === started.humanId ? 'banish' : 'end',
      }))
    )
    expect(revote.phase).toBe('final-banishment')
    const receipt = resolveTable(
      revote,
      commandToken(revote),
      finalists.map((voterId) => ({
        voterId,
        targetId: voterId === banished ? started.humanId : banished,
      }))
    )
    const settled = revealTable(receipt, commandToken(receipt))
    expect(settled.result).toMatchObject({ reason: 'final-two', winningRole: 'betrayer' })
    expect(settled.seats.find(({ id }) => id === banished)?.exit?.revealedRole).toBeUndefined()
    const presentation = presentationAfter(receipt, settled, false)
    expect(presentation).toEqual(['departure', 'finale', 'credits', 'promo'])
    saveRun(localStorage, 'edition-local', { ...settled, presentation: presentation.slice(0, -1) })
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))

    render(<BetrayalsScreen />)
    const broadcast = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(broadcast.getByText(/Their role stays sealed/)).toBeVisible()
    expect(broadcast.queryByText(/Betrayers revealed|surviving Betrayers take the pot/)).toBeNull()
    await clickAndSave(screen.getByRole('button', { name: 'Continue' }))

    const end = screen.getByRole('button', { name: 'The End' })
    expect(end).toHaveClass('betrayals-ceremony-action--primary')
    const finale = within(screen.getByRole('dialog', { name: 'Dark Forest finale' }))
    expect(finale.getByText('The season ended automatically when 2 guests remained.')).toBeVisible()
    expect(finale.getByRole('list', { name: 'Winners' })).toHaveTextContent('+1,250 Eyeros')
    const revealed = finale.getByRole('list', { name: 'Betrayers revealed' })
    for (const { id, name } of settled.seats) {
      if (settled.private.betrayers.includes(id)) expect(revealed).toHaveTextContent(name)
    }

    const getScore = () =>
      vi
        .mocked(SoundManager.claimExternalMusic)
        .mock.calls.map(([, audio]) => audio)
        .find(({ src }) => src.includes('the-betrayers-win-the-hollow-withdrawal'))
    await waitFor(() => expect(getScore()).toBeDefined())
    const score = getScore()!
    Object.defineProperties(score, { duration: { value: 22 }, paused: { value: false } })
    score.currentTime = 20
    await act(async () => fireEvent.timeUpdate(score))
    expect(screen.queryByLabelText('Season credits', { selector: 'video' })).toBeNull()

    await clickAndSave(end)
    const credits = await screen.findByLabelText('Season credits', { selector: 'video' })
    await act(async () => fireEvent.ended(credits))
    const promo = await screen.findByLabelText('Kolequant Games promo', { selector: 'video' })
    await act(async () => fireEvent.ended(promo))
    expect(await screen.findByRole('button', { name: 'Start season' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'View season result' })).not.toBeInTheDocument()
  })

  it('opens the compulsory balanced Final Five blind ballot on TV, without a fire option', () => {
    const start = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'balanced-final-five-tv', roleSeed: 32, publicSeed: 12, ruleset: 'balanced-v2' }
    )
    const finalists = new Set(
      [
        ...new Set([
          start.humanId,
          start.private.betrayers[0],
          ...start.seats
            .filter(({ id }) => !start.private.betrayers.includes(id))
            .map(({ id }) => id),
        ]),
      ].slice(0, 5)
    )
    saveRun(localStorage, 'edition-local', {
      ...start,
      day: 8,
      phase: 'final-banishment',
      seats: start.seats.map((seat) =>
        finalists.has(seat.id) ? seat : { ...seat, exit: { cause: 'banished', day: 7 } }
      ),
    })
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    render(<BetrayalsScreen />)
    expect(
      screen.getByText(
        'The Final Five must banish one guest before the first fire vote. Their role stays sealed.'
      )
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Enter the Dark Forest' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'End Season' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lock vote' })).toBeVisible()
  })

  it('reveals every balanced sweep winner directly from the TV, without entering the forest to pour', async () => {
    const start = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'balanced-sweep-tv', roleSeed: 32, publicSeed: 12, ruleset: 'balanced-v2' }
    )
    const betrayers = start.seats
      .filter(({ id }) => id !== start.humanId)
      .slice(0, 3)
      .map(({ id }) => id)
    const featured = start.seats
      .filter(({ id }) => id !== start.humanId && !betrayers.includes(id))
      .slice(0, 6)
      .map(({ id }) => id)
    const survivors = [...featured, start.humanId]
    saveRun(localStorage, 'edition-local', {
      ...start,
      day: 8,
      phase: 'end-vote',
      pot: 700,
      private: { ...start.private, betrayers },
      loyalSweep: { finalists: featured.slice(0, 5) },
      seats: start.seats.map((seat) =>
        survivors.includes(seat.id) ? seat : { ...seat, exit: { cause: 'banished', day: 7 } }
      ),
    })
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    render(<BetrayalsScreen />)
    expect(screen.queryByRole('button', { name: 'Enter the Dark Forest' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pour water' })).not.toBeInTheDocument()
    await clickAndSave(screen.getByRole('button', { name: 'Reveal the winners' }))
    const restored = restoreRun(localStorage, 'edition-local')
    expect(restored.status).toBe('ready')
    if (restored.status !== 'ready') throw new Error('Missing settled sweep')
    expect(restored.run.phase).toBe('settled')
    expect(restored.run.fireVotes).toBeUndefined()
    expect(new Set(Object.keys(restored.run.result!.payouts))).toEqual(new Set(survivors))
  })
  it('offers offline Dark Forest voting and continues the sealed banishment on the castle TV', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const started = startRun(
      {
        id: 'human',
        name: 'Georgi',
        portrait: '/assets/player_characters/character%205/main.webp',
      },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'offline-final-five', roleSeed: 32, publicSeed: 12 }
    )
    const finalists = new Set([
      started.humanId,
      ...started.seats
        .filter(({ id }) => id !== started.humanId)
        .slice(0, 4)
        .map(({ id }) => id),
    ])
    const seats = started.seats.map((seat) =>
      finalists.has(seat.id) ? seat : { ...seat, exit: { cause: 'banished' as const, day: 1 } }
    )
    saveRun(localStorage, 'edition-local', { ...started, seats, day: 8, phase: 'end-vote' })
    render(<BetrayalsScreen />)

    await clickAndSave(screen.getByRole('button', { name: 'Enter the Dark Forest' }))
    const offline = await screen.findByRole('button', { name: 'Continue without cinematics' })
    fireEvent.click(offline)
    expect(screen.getByRole('region', { name: 'Faux TV' })).toBeVisible()
    expect(screen.queryByRole('dialog', { name: 'Dark Forest broadcast' })).toBeNull()
    await clickAndSave(screen.getByRole('button', { name: 'Banish Again' }))
    expect(screen.getByText('Another banishment will take place.')).toBeVisible()
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { pendingAdBreak: { kind: 'final-vote' } },
    })
    expect(screen.getByRole('main')).not.toHaveAttribute('inert')
    await clickAndSave(screen.getByRole('button', { name: 'Continue' }))
    await clickAndSave(screen.getByRole('button', { name: 'Continue' }))
    expect(document.querySelector('main[data-phase="final-banishment"]')).toBeInTheDocument()
  })

  it('explains the sealed finale vote and why a loyal final two win', async () => {
    const base = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test-finale-explanation', roleSeed: 32, publicSeed: 12 }
    )
    const finalists = base.seats
      .filter(({ id }) => !base.private.betrayers.includes(id))
      .slice(0, 3)
    const banished = base.seats.find(({ id }) => base.private.betrayers.includes(id))!
    const endVote = {
      ...base,
      phase: 'end-vote' as const,
      humanId: finalists[0].id,
      pot: 700,
      seats: base.seats.map((seat) =>
        finalists.includes(seat) ? seat : { ...seat, exit: { cause: 'banished' as const, day: 1 } }
      ),
      lastTable: {
        banishedId: banished.id,
        blind: true,
        tally: { [banished.id]: 3 },
        tiedByDraw: false,
      },
    }
    saveRun(localStorage, 'edition-local', endVote)
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    const app = render(<BetrayalsScreen />)
    expect(
      screen.getByText(banished.name + ' was banished. Their role stays sealed.')
    ).toBeVisible()
    expect(screen.getByText(/Everyone must choose water/)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Enter the Dark Forest' }))
    expect(screen.getByRole('button', { name: 'End Season' })).toBeVisible()
    await clickAndSave(screen.getByRole('button', { name: 'Banish Again' }))
    expect(screen.getByText('Another banishment will take place.')).toBeVisible()
    expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
      status: 'ready',
      run: { phase: 'final-banishment', presentation: ['fire-verdict', 'round-table'] },
    })
    app.unmount()

    const settled = settleRun(
      {
        ...endVote,
        seats: endVote.seats.map((seat) =>
          seat.id === finalists[2].id
            ? { ...seat, exit: { cause: 'banished' as const, day: 1 } }
            : seat
        ),
      },
      'final-two'
    )
    saveRun(localStorage, 'edition-local', {
      ...settled,
      presentation: presentationAfter(endVote, settled),
    })
    render(<BetrayalsScreen />)
    expect(screen.getByRole('heading', { name: 'The Loyals win' })).toBeVisible()
    expect(screen.getByText('The season ended automatically when 2 guests remained.')).toBeVisible()
    expect(screen.getByText('Only Loyals remained, so they split the pot.')).toBeVisible()
  })

  it('opens a 25-seat season, restores it, and advances through both challenge windows', async () => {
    const app = render(<BetrayalsScreen />)
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Georgi' } })
    await clickAndSave(screen.getByRole('button', { name: 'Start season' }))
    await clickAndSave(screen.getByRole('button', { name: 'Skip season intro' }))

    expect(screen.getByRole('heading', { name: 'Your role' })).toBeInTheDocument()
    const cast = screen.getByRole('list', { name: 'Contestant roster' })
    expect(within(cast).getAllByRole('button')).toHaveLength(25)
    expect(within(cast).getByRole('button', { name: 'Georgi' })).toBeInTheDocument()

    app.unmount()
    render(<BetrayalsScreen />)
    expect(screen.getByRole('heading', { name: 'Your role' })).toBeInTheDocument()

    vi.useFakeTimers()
    try {
      await clickAndSave(screen.getByRole('button', { name: 'Play: open Day 1' }))
      await act(async () => vi.advanceTimersByTime(2850))
    } finally {
      vi.useRealTimers()
    }
    expect(screen.getByRole('heading', { name: 'Breakfast' })).toBeInTheDocument()
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Season actions' })).getByRole('button', {
        name: /^Social/,
      })
    )
    const conversations = screen.getByRole('dialog', { name: 'Social' })
    expect(conversations).toBeVisible()
    expect(within(conversations).queryByText('At breakfast')).toBeNull()
    fireEvent.click(within(conversations).getByRole('button', { name: 'Close social panel' }))
    expect(screen.queryByRole('dialog', { name: 'Social' })).not.toBeInTheDocument()
    await clickAndSave(screen.getByRole('button', { name: 'Go to Immunity Challenge' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play Majority Rules' }))
    vi.useFakeTimers()
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Start competition' }))
      act(() => vi.advanceTimersByTime(3600))
    } finally {
      vi.useRealTimers()
    }
    await clickAndSave(await screen.findByRole('button', { name: 'Finish challenge' }))
    await finishCinematic()
    await bankChallengeOnTV()
    expect(screen.getByRole('heading', { name: 'Lunch' })).toBeVisible()
    await clickAndSave(screen.getByRole('button', { name: 'Enter the castle afternoon' }))
    expect(screen.getByRole('heading', { name: 'Around the Castle' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /^Inbox/ }))
    const afternoon = within(screen.getByRole('dialog', { name: 'Incoming interactions' }))
    expect(afternoon.getByText('Around the castle')).toBeVisible()
    fireEvent.click(afternoon.getByRole('button', { name: 'Close inbox' }))
    await clickAndSave(screen.getByRole('button', { name: 'Go to Safety Challenge' }))
    expect(screen.getByRole('heading', { name: 'Safety Challenge' })).toBeInTheDocument()
    const spectatorTv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(spectatorTv.queryByText('More details')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Challenge rules' }))
    const rules = within(screen.getByRole('dialog', { name: / rules$/i }))
    expect(rules.getByText('How to Play')).toBeVisible()
    expect(rules.getByRole('heading', { name: 'Up to 1,000 Eyeros for the pot' })).toBeVisible()
    fireEvent.click(rules.getByLabelText('More details about prize conditions'))
    expect(
      rules.getByLabelText('More details about prize conditions').closest('details')
    ).toHaveAttribute('open')
    fireEvent.click(rules.getByRole('button', { name: 'Close rules' }))
    await clickAndSave(screen.getByRole('button', { name: 'See results' }))
    const results = screen.getByRole('dialog', { name: 'Safety Challenge results' })
    const [, ...standings] = within(results).getAllByRole('row')
    expect(standings).toHaveLength(24)
    expect(within(results).getAllByLabelText('Hidden').length).toBeGreaterThanOrEqual(22)
    const firstPlace = within(standings[0]).getAllByRole('cell')
    expect(firstPlace[0]).toHaveTextContent(/^1$/)
    expect(firstPlace[1]).toHaveTextContent(/\d/)
    const hiddenStanding = standings.find((row) => within(row).queryByLabelText('Hidden'))!
    expect(within(hiddenStanding).getByRole('cell', { name: 'Shield result hidden' })).toBeVisible()
    await finishCinematic()
    await bankChallengeOnTV()
    expect(screen.getByRole('heading', { name: 'Before the Table' })).toBeVisible()
    await clickAndSave(screen.getByRole('button', { name: 'Continue to Round Table' }))
    await finishCinematic()
    const chamber = screen.getByRole('dialog', { name: 'Round Table' })
    expect(within(chamber).getByRole('log', { name: 'Round Table conversation' })).toBeVisible()
    expect(within(chamber).getByText('Main discussion')).toBeVisible()
    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(tv.queryByRole('log')).not.toBeInTheDocument()
    fireEvent.click(within(chamber).getByRole('button', { name: 'Back to castle' }))
    expect(screen.queryByRole('dialog', { name: 'Round Table' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Social/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Inbox/ })).toBeDisabled()
    expect(screen.queryByRole('dialog', { name: 'Social' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Enter Round Table' }))
    finishRoundTableSpeech()
    await clickAndSave(screen.getByRole('button', { name: 'Voting' }))
    expect(screen.queryByRole('dialog', { name: 'Round Table' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lock vote' })).toBeDisabled()
  })

  it('arranges a witness before the Round Table and calls them in public', async () => {
    const start = startRun(
      { id: 'human', name: 'Player' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'witness-ui', roleSeed: 32, publicSeed: 12 }
    )
    const [, suspect, pitch, source, witness, relay] = start.seats
    const run = {
      ...start,
      phase: 'social' as const,
      witnessLead: {
        day: start.day,
        suspectId: suspect.id,
        pitchId: pitch.id,
        sourceId: source.id,
        witnessId: witness.id,
        relayId: relay.id,
      },
    }
    saveRun(localStorage, 'edition-local', run)
    const afternoon = render(<BetrayalsScreen />)
    fireEvent.click(screen.getByRole('button', { name: /^Social/ }))
    const social = within(screen.getByRole('dialog', { name: 'Social' }))
    await clickAndSave(
      social.getByRole('button', { name: new RegExp('^Ask ' + witness.name + ' privately') })
    )
    const prepared = restoreRun(localStorage, 'edition-local')
    if (prepared.status !== 'ready') throw new Error('Expected the prepared witness to persist')
    expect(prepared.run.witnessLead?.promised).toBe(true)
    afternoon.unmount()
    saveRun(localStorage, 'edition-local', { ...prepared.run, phase: 'round-table' })
    render(<BetrayalsScreen />)
    const room = within(screen.getByRole('dialog', { name: 'Round Table' }))
    finishRoundTableSpeech()
    fireEvent.click(room.getByRole('button', { name: 'Ask at the table' }))
    expect(room.queryByRole('button', { name: /privately/ })).not.toBeInTheDocument()
    expect(room.getByRole('status')).toHaveTextContent(witness.name + ' will confirm')
    fireEvent.click(room.getByRole('button', { name: 'Previous action' }))
    fireEvent.click(room.getByRole('button', { name: 'Previous action' }))
    await clickAndSave(room.getByRole('button', { name: 'Call ' + witness.name }))
    finishRoundTableSpeech()
    expect(room.getByRole('log', { name: 'Round Table conversation' })).toHaveTextContent(
      'I was there.'
    )
    await clickAndSave(room.getByRole('button', { name: 'Voting' }))
    expect(screen.queryByRole('dialog', { name: 'Round Table' })).not.toBeInTheDocument()
  })

  it('honors a shield given through the regular Social action card when the witness takes the floor', async () => {
    const start = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'review-shield-social', roleSeed: 32, publicSeed: 12 }
    )
    const [, accused, witness, nominee] = start.seats
    saveRun(localStorage, 'edition-local', {
      ...start,
      phase: 'shield-deals',
      dayFlow: { day: 1 },
      private: { ...start.private, nightShieldIds: ['human'] },
      investigation: {
        ...investigationFor(start),
        reports: [
          {
            id: 'intel:1',
            day: 1,
            guestId: accused.id,
            speakerId: witness.id,
            method: 'ask',
            access: 'firsthand',
            claim: { day: 1, behavior: 'lobbied', topicId: nominee.id, contactId: witness.id },
          },
        ],
        witnesses: [{ day: 1, reportId: 'intel:1', accepted: false, shield: 'pending' }],
      },
    })
    render(<BetrayalsScreen />)
    expect(screen.queryByRole('dialog')).toBeNull()
    const television = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(television.getByText(`${witness.name} asked for cover to testify.`)).toBeVisible()
    expect(television.queryByRole('button')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Social/ }))
    const social = within(screen.getByRole('dialog', { name: 'Social' }))
    fireEvent.click(
      within(social.getByRole('region', { name: 'Player roster' })).getByRole('button', {
        name: new RegExp(witness.name),
      })
    )
    expect(social.getByRole('heading', { name: witness.name })).toBeVisible()
    expect(social.queryByRole('combobox')).toBeNull()
    fireEvent.click(social.getByRole('button', { name: /Gift a Night Shield/ }))
    await clickAndSave(social.getByRole('button', { name: 'Give shield' }))
    expect(social.getByRole('status')).toHaveTextContent(`You gave ${witness.name} a Night Shield.`)
    fireEvent.click(social.getByRole('button', { name: 'Close social panel' }))
    await clickAndSave(screen.getByRole('button', { name: 'Continue to Round Table' }))
    await finishCinematic()
    const room = within(screen.getByRole('dialog', { name: 'Round Table' }))
    finishRoundTableSpeech()
    fireEvent.click(room.getByRole('button', { name: 'Ask at the table' }))
    await clickAndSave(room.getByRole('button', { name: `Call ${witness.name}` }))
    finishRoundTableSpeech()
    expect(room.getByRole('log', { name: 'Round Table conversation' })).toHaveTextContent(
      'I was there.'
    )
    await clickAndSave(room.getByRole('button', { name: 'Voting' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens the public vote ledger over cocktails and plays the anonymous Conclave before the murder', async () => {
    const start = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'cocktail-to-night', roleSeed: 32, publicSeed: 12 }
    )
    const [, banished, voter, ...others] = start.seats
    saveRun(localStorage, 'edition-local', {
      ...start,
      phase: 'cocktail',
      dayFlow: { day: 1, castleDay: true },
      seats: start.seats.map((seat) =>
        seat.id === banished.id
          ? { ...seat, exit: { cause: 'banished', day: 1, revealedRole: 'loyal' } }
          : seat
      ),
      lastTable: {
        banishedId: banished.id,
        blind: false,
        tally: { [banished.id]: 2 },
        tiedByDraw: false,
        revealedBallots: [{ voterId: voter.id, targetId: banished.id }],
      },
      private: { ...start.private, betrayers: others.slice(0, 3).map(({ id }) => id) },
    })
    render(<BetrayalsScreen />)
    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(tv.getByRole('heading', { name: 'Cocktails' })).toBeVisible()
    fireEvent.click(tv.getByRole('button', { name: 'All Votes' }))
    const ledger = within(screen.getByRole('dialog', { name: 'All Round Table votes' }))
    expect(ledger.getByRole('list', { name: 'All ballots' })).toHaveTextContent(voter.name)
    expect(ledger.getByText(/They were a Loyal/)).toBeVisible()
    fireEvent.click(ledger.getByRole('button', { name: 'Back to Cocktails' }))
    await clickAndSave(screen.getByRole('button', { name: 'Continue to Night' }))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'nightfall')
    expect(document.querySelectorAll('.betrayals-nightfall__windows')).toHaveLength(3)
    await finishCinematic()
    expect(tv.getByText('Everyone is trying to sleep. However, evil never sleeps.')).toBeVisible()
    expect(screen.getAllByRole('button', { name: /Asleep/ }).length).toBeGreaterThan(0)
    await clickAndSave(screen.getByRole('button', { name: 'Go to sleep' }))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'conclave-shadow')
    await finishCinematic()
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'death-letter')
    const pending = restoreRun(localStorage, 'edition-local')
    expect(pending.status).toBe('ready')
    if (pending.status !== 'ready') throw new Error('Expected the night result to be saved')
    const victimId = pending.run.private.pendingNight?.targetId
    const victimSeat = document.querySelector(`[data-seat-id="${victimId}"]`)
    expect(victimSeat).toHaveAttribute('data-asleep', 'true')
    expect(victimSeat?.querySelector('[data-seal="night"]')).toBeNull()
    await finishCinematic()
    expect(victimSeat).not.toHaveAttribute('data-asleep')
    expect(victimSeat?.querySelector('[data-seal="night"]')).toBeInTheDocument()
    expect(tv.getByText('The corridors are still. Dawn is close.')).toBeVisible()
    expect(tv.queryByText('Everyone is trying to sleep. However, evil never sleeps.')).toBeNull()
    await clickAndSave(screen.getByRole('button', { name: 'Open Dawn' }))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'castle-wakes')
    await finishCinematic()
    expect(screen.getByRole('heading', { name: 'Breakfast' })).toBeVisible()
  })

  it('explains whose banishment triggered Last Will and whose allegiance it revealed', () => {
    const start = startCastleRoleNight('doctor')
    const [owner, target] = start.seats.filter(
      ({ id }) => id !== start.humanId && !start.private.betrayers.includes(id)
    )
    saveRun(localStorage, 'edition-local', {
      ...start,
      phase: 'cocktail',
      dayFlow: { day: start.day, castleDay: true },
      lastTable: {
        banishedId: owner.id,
        blind: false,
        tally: { [owner.id]: 1 },
        tiedByDraw: false,
      },
      seats: start.seats.map((seat) =>
        seat.id === owner.id
          ? { ...seat, exit: { cause: 'banished', day: start.day, revealedRole: 'loyal' } }
          : seat
      ),
      private: {
        ...start.private,
        castleRoles: [
          { guestId: start.humanId, roleId: 'doctor', status: 'ready' },
          {
            guestId: owner.id,
            roleId: 'last-will',
            status: 'used',
            used: {
              roleId: 'last-will',
              day: start.day,
              targetId: target.id,
              allegiance: 'loyal',
            },
          },
        ],
      },
    })
    render(<BetrayalsScreen />)

    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(
      tv.getByText(
        `After being banished, ${owner.name} used Last Will to reveal one guest. ${target.name} belongs to the Loyals.`
      )
    ).toBeVisible()
    expect(screen.getByRole('button', { name: target.name })).toBeVisible()
  })

  it('opens the runoff from Play and explains how to vote inside the Faux TV', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'table-runoff-prompt', roleSeed: 32, publicSeed: 12 }
    )
    const table = { ...run, phase: 'round-table' as const }
    const [, first, second, third] = table.seats
    const counted = resolveTable(
      table,
      commandToken(table),
      table.seats.map(({ id }, index) => ({
        voterId: id,
        targetId:
          index === 0 ? third.id : index === 2 || (index >= 3 && index < 14) ? first.id : second.id,
      }))
    )
    expect(counted.runoffIds).toEqual([first.id, second.id].sort())
    saveRun(localStorage, 'edition-local', counted)
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    render(<BetrayalsScreen />)

    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    const instruction = 'Select a highlighted guest, then vote.'
    expect(tv.queryByText(instruction)).not.toBeInTheDocument()
    expect(tv.getByText('Runoff among 2 tied guests')).toHaveClass('round-table-feed__sr-only')
    expect(tv.getByRole('button', { name: 'All Votes' })).toBeVisible()
    const roster = within(screen.getByRole('list', { name: 'Contestant roster' }))
    const nominee = roster.getByRole('button', { name: first.name + ', Tied in the runoff' })
    expect(nominee).toHaveAttribute('aria-disabled', 'true')

    await clickAndSave(screen.getByRole('button', { name: 'Open runoff ballot' }))
    expect(tv.getByText(instruction)).toBeVisible()
    expect(nominee).not.toHaveAttribute('aria-disabled')
    expect(roster.getByRole('button', { name: third.name })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    expect(screen.getByRole('button', { name: 'Lock vote' })).toBeDisabled()
    fireEvent.click(nominee)
    expect(tv.getByText('Your vote: ' + first.name)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Lock vote' })).toBeEnabled()
  })

  it('keeps a completed vote count visible after a private check-in', async () => {
    const start = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'table-check-in', roleSeed: 32, publicSeed: 12 }
    )
    const table = { ...start, phase: 'round-table' as const }
    const [, target, alternate] = table.seats
    const counted = resolveTable(
      table,
      commandToken(table),
      table.seats.map(({ id }) => ({
        voterId: id,
        targetId: id === target.id ? alternate.id : target.id,
      }))
    )
    saveRun(localStorage, 'edition-local', counted)
    render(<BetrayalsScreen />)
    const feed = within(screen.getByRole('region', { name: 'Round Table vote count' }))
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Round Table ballot reveal' })).getByRole(
        'button',
        {
          name: 'All Votes',
        }
      )
    )
    fireEvent.click(screen.getByRole('button', { name: 'Return to vote totals' }))
    expect(feed.getByRole('status')).toHaveTextContent('The count is complete.')
    expect(
      within(screen.getByRole('region', { name: 'Faux TV' })).getByRole('button', {
        name: 'All Votes',
      })
    ).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: /^Social/ }))
    const social = within(screen.getByRole('dialog', { name: 'Social' }))
    const guests = within(social.getByRole('region', { name: 'Player roster' }))
    fireEvent.click(guests.getAllByRole('button')[0])
    expect(social.queryByRole('button', { name: /Plan a vote/ })).not.toBeInTheDocument()
    fireEvent.click(social.getByRole('button', { name: /Check in after the vote/ }))
    await clickAndSave(social.getByRole('button', { name: 'Execute' }))
    expect(social.getByLabelText('Energy: 4')).toBeVisible()
    fireEvent.click(social.getByRole('button', { name: 'Close social panel' }))

    expect(feed.getByRole('status')).toHaveTextContent('The count is complete.')
    expect(
      within(screen.getByRole('region', { name: 'Faux TV' })).getByRole('button', {
        name: 'All Votes',
      })
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Reveal result' })).toBeEnabled()
  })

  it('keeps the revealed contestant in their original seat after a banishment', async () => {
    const play = vi.mocked(SoundManager.play)
    const release = vi.mocked(SoundManager.releaseExternalMusic)
    play.mockClear()
    release.mockClear()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test-banishment', roleSeed: 32, publicSeed: 12 }
    )
    const banished = run.seats.find(
      ({ id }) => id !== run.humanId && !run.private.betrayers.includes(id)
    )!
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'table-reveal',
      immunityId: run.humanId,
      private: {
        ...run.private,
        betrayers: run.seats
          .filter(({ id }) => id !== run.humanId && id !== banished.id)
          .slice(0, 3)
          .map(({ id }) => id),
        pendingTable: {
          banishedId: banished.id,
          blind: false,
          tally: { [banished.id]: 18 },
          tiedByDraw: false,
        },
      },
    })

    render(<BetrayalsScreen />)
    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    const cast = within(screen.getByRole('list', { name: 'Contestant roster' }))
    const position = cast
      .getAllByRole('button')
      .indexOf(cast.getByRole('button', { name: banished.name }))
    expect(tv.getByText('The ballots are sealed.')).toBeVisible()
    await clickAndSave(screen.getByRole('button', { name: 'Reveal result' }))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'departure')
    await waitFor(
      () => expect(play).toHaveBeenCalledWith('tv:betrayals_role_loyal', { volume: 0.82 }),
      { timeout: 3500 }
    )
    const loyal = play.mock.calls.findIndex(([key]) => key === 'tv:betrayals_role_loyal')
    const tableMusic = release.mock.calls.findIndex(([, audio]) =>
      audio.src.includes('the-round-table')
    )
    expect(tableMusic).toBeGreaterThanOrEqual(0)
    expect(release.mock.invocationCallOrder[tableMusic]).toBeLessThan(
      play.mock.invocationCallOrder[loyal]
    )
    await finishCinematic()
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'nightfall')
    await finishCinematic()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(tv.getByText(banished.name + ' was banished. A Loyal.')).toBeVisible()
    const seats = cast.getAllByRole('button')
    expect(seats).toHaveLength(25)
    expect(seats[position]).toHaveAccessibleName(banished.name + ', Banished, Loyal')
    expect(screen.queryByRole('region', { name: 'Private conclave' })).not.toBeInTheDocument()
    await clickAndSave(screen.getByRole('button', { name: 'Play: follow the Night' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(cast.getAllByRole('button', { name: /Asleep/ })).toHaveLength(24)
    expect(
      cast
        .getAllByRole('button', { name: /Asleep/ })
        .map((seat) => seat.querySelector('.betrayals-sleep-mask img'))
        .find(Boolean)
    ).toHaveAttribute('src', expect.stringContaining('assets/betrayals/sleep-mask.webp'))
    expect(seats[position]).not.toHaveAttribute('data-asleep')
    await clickAndSave(screen.getByRole('button', { name: 'Open Dawn' }))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'death-letter')
    await finishCinematic()
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'castle-wakes')
    await finishCinematic()
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'awakening')
    expect(screen.getByRole('dialog')).toHaveAttribute('data-reduced', 'true')
    await finishCinematic()
    expect(cast.getAllByRole('button', { name: /Eliminated at Night/ })).toHaveLength(1)
    expect(
      cast.getByRole('button', { name: /Eliminated at Night/ }).querySelector('[data-mourning]')
    ).toBeNull()
    expect(
      seats.some((seat) => seat.querySelector('img[data-mourning][src$="_sad_avatar.webp"]'))
    ).toBe(true)
    expect(cast.queryByRole('button', { name: /Asleep/ })).not.toBeInTheDocument()
  })

  it.each([true, false])(
    'keeps the Conclave discussion and ballot connected with animations %s',
    async (animated) => {
      const run = startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: 'conclave-presentation', roleSeed: 32, publicSeed: 12 }
      )
      const night = {
        ...run,
        phase: 'night' as const,
        presentation: animated
          ? (['nightfall', 'conclave-arrival'] as const).slice()
          : ['conclave-arrival' as const],
        private: {
          ...run.private,
          betrayers: run.seats.slice(0, 4).map(({ id }) => id),
          hiddenBetrayerIds: [run.seats[3].id],
        },
      }
      const vote = getConclaveView(night, run.humanId)!
      const firstLine = vote.discussion[0]
      const secondLine = vote.discussion[1]
      if (!animated) {
        localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
      }
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
      saveRun(localStorage, 'edition-local', night)
      render(<BetrayalsScreen />)

      if (animated) {
        expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'nightfall')
        expect(screen.getByRole('main', { hidden: true })).toHaveAttribute(
          'data-conclave-cover',
          'true'
        )
        await finishCinematic()
        const room = screen.getByRole('dialog', { name: 'The Conclave' })
        const conclave = within(room)
        const film = room.querySelector('.conclave-film')
        await clickAndSave(conclave.getByRole('button', { name: 'Skip cinematic' }))
        expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
          status: 'ready',
          run: { private: { humanConclaveGuestIds: run.seats.slice(0, 3).map(({ id }) => id) } },
        })
        expect(conclave.getByText(firstLine.argument)).toBeVisible()
        expect(room.querySelector('.conclave-film')).toBe(film)
        fireEvent.click(conclave.getByRole('button', { name: 'Continue' }))
        expect(conclave.getByText(secondLine.argument)).toBeVisible()
        expect(room.querySelector('.conclave-film')).toBe(film)
        fireEvent.click(conclave.getByRole('button', { name: 'Skip to ballot' }))
        const ballot = within(conclave.getByRole('region', { name: 'Night ballot' }))
        expect(conclave.getByRole('button', { name: 'Lock Night choice' })).toBeDisabled()
        fireEvent.click(ballot.getAllByRole('button')[0])
        expect(conclave.getByRole('button', { name: 'Lock Night choice' })).toBeEnabled()
      } else {
        expect(screen.queryByRole('dialog', { name: 'The Conclave' })).not.toBeInTheDocument()
        const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
        expect(tv.getByText(firstLine.argument)).toBeVisible()
        fireEvent.click(screen.getByRole('button', { name: 'Play: next Conclave speaker' }))
        expect(tv.getByText(secondLine.argument)).toBeVisible()
        expect(tv.queryByText(firstLine.argument)).not.toBeInTheDocument()
      }
    }
  )

  it('opens the full recruitment gallery for the sole human Betrayer with animations off', async () => {
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'human-recruits', roleSeed: 32, publicSeed: 12 }
    )
    const betrayers = run.seats.slice(0, 3).map(({ id }) => id)
    const immune = run.seats[3]
    const recruit = run.seats.at(-1)!
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'night',
      day: 4,
      immunityId: immune.id,
      seats: run.seats.map((seat) =>
        seat.id !== run.humanId && betrayers.includes(seat.id)
          ? { ...seat, exit: { cause: 'banished', day: 3 } }
          : seat
      ),
      private: { ...run.private, betrayers },
    })
    render(<BetrayalsScreen />)

    const conclave = within(screen.getByRole('dialog', { name: 'The Conclave' }))
    expect(conclave.getByRole('heading', { name: 'A Quiet Knock' })).toBeVisible()
    const gallery = within(conclave.getByRole('list', { name: 'Eligible contestants' }))
    expect(gallery.getAllByRole('button')).toHaveLength(21)
    expect(gallery.queryByRole('button', { name: immune.name })).not.toBeInTheDocument()
    expect(conclave.getByRole('button', { name: 'Send ultimatum' })).toBeDisabled()
    fireEvent.click(gallery.getByRole('button', { name: recruit.name }))
    await clickAndSave(conclave.getByRole('button', { name: 'Send ultimatum' }))

    const reply = screen.getByRole('dialog', {
      name: /The ultimatum was accepted|The ultimatum was refused/,
    })
    expect(reply).toHaveAttribute('data-scene', 'recruitment-answer')
    const accepted = reply.getAttribute('data-recruitment-response') === 'accepted'
    await clickAndSave(within(reply).getByRole('button', { name: 'Continue' }))
    if (accepted)
      expect(
        screen.getByRole('button', { name: /Play: next Conclave speaker|Lock Night choice/ })
      ).toBeVisible()
    else
      expect(
        within(screen.getByRole('region', { name: 'Faux TV' })).getByText(/refused the ultimatum/)
      ).toBeVisible()
  })

  it.each([
    { kind: 'invitation', accept: true, verdict: 'You joined the Betrayers', phase: 'dawn' },
    { kind: 'invitation', accept: false, verdict: 'You stayed Loyal', phase: 'dawn' },
    { kind: 'ultimatum', accept: true, verdict: 'You joined the Betrayers', phase: 'night' },
    { kind: 'ultimatum', accept: false, verdict: 'You stayed Loyal', phase: 'dawn' },
  ] as const)(
    'presents the real $kind and saves its $accept response before $phase',
    async ({ kind, accept, verdict, phase }) => {
      const fixture = recruitmentPlaytestNight(kind, 'screen-test')
      saveRun(localStorage, 'edition-local', fixture)
      let app = render(<BetrayalsScreen />)
      await clickAndSave(screen.getByRole('button', { name: 'Go to sleep' }))
      if (kind === 'invitation' && !accept) {
        const saved = restoreRun(localStorage, 'edition-local')
        if (saved.status !== 'ready') throw new Error('Expected to resume the invitation')
        app.unmount()
        saveRun(localStorage, 'edition-local', { ...saved.run, presentation: undefined })
        app = render(<BetrayalsScreen />)
      }
      const offer = screen.getByRole('dialog')
      expect(offer).toHaveAttribute('data-scene', 'recruitment-offer')
      expect(offer).toHaveAttribute('data-recruitment-kind', kind)
      expect(
        within(offer).queryByRole('button', { name: 'Join the Betrayers' })
      ).not.toBeInTheDocument()
      if (kind !== 'invitation' || accept) {
        expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
          status: 'ready',
          run: { phase: 'night', presentation: ['recruitment-offer'] },
        })
      }
      fireEvent.click(within(offer).getByRole('button', { name: 'Skip to decision' }))
      expect(
        within(offer).getByRole('heading', {
          name: kind === 'ultimatum' ? 'The ultimatum' : 'An invitation from the Conclave',
        })
      ).toBeVisible()
      if (kind === 'ultimatum') {
        expect(within(offer).getByText(/Echo is the last Betrayer/)).toBeVisible()
      } else {
        expect(within(offer).queryByText(/Echo|Ivy/)).not.toBeInTheDocument()
        expect(offer.querySelector('.betrayals-hotel__camera img')).toHaveAttribute(
          'src',
          expect.stringContaining('/hotel-night/letter.webp')
        )
      }
      const choice = accept
        ? 'Join the Betrayers'
        : kind === 'invitation'
          ? 'Decline and stay Loyal'
          : 'Decline and leave'
      const imageSelector =
        kind === 'ultimatum' ? '.recruitment-visitor__figure' : '.betrayals-cine__backdrop'
      const beforeReply = offer.querySelector(imageSelector)
      expect(beforeReply).toBeVisible()
      await clickAndSave(within(offer).getByRole('button', { name: choice }))
      const liveReply = screen.getByRole('dialog')
      expect(liveReply).toBe(offer)
      expect(liveReply).toHaveAttribute('data-scene', 'recruitment-answer')
      expect(liveReply.querySelector(imageSelector)).toBe(beforeReply)
      expect(within(liveReply).getByRole('heading', { name: verdict })).toBeVisible()
      if (kind === 'invitation') {
        expect(liveReply.querySelector('.recruitment-letter__message')).toHaveTextContent(
          accept ? 'I will join you.' : 'I will stay Loyal.'
        )
      }
      expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
        status: 'ready',
        run: {
          phase: phase === 'night' ? 'night' : 'night-resolved',
          presentation: ['recruitment-answer'],
        },
      })
      app.unmount()
      localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
      render(<BetrayalsScreen />)

      const reaction = screen.getByRole('dialog')
      expect(reaction).toHaveAttribute('data-scene', 'recruitment-answer')
      expect(reaction).toHaveAttribute(
        'data-recruitment-response',
        accept ? 'accepted' : 'declined'
      )
      expect(within(reaction).getByRole('heading', { name: verdict })).toBeVisible()
      expect(reaction.querySelector('[data-reply]')).toHaveAttribute(
        'data-reply',
        accept ? 'joined' : kind === 'ultimatum' ? 'left' : 'loyal'
      )
      await clickAndSave(within(reaction).getByRole('button', { name: 'Continue' }))
      let murderVictim: string | null = kind === 'ultimatum' && !accept ? 'human' : null
      if (phase === 'night') {
        let speaker = screen.queryByRole('button', { name: 'Play: next Conclave speaker' })
        while (speaker) {
          fireEvent.click(speaker)
          speaker = screen.queryByRole('button', { name: 'Play: next Conclave speaker' })
        }
        const saved = restoreRun(localStorage, 'edition-local')
        if (saved.status !== 'ready') throw new Error('Expected to resume the accepted ultimatum')
        const ballot = getConclaveView(saved.run, 'human')!
        const chooseNominee = (id: string) => {
          const button = screen
            .getByRole('list', { name: 'Contestant roster' })
            .querySelector<HTMLButtonElement>(`[data-seat-id="${id}"]`)
          if (!button) throw new Error('Expected a murder candidate in the gallery')
          fireEvent.click(button)
        }
        chooseNominee(ballot.proposals[0]?.nomineeId ?? ballot.targetIds[0])
        await clickAndSave(screen.getByRole('button', { name: 'Lock Night choice' }))
        let outcome = restoreRun(localStorage, 'edition-local')
        if (outcome.status !== 'ready') throw new Error('Expected the same-night ballot')
        if (outcome.run.phase === 'night') {
          chooseNominee(getConclaveView(outcome.run, 'human')!.targetIds[0])
          await clickAndSave(screen.getByRole('button', { name: 'Lock runoff vote' }))
          outcome = restoreRun(localStorage, 'edition-local')
          if (outcome.status !== 'ready') throw new Error('Expected the same-night runoff')
        }
        expect(outcome.run).toMatchObject({ day: fixture.day, phase: 'night-resolved' })
        expect(outcome.run.presentation).not.toContain('recruitment-answer')
        expect(outcome.run.private.conclaveVote?.nominations.map(({ voterId }) => voterId)).toEqual(
          expect.arrayContaining(['human', 'echo'])
        )
        murderVictim = outcome.run.private.pendingNight!.targetId
        expect(murderVictim).not.toBeNull()
        await clickAndSave(screen.getByRole('button', { name: 'Skip elimination' }))
      }
      await clickAndSave(screen.getByRole('button', { name: 'Open Dawn' }))
      expect(restoreRun(localStorage, 'edition-local')).toMatchObject({
        status: 'ready',
        run: { phase: 'dawn', lastDawn: { eliminatedId: murderVictim } },
      })
    }
  )

  it('lets an invited Loyal answer privately before showing the recruiter', async () => {
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'human-invited', roleSeed: 32, publicSeed: 12 }
    )
    const recruiter = run.seats[1]
    const betrayers = run.seats.slice(1, 4).map(({ id }) => id)
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'night',
      day: 4,
      seats: run.seats.map((seat) =>
        seat.id !== recruiter.id && betrayers.includes(seat.id)
          ? { ...seat, exit: { cause: 'banished', day: 3 } }
          : seat
      ),
      private: { ...run.private, betrayers, humanRecruitmentOffered: true },
    })
    render(<BetrayalsScreen />)

    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(tv.getByText('A sealed invitation')).toBeVisible()
    expect(tv.queryByText(recruiter.name, { exact: false })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Decline and leave' })).toBeEnabled()
    await clickAndSave(screen.getByRole('button', { name: 'Join the Betrayers' }))
    expect(
      tv.getByText(`You joined the Betrayers. ${recruiter.name} is your teammate.`)
    ).toBeVisible()
  })

  it('shows an unaffected Loyal only the attendance result after a recruit joins', async () => {
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'recruitment-breakfast', roleSeed: 32, publicSeed: 12 }
    )
    const [recruiter, first, second, recruit] = run.seats.slice(1, 5)
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'night-resolved',
      day: 4,
      seats: run.seats.map((seat) =>
        [first.id, second.id].includes(seat.id)
          ? { ...seat, exit: { cause: 'banished', day: 3 } }
          : seat
      ),
      private: {
        ...run.private,
        betrayers: [recruiter.id, first.id, second.id, recruit.id],
        pendingNight: { targetId: null, blocked: false, recruitedId: recruit.id },
      },
    })
    render(<BetrayalsScreen />)

    const tv = within(screen.getByRole('region', { name: 'Faux TV' }))
    expect(tv.queryByText(/recruit|invitation/i)).not.toBeInTheDocument()
    await clickAndSave(screen.getByRole('button', { name: 'Open Dawn' }))
    expect(tv.getByText('Everyone returned.')).toBeVisible()
    expect(tv.queryByText(/recruit|invitation/i)).not.toBeInTheDocument()
  })

  it('lets a gift recipient bluff in the Inbox and pass the shield on in Social', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'night-shield-handoff', roleSeed: 32, publicSeed: 12 }
    )
    const [human, donor, recipient, other] = run.seats
    const table = {
      ...run,
      phase: 'shield-deals' as const,
      private: { ...run.private, nightShieldIds: [donor.id, other.id] },
    }
    const gifted = applySocialMove(table, commandToken(table), {
      actorId: donor.id,
      recipientId: human.id,
      kind: 'shield-gift',
    })
    saveRun(localStorage, 'edition-local', gifted)
    render(<BetrayalsScreen />)

    const roster = within(screen.getByRole('list', { name: 'Contestant roster' }))
    expect(roster.getByRole('button', { name: 'Georgi, Night Shield' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /^Inbox/ }))
    const inbox = within(screen.getByRole('dialog', { name: 'Incoming interactions' }))
    expect(inbox.getByText('Night Shield received')).toBeVisible()
    expect(inbox.getByRole('button', { name: 'Keep it private' })).toBeVisible()
    await clickAndSave(inbox.getByRole('button', { name: 'Say I have none' }))
    expect(inbox.getByText(/you told .* you have no Night Shield/i)).toBeVisible()
    fireEvent.click(inbox.getByRole('button', { name: 'Close inbox' }))

    fireEvent.click(screen.getByRole('button', { name: /^Social/ }))
    const social = within(screen.getByRole('dialog', { name: 'Social' }))
    const guests = within(social.getByRole('region', { name: 'Player roster' }))
    fireEvent.click(guests.getByRole('button', { name: new RegExp(recipient.name) }))
    fireEvent.click(social.getByRole('tab', { name: 'Shields' }))
    fireEvent.click(social.getByRole('button', { name: /Say you have no shield/ }))
    await clickAndSave(social.getByRole('button', { name: 'Execute' }))
    fireEvent.click(social.getByRole('button', { name: /Gift a Night Shield/ }))
    await clickAndSave(social.getByRole('button', { name: 'Give shield' }))
    expect(social.getByText(/You gave .* a Night Shield. .*you didn't have one/)).toBeVisible()
    expect(social.getByRole('button', { name: /Gift a Night Shield/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    const shieldTalk = [/Say you have a shield/, /Say you have no shield/, /Ask about their shield/]
    for (const name of shieldTalk) {
      expect(social.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true')
    }
    fireEvent.click(
      social.getByRole('button', { name: `Deselect ${recipient.name} and show roster` })
    )
    fireEvent.click(social.getByRole('button', { name: new RegExp(other.name) }))
    for (const name of shieldTalk) {
      expect(social.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'false')
    }
    fireEvent.click(social.getByRole('button', { name: 'Close social panel' }))
    expect(roster.getByRole('button', { name: 'Georgi' })).toBeVisible()
    expect(roster.getByRole('button', { name: recipient.name })).toBeVisible()
    const saved = restoreRun(localStorage, 'edition-local')
    expect(saved.status).toBe('ready')
    expect(saved.status === 'ready' && saved.run.private.nightShieldIds).toEqual([
      recipient.id,
      other.id,
    ])
  })

  it('plays the morning transition and privately tells you when your Night Shield worked', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'test-shielded-night', roleSeed: 32, publicSeed: 12 }
    )
    const target = run.seats[0]
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'night-resolved',
      private: {
        ...run.private,
        betrayers: run.seats.slice(1, 4).map(({ id }) => id),
        nightShieldIds: [target.id],
        pendingNight: { targetId: target.id, blocked: true, byDraw: false },
      },
    })
    render(<BetrayalsScreen />)

    await clickAndSave(screen.getByRole('button', { name: 'Open Dawn' }))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'castle-wakes')
    await finishCinematic()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Breakfast' })).toBeVisible()
    expect(screen.getByText('Your Night Shield stopped the Conclave’s attempt.')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Eliminated at Night/ })).not.toBeInTheDocument()
  })

  it('uses the roster mark for a night elimination when Animations is off', async () => {
    localStorage.setItem('betrayals.preferences.v1', JSON.stringify({ reducedMotion: true }))
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'quick-night-exit', roleSeed: 32, publicSeed: 12 }
    )
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'night-resolved',
      presentation: ['death-letter'],
      private: {
        ...run.private,
        pendingNight: { targetId: run.humanId, blocked: false, byDraw: false },
      },
    })
    render(<BetrayalsScreen />)
    const quickExit = within(screen.getByRole('dialog', { name: 'Georgi was eliminated at night' }))
    const tile = screen.getByRole('button', { name: 'Georgi, Eliminated at Night' })
    expect(tile.querySelector('[data-brief-exit-mark] img')).toHaveAttribute(
      'src',
      expect.stringContaining('evictionmark/evictionmark.png')
    )
    await clickAndSave(quickExit.getByRole('button', { name: 'Skip elimination' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(tile).toHaveAttribute('data-exit', 'night')
  })

  it.each([false, true])(
    'adds morning roll call only as a fallback for a night film (animations off: %s)',
    async (animationsOff) => {
      localStorage.setItem(
        'betrayals.preferences.v1',
        JSON.stringify({ reducedMotion: animationsOff })
      )
      const run = startRun(
        { id: 'human', name: 'Georgi' },
        BETRAYALS_AI_POOL,
        { realityMode: 'off' },
        { id: 'resolve-night-film', roleSeed: 32, publicSeed: 12 }
      )
      const victim = run.seats.find(
        ({ id }) => id !== run.humanId && !run.private.betrayers.includes(id)
      )!
      saveRun(localStorage, 'edition-local', {
        ...run,
        phase: 'night-resolved',
        private: {
          ...run.private,
          pendingNight: { targetId: victim.id, blocked: false },
        },
      })
      render(<BetrayalsScreen />)
      vi.useFakeTimers()
      try {
        await clickAndSave(screen.getByRole('button', { name: 'Open Dawn' }))
        if (animationsOff) {
          expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'awakening')
          expect(screen.getByText(victim.name + ' is missing.')).toBeVisible()
          await finishCinematic()
        } else {
          expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'death-letter')
          for (const duration of [2200, 2450, 2650, 3600, 5000]) {
            act(() => vi.advanceTimersByTime(duration))
          }
          await clickAndSave(screen.getByRole('button', { name: 'Continue' }))
          expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'castle-wakes')
          await finishCinematic()
        }
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(
          screen.getByRole('button', { name: victim.name + ', Eliminated at Night' })
        ).toBeVisible()
      } finally {
        vi.useRealTimers()
      }
    }
  )

  it('remembers the completed personal letter when resuming at Dawn', async () => {
    const run = startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'personal-night-film', roleSeed: 32, publicSeed: 12 }
    )
    saveRun(localStorage, 'edition-local', {
      ...run,
      phase: 'night-resolved',
      presentation: ['death-letter'],
      private: { ...run.private, pendingNight: { targetId: run.humanId, blocked: false } },
    })
    vi.useFakeTimers()
    try {
      const firstVisit = render(<BetrayalsScreen />)
      for (const duration of [2200, 2450, 2650, 3600, 5000]) {
        act(() => vi.advanceTimersByTime(duration))
      }
      await clickAndSave(screen.getByRole('button', { name: 'Continue' }))
      firstVisit.unmount()
      render(<BetrayalsScreen />)

      await clickAndSave(screen.getByRole('button', { name: 'Open Dawn' }))
      expect(screen.getByRole('dialog')).toHaveAttribute('data-scene', 'castle-wakes')
      await finishCinematic()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Georgi, Eliminated at Night' })).toBeVisible()
    } finally {
      vi.useRealTimers()
    }
  })
})
