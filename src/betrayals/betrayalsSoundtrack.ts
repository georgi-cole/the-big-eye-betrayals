import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { SoundManager } from '../services/sound/SoundManager'
import type { PresentationCue, Role, Run } from './run'

export type BetrayalsMusicScene =
  | 'intro-hub'
  | 'inside-castle'
  | 'dawn'
  | 'immunity'
  | 'safety'
  | 'end-vote'
  | 'round-table'
  | 'walk-of-shame'
  | 'conclave'
  | 'murder'
  | 'loyals-win'
  | 'betrayers-win'

type SoundtrackDefinition = {
  source: string
  remoteSource?: string
  fallbackSource?: string
  startAtSec: number
  loop: boolean
  volume: number
}

const soundtrackBase = `${import.meta.env.BASE_URL}assets/betrayals/music/`
const streamedBase = `${soundtrackBase}streamed/`
const offlineBase = `${soundtrackBase}offline/`
const hostedStreamedBase = new URL(
  'assets/betrayals/music/streamed/',
  'https://georgi-cole.github.io/the-big-eye-betrayals/'
).toString()

function soundtrack(file: string, startAtSec: number, loop: boolean, volume: number) {
  return {
    source: `${streamedBase}${file}`,
    remoteSource: `${hostedStreamedBase}${file}`,
    fallbackSource: `${offlineBase}${file}`,
    startAtSec,
    loop,
    volume,
  }
}

function bundledTrack(file: string, volume: number, loop = true): SoundtrackDefinition {
  return { source: `${offlineBase}${file}`, startAtSec: 0, loop, volume }
}

export function betrayalsRoleRevealCue(role?: Role | null): string {
  return 'tv:betrayals_role_' + (role ?? 'sealed')
}

export const BETRAYALS_SOUNDTRACKS: Readonly<Record<BetrayalsMusicScene, SoundtrackDefinition>> = {
  'intro-hub': soundtrack('introhub-main-the-four-note-motif.mp3', 0, true, 0.62),
  'inside-castle': soundtrack('inside-the-castle-quietly-suspenseful.mp3', 0, true, 0.58),
  dawn: bundledTrack('the-castle-wakes.mp3', 0.5),
  immunity: bundledTrack('the-immunity-trial.mp3', 0.55),
  safety: bundledTrack('shields-in-shadow.mp3', 0.52),
  'end-vote': bundledTrack('one-more.mp3', 0.54),
  'round-table': soundtrack('the-round-table-candlelit-intrigue.mp3', 0, true, 0.58),
  'walk-of-shame': bundledTrack('walk-of-shame.mp3', 0.63, false),
  conclave: soundtrack('the-conclave-the-hollow-withdrawal.mp3', 0, true, 0.38),
  murder: soundtrack('the-murder-the-castles-final-bell.mp3', 210, true, 0.66),
  'loyals-win': soundtrack('loyals-win-the-final-chord.mp3', 0, false, 0.72),
  'betrayers-win': soundtrack('the-betrayers-win-the-hollow-withdrawal.mp3', 90, false, 0.72),
}

export function resolveBetrayalsSoundtrackScene(
  run: Run | null,
  homeOpen: boolean,
  cue?: PresentationCue,
  { finaleRevealed = false, departureWalking = false } = {}
): BetrayalsMusicScene {
  if (!run || homeOpen) return 'intro-hub'

  switch (cue) {
    case 'departure':
      return departureWalking ? 'walk-of-shame' : 'round-table'
    case 'round-table':
      return 'round-table'
    case 'sunrise':
    case 'castle-wakes':
    case 'awakening':
      return 'dawn'
    case 'shield':
      return 'immunity'
    case 'safety-results':
      return 'safety'
    case 'nightfall':
    case 'conclave-arrival':
    case 'conclave-shadow':
    case 'conclave-seal':
      return 'conclave'
    case 'death-letter':
    case 'elimination':
      return 'murder'
    case 'finale':
      if (!finaleRevealed) return 'end-vote'
      break
  }

  switch (run.phase) {
    case 'dawn':
      return 'dawn'
    case 'immunity':
    case 'final-challenge':
      return 'immunity'
    case 'safety':
      return 'safety'
    case 'end-vote':
      return 'end-vote'
    case 'round-table':
    case 'final-banishment':
    case 'table-reveal':
      return 'round-table'
    case 'night':
    case 'night-resolved':
      // Keep the same bed until an outcome is visibly presented.
      return 'conclave'
    case 'settled':
      return run.result?.winningRole === 'loyal' ? 'loyals-win' : 'betrayers-win'
    default:
      return 'inside-castle'
  }
}

const MUSIC_OWNER = 'betrayals:scene-soundtrack'
const FADE_OUT_MS = 650
const FADE_IN_MS = 850
const WALK_FADE_MS = 60
const STREAM_START_TIMEOUT_MS = 12_000

type ActiveSoundtrack = {
  audio: HTMLAudioElement
  scene: BetrayalsMusicScene
  baseVolume: number
  ready: boolean
  fallback: boolean
  endedHandler: () => void
  errorHandler: () => void
  startupTimer: number | null
  fallbackRequested: boolean
}

export class BetrayalsSoundtrackController {
  private active: ActiveSoundtrack | null = null
  private preparedWalk: HTMLAudioElement | null = null
  private generation = 0
  private fadeFrame: number | null = null
  private finishFade: (() => void) | null = null
  private pendingSeekCleanup: (() => void) | null = null

  transition(scene: BetrayalsMusicScene | null, fallbackOnly = false): Promise<void> {
    const generation = ++this.generation
    this.cancelFade()
    this.cancelPendingSeek()
    return this.applyTransition(generation, scene, fallbackOnly)
  }

  prepareWalk(): () => void {
    const file = BETRAYALS_SOUNDTRACKS['walk-of-shame'].source
    const audio = new Audio(new URL(file, document.baseURI).toString())
    audio.preload = 'auto'
    this.preparedWalk = audio
    return () => {
      if (this.preparedWalk === audio) this.preparedWalk = null
    }
  }

  resumeFromGesture(): void {
    const active = this.active
    if (!active?.ready || active.audio.ended || !active.audio.paused) return
    const generation = this.generation
    void this.playAndFade(active, generation).then((result) => {
      if (result === 'failed') void this.switchToFallback(active, generation)
    })
  }

  dispose(): Promise<void> {
    return this.transition(null)
  }

  private async applyTransition(
    generation: number,
    scene: BetrayalsMusicScene | null,
    fallbackOnly: boolean
  ): Promise<void> {
    const previous = this.active
    if (previous) {
      if (scene) {
        const walkTransition = scene === 'walk-of-shame' || previous.scene === 'walk-of-shame'
        await this.fade(
          previous,
          0,
          previous.audio.ended ? 0 : walkTransition ? WALK_FADE_MS : FADE_OUT_MS,
          generation
        )
      }
      if (generation !== this.generation) return
      this.release(previous, false)
    }

    if (generation !== this.generation) return
    if (!scene) {
      void SoundManager.syncMusic()
      return
    }

    await this.startScene(scene, generation, fallbackOnly)
  }

  private async startScene(
    scene: BetrayalsMusicScene,
    generation: number,
    fallbackOnly: boolean
  ): Promise<void> {
    if (generation !== this.generation) return
    const definition = BETRAYALS_SOUNDTRACKS[scene]
    const remoteSource = Capacitor.isNativePlatform() ? definition.remoteSource : undefined
    const fallbackSource = definition.fallbackSource
    const useFallback =
      !!fallbackSource &&
      (fallbackOnly ||
        (!!remoteSource && typeof navigator !== 'undefined' && navigator.onLine === false))
    const startAtSec = useFallback ? 0 : definition.startAtSec
    const source = (useFallback ? fallbackSource : remoteSource) ?? definition.source
    const cachedWalk = scene === 'walk-of-shame' ? this.preparedWalk : null
    const audio = cachedWalk ?? new Audio(new URL(source, document.baseURI).toString())
    if (cachedWalk) this.preparedWalk = null
    else audio.preload = 'metadata'
    audio.loop = definition.loop && startAtSec === 0
    audio.volume = 0

    const active: ActiveSoundtrack = {
      audio,
      scene,
      baseVolume: 0,
      ready: startAtSec === 0,
      fallback: useFallback || !fallbackSource,
      endedHandler: () => {},
      errorHandler: () => {},
      startupTimer: null,
      fallbackRequested: false,
    }
    active.endedHandler = () => {
      if (
        !definition.loop ||
        startAtSec === 0 ||
        this.active !== active ||
        generation !== this.generation
      ) {
        return
      }
      audio.currentTime = startAtSec
      void audio.play().catch(() => undefined)
    }
    active.errorHandler = () => {
      void this.switchToFallback(active, generation)
    }

    this.active = active
    SoundManager.claimExternalMusic(MUSIC_OWNER, audio, 0)
    if (!active.fallback) {
      audio.addEventListener('error', active.errorHandler)
      if (remoteSource) {
        active.startupTimer = window.setTimeout(active.errorHandler, STREAM_START_TIMEOUT_MS)
      }
    }

    const seekReady = await this.seekToStart(active, startAtSec, generation)
    if (!seekReady || generation !== this.generation) {
      if (generation !== this.generation || this.active !== active || active.fallbackRequested) {
        return
      }
      if (!active.fallback) {
        this.release(active, true)
        await this.startScene(scene, generation, true)
        return
      }
      this.release(active, true)
      return
    }
    active.ready = true
    audio.addEventListener('ended', active.endedHandler)
    const playback = await this.playAndFade(active, generation)
    if (
      playback === 'failed' &&
      !active.fallbackRequested &&
      generation === this.generation &&
      this.active === active
    ) {
      this.release(active, true)
      if (!active.fallback) await this.startScene(scene, generation, true)
    }
  }

  private async switchToFallback(active: ActiveSoundtrack, generation: number): Promise<void> {
    if (
      active.fallback ||
      active.fallbackRequested ||
      this.active !== active ||
      generation !== this.generation
    ) {
      return
    }
    active.fallbackRequested = true
    this.cancelPendingSeek()
    await this.fade(active, 0, FADE_OUT_MS, generation)
    if (generation !== this.generation || this.active !== active) return
    this.release(active, false)
    await this.startScene(active.scene, generation, true)
  }

  private async seekToStart(
    active: ActiveSoundtrack,
    startAtSec: number,
    generation: number
  ): Promise<boolean> {
    if (startAtSec === 0) return true
    if (active.audio.readyState >= 1) {
      try {
        active.audio.currentTime = startAtSec
        return true
      } catch {
        return false
      }
    }

    return new Promise((resolve) => {
      const finish = (ready: boolean) => {
        this.pendingSeekCleanup = null
        active.audio.removeEventListener('loadedmetadata', onMetadata)
        active.audio.removeEventListener('error', onError)
        if (!ready || generation !== this.generation) {
          resolve(false)
          return
        }
        try {
          active.audio.currentTime = startAtSec
          resolve(true)
        } catch {
          resolve(false)
        }
      }
      const onMetadata = () => finish(true)
      const onError = () => finish(false)
      this.pendingSeekCleanup = () => finish(false)
      active.audio.addEventListener('loadedmetadata', onMetadata, { once: true })
      active.audio.addEventListener('error', onError, { once: true })
      active.audio.load()
    })
  }

  private async playAndFade(
    active: ActiveSoundtrack,
    generation: number
  ): Promise<'played' | 'blocked' | 'failed'> {
    try {
      await active.audio.play()
    } catch (error) {
      if (generation !== this.generation || this.active !== active) return 'failed'
      if ((error as DOMException).name === 'NotAllowedError') {
        this.clearStartupTimer(active)
        return 'blocked'
      }
      return 'failed'
    }

    if (generation !== this.generation || this.active !== active) {
      active.audio.pause()
      return 'failed'
    }

    this.clearStartupTimer(active)
    const fadeInMs = active.scene === 'walk-of-shame' ? WALK_FADE_MS : FADE_IN_MS
    await this.fade(active, BETRAYALS_SOUNDTRACKS[active.scene].volume, fadeInMs, generation)
    return 'played'
  }

  private fade(
    active: ActiveSoundtrack,
    targetVolume: number,
    durationMs: number,
    generation: number
  ): Promise<void> {
    if (durationMs <= 0 || active.baseVolume === targetVolume) {
      active.baseVolume = targetVolume
      SoundManager.setExternalMusicVolume(MUSIC_OWNER, active.audio, targetVolume)
      return Promise.resolve()
    }

    const startVolume = active.baseVolume
    const startedAt = performance.now()
    return new Promise((resolve) => {
      const step = (now: number) => {
        if (generation !== this.generation || this.active !== active) {
          this.fadeFrame = null
          this.finishFade = null
          resolve()
          return
        }
        const progress = Math.min(1, (now - startedAt) / durationMs)
        active.baseVolume = startVolume + (targetVolume - startVolume) * progress
        SoundManager.setExternalMusicVolume(MUSIC_OWNER, active.audio, active.baseVolume)
        if (progress >= 1) {
          this.fadeFrame = null
          this.finishFade = null
          resolve()
          return
        }
        this.fadeFrame = window.requestAnimationFrame(step)
      }
      this.finishFade = resolve
      this.fadeFrame = window.requestAnimationFrame(step)
    })
  }

  private release(active: ActiveSoundtrack, restore: boolean): void {
    this.clearStartupTimer(active)
    active.audio.pause()
    active.audio.removeEventListener('ended', active.endedHandler)
    active.audio.removeEventListener('error', active.errorHandler)
    if (this.active === active) this.active = null
    SoundManager.releaseExternalMusic(MUSIC_OWNER, active.audio, restore)
  }

  private clearStartupTimer(active: ActiveSoundtrack): void {
    if (active.startupTimer === null) return
    window.clearTimeout(active.startupTimer)
    active.startupTimer = null
  }

  private cancelFade(): void {
    if (this.fadeFrame !== null) window.cancelAnimationFrame(this.fadeFrame)
    this.fadeFrame = null
    const finish = this.finishFade
    this.finishFade = null
    finish?.()
  }

  private cancelPendingSeek(): void {
    const cleanup = this.pendingSeekCleanup
    this.pendingSeekCleanup = null
    cleanup?.()
  }
}

export function useBetrayalsSoundtrack(
  scene: BetrayalsMusicScene | null,
  prepareWalk = false
): void {
  const controllerRef = useRef<BetrayalsSoundtrackController | null>(null)

  useEffect(() => {
    const controller = new BetrayalsSoundtrackController()
    controllerRef.current = controller
    return () => {
      if (controllerRef.current === controller) controllerRef.current = null
      void controller.dispose()
    }
  }, [])

  useEffect(() => {
    if (prepareWalk) return controllerRef.current?.prepareWalk()
  }, [prepareWalk])

  useEffect(() => {
    void controllerRef.current?.transition(scene)
  }, [scene])

  useEffect(() => {
    const unlockAndResume = () => {
      SoundManager.unlockFromGesture()
      controllerRef.current?.resumeFromGesture()
    }
    document.addEventListener('pointerdown', unlockAndResume, true)
    document.addEventListener('keydown', unlockAndResume, true)
    return () => {
      document.removeEventListener('pointerdown', unlockAndResume, true)
      document.removeEventListener('keydown', unlockAndResume, true)
    }
  }, [])
}
