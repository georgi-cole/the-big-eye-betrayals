import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { competitionAttemptSeed } from '../components/MinigameHost/competitionAttemptSeed'
import type { GenericMinigameProps } from '../minigames/reactComponents'
import BetrayalsChallengeGame from './BetrayalsChallengeGame'
import { BETRAYALS_AI_POOL } from './cast'
import { canReverseChallenge, challengeRewindKey } from './challengeRewind'
import { challengeGame, challengePlayers, challengeSeed, scoreField } from './challengeRotation'
import { startRun, type Run } from './run'

const mock = vi.hoisted(() => ({ store: new Map<string, string>(), watch: vi.fn() }))
vi.mock('../services/ads/useRewardedAd', () => ({
  useRewardedAd: () => ({ pending: false, request: mock.watch }),
}))
vi.mock('../safety/playerSafety', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../safety/playerSafety')>()),
  getPlayerSafety: () => ({ ageBand: 'adult' }),
}))
vi.mock('../store/durablePersistence', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../store/durablePersistence')>()),
  getDurableItem: (key: string) => mock.store.get(key) ?? null,
  setDurableItem: (key: string, value: string) => (mock.store.set(key, value), true),
  removeDurableItem: (key: string) => mock.store.delete(key),
  flushDurablePersistence: async () => true,
}))
vi.mock('../minigames/quickTapRace/QuickTapRaceCanvasGame', () => ({
  default: ({
    seed,
    onFinish,
  }: Pick<GenericMinigameProps, 'seed'> & {
    onFinish?: (score?: number) => void
  }) => (
    <>
      <p>Seed {seed}</p>
      <button onClick={() => void onFinish?.(-1)}>Finish last</button>
      <button onClick={() => void onFinish?.(99999)}>Finish first</button>
      <button onClick={() => void onFinish?.()}>Forfeit</button>
    </>
  ),
}))
vi.mock('../components/MinigameHost/MinigameReadyCountdown', () => ({
  MinigameReadyCountdown: ({ onComplete }: { onComplete: () => void }) => (
    <button onClick={onComplete}>Start the retry</button>
  ),
}))

function challenge(phase: Run['phase'] = 'immunity') {
  const run = {
    ...startRun(
      { id: 'human', name: 'Georgi' },
      BETRAYALS_AI_POOL,
      { realityMode: 'off' },
      { id: 'challenge-retry', publicSeed: 28, roleSeed: 42 }
    ),
    phase,
  }
  return { run, game: challengeGame(run, 'quickTap')! }
}

describe('Betrayals Challenge Reverse Time', () => {
  beforeEach(() => {
    mock.store.clear()
    mock.watch.mockReset().mockResolvedValue(true)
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

  it('holds a completed last-place score, restores after reopening, and offers only one replay', async () => {
    const { run, game } = challenge()
    const applyResult = vi.fn().mockResolvedValue(true)
    const open = () =>
      render(<BetrayalsChallengeGame run={run} game={game} onFinish={applyResult} />)

    const first = open()
    await screen.findByText(`Seed ${challengeSeed(run)}`)
    fireEvent.click(screen.getByRole('button', { name: 'Finish last' }))
    expect(await screen.findByRole('dialog', { name: 'Last place' })).toBeVisible()
    expect(applyResult).not.toHaveBeenCalled()
    expect(mock.store.get(challengeRewindKey(run, game))).toContain('offered')
    first.unmount()

    const second = open()
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse time' }))
    await screen.findByRole('button', { name: 'Start the retry' })
    expect(mock.watch).toHaveBeenCalledExactlyOnceWith('competition_retry')
    expect(applyResult).not.toHaveBeenCalled()
    second.unmount()

    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Start the retry' }))
    await screen.findByText(`Seed ${competitionAttemptSeed(challengeSeed(run), 1)}`)
    fireEvent.click(screen.getByRole('button', { name: 'Finish last' }))
    expect(applyResult).toHaveBeenCalledExactlyOnceWith(
      -1,
      undefined,
      expect.objectContaining({
        betrayalsChallengeAttempt: 1,
        prizeEvidence: { vip: false },
      })
    )
    expect(screen.queryByRole('button', { name: 'Reverse time' })).toBeNull()
  })

  it('retains the original result when an ad fails and keeps it when the player declines', async () => {
    const { run, game } = challenge()
    const applyResult = vi.fn().mockResolvedValue(true)
    mock.watch.mockResolvedValue(false)
    render(<BetrayalsChallengeGame run={run} game={game} onFinish={applyResult} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Finish last' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse time' }))
    await screen.findByRole('alert')
    expect(applyResult).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Keep this result' }))
    await waitFor(() => expect(mock.store.has(challengeRewindKey(run, game))).toBe(false))
    expect(applyResult).toHaveBeenCalledExactlyOnceWith(
      -1,
      undefined,
      expect.objectContaining({ prizeEvidence: { vip: false } })
    )
  })

  it('keeps the first result if a started replay is interrupted', async () => {
    const { run, game } = challenge()
    const applyResult = vi.fn().mockResolvedValue(true)
    const open = () =>
      render(<BetrayalsChallengeGame run={run} game={game} onFinish={applyResult} />)

    const first = open()
    fireEvent.click(await screen.findByRole('button', { name: 'Finish last' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse time' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Start the retry' }))
    await screen.findByText(`Seed ${competitionAttemptSeed(challengeSeed(run), 1)}`)
    first.unmount()

    open()
    expect(await screen.findByRole('dialog', { name: 'Replay interrupted' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Reverse time' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Keep this result' }))
    await waitFor(() => expect(mock.store.has(challengeRewindKey(run, game))).toBe(false))
    expect(applyResult).toHaveBeenCalledExactlyOnceWith(
      -1,
      undefined,
      expect.objectContaining({ prizeEvidence: { vip: false } })
    )
  })

  it.each(['Finish first', 'Forfeit'])('does not open a replay after %s', async (button) => {
    const { run, game } = challenge()
    const applyResult = vi.fn().mockResolvedValue(true)
    render(<BetrayalsChallengeGame run={run} game={game} onFinish={applyResult} />)
    fireEvent.click(await screen.findByRole('button', { name: button }))
    expect(applyResult).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Reverse time' })).toBeNull()
  })

  it('keeps hidden Safety aliases in place, while score calculation uses the new opponents draw', () => {
    const { run, game } = challenge('safety')
    const original = challengePlayers(run, game)
    const retry = challengePlayers(run, game, undefined, 1)
    expect(retry.map(({ contestantId, id }) => [contestantId, id])).toEqual(
      original.map(({ contestantId, id }) => [contestantId, id])
    )
    expect(retry.map(({ precomputedScore }) => precomputedScore)).not.toEqual(
      original.map(({ precomputedScore }) => precomputedScore)
    )
    expect(
      scoreField(run, game, { score: 10, completion: { betrayalsChallengeAttempt: 1 } })
        .filter(({ contestantId }) => contestantId !== run.humanId)
        .map(({ score }) => score)
    ).toEqual(
      retry.filter(({ isHuman }) => !isHuman).map(({ precomputedScore }) => precomputedScore)
    )
  })

  it('honors feature-owned last-place ties and excludes the shared finale', () => {
    const { run, game } = challenge()
    const ids = challengePlayers(run, game).map(({ id }) => id)
    const winner = ids.find((id) => id !== run.humanId)!
    const result = {
      score: 0,
      completion: {
        authoritativeWinnerId: winner,
        authoritativeLastPlaceIds: [run.humanId, ids.at(-1)!],
      },
    }
    expect(canReverseChallenge(run, game, result)).toBe(true)
    expect(canReverseChallenge({ ...run, phase: 'final-challenge' }, game, result)).toBe(false)
  })
})
