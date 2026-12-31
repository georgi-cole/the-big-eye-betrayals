import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BETRAYALS_AI_POOL } from './cast'
import {
  FINALE_LETTER_MS,
  FINALE_PLAYER_SHOTS,
  finaleFilmRequest,
  forestOutcome,
  forestPlates,
  forestPortrait,
  type FinaleFilmRequest,
  useFinaleFilm,
} from './finaleFilmMedia'
import { startRun } from './run'
import { settleRun } from './settlement'
import { presentationAfter } from './presentation'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const cast = [
  { id: 'ash', name: 'Ash' },
  { id: 'echo', name: 'Echo' },
  { id: 'human', name: 'Player', human: true, portrait: '/assets/custom/portrait.webp' },
]
const request: FinaleFilmRequest = { id: 'finale-fixture', kind: 'decision', cast }

function trackImages(waitForDecode?: (file: string) => Promise<void> | undefined) {
  const requests: string[] = []
  vi.stubGlobal(
    'Image',
    class {
      src = ''
      async decode() {
        requests.push(this.src)
        await waitForDecode?.(this.src)
      }
      removeAttribute() {
        this.src = ''
      }
    }
  )
  return requests
}

it('loads at the forest and morphs once for the current cast', async () => {
  vi.useFakeTimers()
  const requests = trackImages()
  const initialProps: { chapter: FinaleFilmRequest | null } = { chapter: null }
  const { result, rerender } = renderHook(({ chapter }) => useFinaleFilm(chapter, false), {
    initialProps,
  })
  expect(result.current).toBeNull()
  expect(requests).toHaveLength(0)

  await act(async () => rerender({ chapter: request }))
  expect(result.current).toEqual({ kind: 'loading', progress: 1 })
  expect(requests).toHaveLength(Object.keys(forestPlates).length + cast.length)
  expect(requests).toEqual(
    expect.arrayContaining([
      expect.stringContaining('finale-film/v1/shots/ash.jpg'),
      expect.stringContaining('finale-film/v1/shots/echo.jpg'),
      expect.stringContaining('finale-film/v1/' + FINALE_PLAYER_SHOTS),
    ])
  )
  act(() => vi.advanceTimersByTime(900))
  expect(result.current?.kind).toBe('letter')
  act(() => vi.advanceTimersByTime(FINALE_LETTER_MS))
  expect(result.current?.kind).toBe('ready')

  await act(async () =>
    rerender({ chapter: { ...request, kind: 'result', cast: cast.slice(0, 1) } })
  )
  expect(result.current?.kind).toBe('ready')
  expect(requests).toHaveLength(Object.keys(forestPlates).length + cast.length)
})

it('keeps archived Betrayer portraits sealed until results, preserving former seats', () => {
  const human = { id: 'human', name: 'Player' }
  const base = startRun(
    human,
    BETRAYALS_AI_POOL,
    { realityMode: 'off' },
    { id: 'forest-archive', roleSeed: 19, publicSeed: 24 }
  )
  const echo = { id: 'echo', name: 'Echo', exit: { cause: 'banished' as const, day: 8 } }
  const run = {
    ...base,
    phase: 'end-vote' as const,
    presentation: [],
    seats: [human, echo, { id: 'dex', name: 'Dex' }, { id: 'ivy', name: 'Ivy' }],
    private: { ...base.private, betrayers: ['echo', 'ivy'] },
  }
  const decision = finaleFilmRequest(run, true)
  expect(decision?.cast.map(({ id }) => id)).not.toContain('echo')
  const resultRun = {
    ...settleRun({ ...run, pot: 523 }, 'unanimous'),
    presentation: ['finale' as const],
  }
  const result = finaleFilmRequest(resultRun, false)
  expect(result?.cast.map(({ id }) => id)).not.toContain('echo')
  const outcome = forestOutcome(resultRun, result?.cast ?? [])
  expect(outcome).toMatchObject({ reason: 'unanimous', payouts: { ivy: 523 } })
  expect(outcome.traitors).toEqual([
    expect.objectContaining(echo),
    expect.objectContaining({ id: 'ivy' }),
  ])
})

it('uses the same first-person props when the player changes appearance', async () => {
  vi.useFakeTimers()
  const requests = trackImages()
  const player = { ...cast[2], portrait: '/assets/player_characters/character%2025/main.webp' }
  const { rerender } = renderHook(({ chapter }) => useFinaleFilm(chapter, false), {
    initialProps: { chapter: request },
  })
  await act(async () => rerender({ chapter: { ...request, cast: [...cast.slice(0, 2), player] } }))
  expect(forestPortrait(player)).toBeUndefined()
  expect(requests.filter((file) => file.endsWith(FINALE_PLAYER_SHOTS))).toHaveLength(1)
})

it('assigns each roster guest an intact sheet of angles for the pour and winner reveal', () => {
  const portraits = BETRAYALS_AI_POOL.map((guest) => forestPortrait(guest))
  expect(portraits.map((portrait) => portrait?.file)).toEqual(
    BETRAYALS_AI_POOL.map(({ id }) => 'shots/' + id + '.jpg')
  )
  for (const portrait of portraits) {
    expect(portrait?.pour).toHaveLength(4)
  }
})

it('waits for the guest walk atlas and path before playing a forest banishment', async () => {
  vi.useFakeTimers()
  const walkPath = 'assets/ceremonies/walks/ash.webp'
  let finishWalkDecode: () => void = () => {}
  const walkDecode = new Promise<void>((resolve) => {
    finishWalkDecode = resolve
  })
  const requests = trackImages((file) => (file.endsWith(walkPath) ? walkDecode : undefined))
  const { result } = renderHook(() =>
    useFinaleFilm({ ...request, kind: 'exile', exile: cast[0] }, false)
  )
  await act(async () => {})
  expect(result.current).toEqual({ kind: 'loading', progress: 0.5 })
  expect(requests).toEqual([
    expect.stringContaining('finale-film/v1/' + forestPlates.exile),
    expect.stringContaining(walkPath),
  ])

  await act(async () => finishWalkDecode())
  expect(result.current).toEqual({ kind: 'loading', progress: 1 })
  await act(async () => vi.advanceTimersByTimeAsync(900 + FINALE_LETTER_MS))
  expect(result.current?.kind).toBe('ready')
  if (result.current?.kind === 'ready') {
    expect([...result.current.images.keys()]).toEqual([forestPlates.exile, walkPath])
  }
})
it('offers a connection retry and keeps the TV fallback for this finale', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const requests = trackImages()
  const { result, rerender } = renderHook(({ chapter }) => useFinaleFilm(chapter, false), {
    initialProps: { chapter: request },
  })
  await waitFor(() => expect(result.current?.kind).toBe('offline'))
  act(() => {
    if (result.current?.kind === 'offline') result.current.watchWithout()
  })
  expect(result.current?.kind).toBe('broadcast')
  online.mockReturnValue(true)
  rerender({ chapter: { ...request, kind: 'result' } })
  expect(result.current?.kind).toBe('broadcast')
  expect(requests).toHaveLength(0)
})

it('offers the broadcast fallback when a media request stops responding', async () => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'Image',
    class {
      src = ''
      decode() {
        return new Promise(() => {})
      }
      removeAttribute() {
        this.src = ''
      }
    }
  )
  const { result } = renderHook(() => useFinaleFilm(request, false))
  await act(async () => {})
  expect(result.current?.kind).toBe('loading')
  await act(async () => vi.advanceTimersByTimeAsync(18_000))
  expect(result.current?.kind).toBe('offline')
})

it('retains every balanced sweep winner, including guests not in the featured forest cast', () => {
  const base = startRun(
    { id: 'human', name: 'Player' },
    BETRAYALS_AI_POOL,
    { realityMode: 'off' },
    { id: 'forest-sweep', roleSeed: 19, publicSeed: 24, ruleset: 'balanced-v2' }
  )
  const survivors = base.seats.filter(({ id }) => !base.private.betrayers.includes(id)).slice(0, 7)
  const run = {
    ...base,
    seats: base.seats.map((seat) =>
      survivors.includes(seat) ? seat : { ...seat, exit: { cause: 'banished' as const, day: 2 } }
    ),
    loyalSweep: { finalists: survivors.slice(0, 5).map(({ id }) => id) },
    presentation: [],
    pot: 70,
  }
  const completed = { ...run, phase: 'end-vote' as const }
  expect(presentationAfter({ ...run, phase: 'final-challenge' }, completed)).toEqual([])
  expect(finaleFilmRequest(completed, true)).toBeNull()
  const settled = { ...settleRun(run, 'last-betrayer'), presentation: ['finale' as const] }
  const request = finaleFilmRequest(settled, false)
  expect(request?.cast.length).toBeLessThanOrEqual(5)
  expect(forestOutcome(settled, request?.cast ?? []).winners.map(({ id }) => id)).toEqual(
    survivors.map(({ id }) => id)
  )
})
