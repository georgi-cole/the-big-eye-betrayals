import { seasonVictoryAmount } from './economy'
import { Capacitor } from '@capacitor/core'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { appearanceFromAssetUrl } from '../appearance/catalog'
import walkManifest from '../cinematic/ceremonies/walk-manifest.json'
import castArt from './darkForestCast.json'
import { forestPerformanceFile } from './darkForestPerformance'
import type { Seat, Run } from './run'
import { FINALE_CAST_SIZE } from './seasonPhases'
import { fireVoterIds } from './fireRules'

export const FINALE_FILM_DIR = 'assets/betrayals/finale-film/v1/'
export const FINALE_PLAYER_SHOTS = 'shots/player-pov.jpg'
const publishedFilm = 'https://georgi-cole.github.io/the-big-eye-betrayals/' + FINALE_FILM_DIR
export const FINALE_LETTER_MS = 1350
const loadingMinimumMs = 740
const downloadTimeoutMs = 18000

export const forestPlates = {
  clearing: 'ritual-clearing.jpg',
  victory: 'moon-victory.jpg',
  betrayal: 'betrayer-victory.jpg',
  exile: 'banishment-path.jpg',
  fire: 'embers-motion.webp',
  hearth: 'fire-continuity.jpg',
  goblet: 'player-goblet.webp',
} as const

export type ForestMember = Seat & { human?: boolean }

export type ForestWalkAtlas = {
  src: string
  frameWidth: number
  height: number
  frames: number
  frameMs: number
}

const walkAssets: Readonly<Partial<Record<string, ForestWalkAtlas>>> = walkManifest.characters

export function forestExileWalk({ human, id, portrait }: ForestMember) {
  const fallback = walkManifest.characters['character-5']
  if (!human) return walkAssets[id] ?? fallback
  const look = appearanceFromAssetUrl(portrait)
  return look?.kind === 'catalog'
    ? (walkAssets['character-' + Number(look.lookId.slice(3))] ?? fallback)
    : fallback
}

export type FinaleFilmImages = ReadonlyMap<string, HTMLImageElement>
export type FinaleFilmRequest = {
  id: string
  kind: 'decision' | 'votes' | 'table' | 'ballot' | 'exile' | 'result'
  cast: ForestMember[]
  exile?: ForestMember
}

export type ForestOutcome = {
  walletPayouts?: Readonly<Record<string, number>>
  betrayer: boolean
  potBurned?: boolean
  loyalSweep?: boolean
  reason?: NonNullable<Run['result']>['reason']
  payouts: Readonly<Record<string, number>>
  winners: ForestMember[]
  traitors: ForestMember[]
}

export function forestOutcome(
  run: Run,
  cast: readonly ForestMember[],
  playerPortrait?: string
): ForestOutcome {
  const payouts = run.result?.payouts ?? {}
  const betrayer = run.result?.winningRole === 'betrayer'
  return {
    betrayer,
    potBurned: run.result?.winningRole === 'none',
    loyalSweep: Boolean(run.loyalSweep),
    reason: run.result?.reason,
    payouts,
    walletPayouts: Object.fromEntries(
      Object.keys(payouts).map((id) => [id, seasonVictoryAmount(run, id)])
    ),
    winners: [
      ...cast.filter(({ id }) => Object.hasOwn(payouts, id)),
      ...(run.ruleset === 'balanced-v2' && run.loyalSweep
        ? run.seats
            .filter(
              ({ id }) => Object.hasOwn(payouts, id) && !cast.some((guest) => guest.id === id)
            )
            .map((seat) => ({
              ...seat,
              human: seat.id === run.humanId,
              portrait: seat.portrait ?? (seat.id === run.humanId ? playerPortrait : undefined),
            }))
        : []),
    ],
    traitors: [...new Set(run.private.betrayers)].flatMap((id) => {
      const seat = run.seats.find((guest) => guest.id === id)
      if (!seat) return []
      const human = id === run.humanId
      const portrait =
        seat.portrait ??
        (human ? playerPortrait : undefined) ??
        cast.find((guest) => guest.id === id)?.portrait
      return [{ ...seat, portrait, human }]
    }),
  }
}

export function forestPortrait(guest: ForestMember) {
  if (guest.human || !Object.hasOwn(castArt, guest.id)) return undefined
  return {
    ...castArt[guest.id as keyof typeof castArt],
    file: 'shots/' + guest.id + '.jpg',
  }
}

function forestAssets(guest: ForestMember) {
  if (guest.human) return [FINALE_PLAYER_SHOTS]
  const portrait = forestPortrait(guest)
  if (!portrait) return []
  return [portrait.file]
}
export function finaleFilmRequest(
  run: Run,
  decisionOpen: boolean,
  portrait?: string
): FinaleFilmRequest | null {
  const voters = new Set(fireVoterIds(run))
  const cast = run.seats
    .filter(({ id }) => voters.has(id))
    .map((seat) => ({
      ...seat,
      human: seat.id === run.humanId,
      portrait: seat.portrait ?? (seat.id === run.humanId ? portrait : undefined),
    }))
  if (!cast.length || cast.length > FINALE_CAST_SIZE) return null
  const cue = run.presentation?.[0]
  const request = { id: run.id, cast }
  if (
    !cue &&
    run.phase === 'end-vote' &&
    decisionOpen &&
    !(run.ruleset === 'balanced-v2' && run.loyalSweep)
  )
    return { ...request, kind: 'decision' }
  if (cue === 'fire-verdict' && run.fireVotes?.length) return { ...request, kind: 'votes' }
  if (cue === 'round-table' && run.phase === 'final-banishment')
    return { ...request, kind: 'table' }
  if (
    !cue &&
    (run.phase === 'final-banishment' ||
      (run.phase === 'table-reveal' && run.private.pendingTable?.blind))
  )
    return { ...request, kind: 'ballot' }
  if (cue === 'finale' && run.result) return { ...request, kind: 'result' }
  if (cue === 'departure' && run.lastTable?.blind) {
    const exile = run.seats.find(({ id }) => id === run.lastTable?.banishedId)
    if (exile) {
      return {
        ...request,
        kind: 'exile',
        exile: {
          ...exile,
          human: exile.id === run.humanId,
          portrait: exile.portrait ?? (exile.id === run.humanId ? portrait : undefined),
        },
      }
    }
  }
  return null
}

function finaleFilmURL(file: string) {
  if (file.startsWith('assets/ceremonies/walks/')) return import.meta.env.BASE_URL + file
  const base = Capacitor.isNativePlatform()
    ? publishedFilm
    : import.meta.env.BASE_URL + FINALE_FILM_DIR
  return base + file
}

export function forestPerformanceSource(id: string) {
  const file = forestPerformanceFile(id)
  return file && finaleFilmURL(file)
}

async function fetchFrame(file: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const image = new Image()
  image.decoding = 'async'
  let cancel: () => void = () => {}
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () => {
      image.removeAttribute('src')
      reject(signal.reason)
    }
  })
  signal.addEventListener('abort', cancel, { once: true })
  try {
    image.src = finaleFilmURL(file)
    await Promise.race([image.decode(), cancelled])
    if (signal.aborted) throw signal.reason
    return image
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}

export type FilmState =
  | { kind: 'loading'; progress: number }
  | { kind: 'offline'; retry: () => void; watchWithout: () => void }
  | { kind: 'letter' }
  | { kind: 'ready'; images: FinaleFilmImages }
  | { kind: 'broadcast' }

type Progress = {
  key: string
  count: number
  stage: 'loading' | 'letter' | 'failed' | 'ready'
  images?: FinaleFilmImages
}

export function useFinaleFilm(
  request: FinaleFilmRequest | null,
  reducedMotion: boolean
): FilmState | null {
  const runId = request?.id
  const exile = request?.kind === 'exile'
  const exileGuest = request?.exile
  const castFiles = request?.cast.flatMap(forestAssets) ?? []
  const canLoad = exile ? Boolean(exileGuest) : castFiles.length > 0
  const needed =
    exile && exileGuest
      ? [forestPlates.exile, forestExileWalk(exileGuest).src]
      : [...new Set([...Object.values(forestPlates), ...castFiles])].sort()
  const key = runId && canLoad ? runId + '|' + needed.join('|') : undefined
  const [fallbackRun, setFallbackRun] = useState<string>()
  const [retry, retryDownload] = useState(0)
  const [progress, setProgress] = useState<Progress>()
  const cache = useRef<
    | {
        id: string
        frames: Map<string, HTMLImageElement>
        opened: boolean
      }
    | undefined
  >(undefined)
  const filesForAttempt = useEffectEvent(() => needed)
  const useTV = reducedMotion || (runId !== undefined && fallbackRun === runId)

  useEffect(() => {
    if (!key || !runId || useTV) return
    const attemptKey = key
    const abort = new AbortController()
    const loaded =
      cache.current?.id === runId
        ? cache.current
        : {
            id: runId,
            frames: new Map<string, HTMLImageElement>(),
            opened: false,
          }
    cache.current = loaded
    const files = filesForAttempt()
    const pending = files.filter((file) => !loaded.frames.has(file))
    let delay: number | undefined
    let timeout: number | undefined
    let mounted = true

    async function download() {
      await Promise.resolve()
      if (!mounted) return
      if (pending.length && navigator.onLine === false) {
        setProgress({ key: attemptKey, count: 0, stage: 'failed' })
        return
      }
      let count = files.length - pending.length
      const ready = () => {
        loaded.opened = true
        setProgress({
          key: attemptKey,
          count,
          stage: 'ready',
          images: new Map(loaded.frames),
        })
      }
      if (!pending.length && loaded.opened) {
        ready()
        return
      }
      const started = performance.now()
      setProgress({ key: attemptKey, count, stage: 'loading' })
      try {
        timeout = window.setTimeout(() => abort.abort(), downloadTimeoutMs)
        await Promise.all(
          pending.map(async (file) => {
            const image = await fetchFrame(file, abort.signal)
            if (!mounted || abort.signal.aborted) return
            loaded.frames.set(file, image)
            count += 1
            setProgress({ key: attemptKey, count, stage: 'loading' })
          })
        )
        window.clearTimeout(timeout)
        if (!mounted || abort.signal.aborted) return
        if (loaded.opened) {
          ready()
          return
        }
        delay = window.setTimeout(
          () => {
            setProgress({ key: attemptKey, count, stage: 'letter' })
            delay = window.setTimeout(ready, FINALE_LETTER_MS)
          },
          Math.max(0, loadingMinimumMs - (performance.now() - started))
        )
      } catch {
        abort.abort()
        if (mounted) setProgress({ key: attemptKey, count, stage: 'failed' })
      } finally {
        window.clearTimeout(timeout)
      }
    }
    void download()
    return () => {
      mounted = false
      abort.abort()
      window.clearTimeout(delay)
      window.clearTimeout(timeout)
    }
  }, [key, retry, runId, useTV])

  if (!request) return null
  if (useTV || !canLoad) return { kind: 'broadcast' }
  if (
    progress?.stage === 'ready' &&
    progress.images &&
    needed.every((file) => progress.images?.has(file)) &&
    progress.key.startsWith(runId + '|')
  ) {
    return { kind: 'ready', images: progress.images }
  }
  if (progress?.key !== key) return { kind: 'loading', progress: 0 }
  if (progress?.stage === 'failed') {
    return {
      kind: 'offline',
      retry: () => {
        setProgress(undefined)
        retryDownload((value) => value + 1)
      },
      watchWithout: () => setFallbackRun(request.id),
    }
  }
  if (progress?.stage === 'letter') return { kind: 'letter' }
  return { kind: 'loading', progress: (progress?.count ?? 0) / needed.length }
}
