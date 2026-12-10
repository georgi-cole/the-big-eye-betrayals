import { useCallback, useEffect, useEffectEvent, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { SoundManager } from '../services/sound/SoundManager'
import { watchBetrayerCredits } from './betrayalsFinaleTiming'
import type { PresentationCue, Role, Run } from './run'

export type BetrayalsMusicScene =
  | 'intro-hub'
  | 'inside-castle'
  | 'opening-blackout'
  | 'opening-incident'
  | 'dawn'
  | 'immunity'
  | 'safety'
  | 'final-five'
  | 'end-vote'
  | 'round-table'
  | 'walk-of-shame'
  | 'betrayer-reveal'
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
  // These short scenes must start with the action, without a remote stream or seek.
  'opening-blackout': bundledTrack('the-conclave-the-hollow-withdrawal.mp3', 0.58),
  'opening-incident': bundledTrack('the-murder-the-castles-final-bell.mp3', 0.66),
  dawn: bundledTrack('the-castle-wakes.mp3', 0.5),
  immunity: bundledTrack('the-immunity-trial.mp3', 0.55),
  safety: bundledTrack('shields-in-shadow.mp3', 0.52),
  'final-five': bundledTrack('the-final-five.mp3', 0.66),
  'end-vote': bundledTrack('one-more.mp3', 0.54),
  'round-table': soundtrack('the-round-table-candlelit-intrigue.mp3', 0, true, 0.58),
  'walk-of-shame': bundledTrack('walk-of-shame.mp3', 0.63, false),
  'betrayer-reveal': {
    ...bundledTrack('the-betrayers-win-the-hollow-withdrawal.mp3', 0.67, false),
    startAtSec: 2.9,
  },
  conclave: soundtrack('the-conclave-the-hollow-withdrawal.mp3', 0, true, 0.38),
  murder: soundtrack('the-murder-the-castles-final-bell.mp3', 210, true, 0.66),
  'loyals-win': bundledTrack('loyals-win-the-final-chord.mp3', 0.76, false),
  'betrayers-win': bundledTrack('the-betrayers-win-the-hollow-withdrawal.mp3', 0.76, false),
}

export function resolveBetrayalsSoundtrackScene(
  run: Run | null,
  homeOpen: boolean,
  cue?: PresentationCue,
  {
    finaleRevealed = false,
    departureWalking = false,
    departureBetrayerRevealed = false,
    challengePlaying = false,
  } = {}
): BetrayalsMusicScene {
  if (!run || homeOpen) return 'intro-hub'

  if (run.phase === 'role-reveal') {
    if (run.firstSeasonOpening?.beat === 'blackout') return 'opening-blackout'
    if (run.firstSeasonOpening?.beat === 'incident') return 'opening-incident'
  }

  switch (cue) {
    case 'departure':
      return departureWalking
        ? 'walk-of-shame'
        : departureBetrayerRevealed
          ? 'betrayer-reveal'
          : 'round-table'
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
    case 'recruitment-offer':
    case 'recruitment-answer':
      return 'conclave'
    case 'death-letter':
    case 'elimination':
      return 'murder'
    case 'final-five':
      return 'final-five'
    case 'fire-verdict':
      return 'end-vote'
    case 'finale':
      if (!finaleRevealed) return 'end-vote'
      break
  }

  switch (run.phase) {
    case 'dawn':
      return 'dawn'
    case 'immunity':
      return 'immunity'
    case 'final-challenge':
      return challengePlaying ? 'immunity' : 'final-five'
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
      return run.result?.winningRole === 'none'
        ? 'end-vote'
        : run.result?.winningRole === 'loyal'
          ? 'loyals-win'
          : 'betrayers-win'
    default:
      return 'inside-castle'
  }
}

const MUSIC_OWNER = 'betrayals:scene-soundtrack'
const SCENE_FADE_MS = 850
const WINNER_FADE_MS = 300
const WALK_FADE_MS = 60
const BETRAYER_REVEAL_FADE_MS = 140
const CREDITS_FADE_MS = 400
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
  private outgoing: ActiveSoundtrack | null = null
  private preparedWalk: HTMLAudioElement | null = null
  private preparedBetrayerReveal: HTMLAudioElement | null = null
  private generation = 0
  private fadeFrame: number | null = null
  private finishFade: (() => void) | null = null
  private pendingSeekCleanup: (() => void) | null = null
  private stopCreditsWatch?: () => void
  private stopCreditsTail?: () => void
  private creditsTail: ActiveSoundtrack | null = null

  transition(
    scene: BetrayalsMusicScene | null,
    fadeToCredits = false,
    onBetrayerCredits?: () => boolean
  ): Promise<void> {
    const generation = ++this.generation
    this.stopCreditsWatch?.()
    this.stopCreditsWatch = undefined
    this.stopCreditsTail?.()
    this.stopCreditsTail = undefined
    this.cancelFade()
    this.cancelPendingSeek()
    const tail = this.creditsTail
    this.creditsTail = null
    const transition = this.applyTransition(generation, scene, fadeToCredits, tail)
    const active = this.active
    if (scene === 'betrayers-win' && active?.scene === scene && onBetrayerCredits) {
      this.stopCreditsWatch = watchBetrayerCredits(active.audio, (playing) => {
        if (onBetrayerCredits() && playing) this.creditsTail = active
      })
    }
    return transition
  }

  prepareWalk(): () => void {
    const file = BETRAYALS_SOUNDTRACKS['walk-of-shame'].source
    const audio = new Audio(new URL(file, document.baseURI).toString())
    const revealFile = BETRAYALS_SOUNDTRACKS['betrayer-reveal'].source
    const revealAudio = new Audio(new URL(revealFile, document.baseURI).toString())
    audio.preload = 'auto'
    revealAudio.preload = 'auto'
    this.preparedWalk = audio
    this.preparedBetrayerReveal = revealAudio
    return () => {
      if (this.preparedWalk === audio) this.preparedWalk = null
      if (this.preparedBetrayerReveal === revealAudio) this.preparedBetrayerReveal = null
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
    fadeToCredits: boolean,
    tail: ActiveSoundtrack | null
  ): Promise<void> {
    if (!scene) {
      const active = this.active
      const outgoing = this.outgoing
      if (
        fadeToCredits &&
        active &&
        active === tail &&
        !active.audio.paused &&
        !active.audio.ended
      ) {
        if (outgoing) this.release(outgoing, false)
        this.retireCreditsTail(active)
        return
      }
      if (fadeToCredits && active) {
        await this.fade(active, CREDITS_FADE_MS, generation, outgoing, 0)
        if (generation !== this.generation) return
      }
      if (outgoing) this.release(outgoing, false)
      if (active) this.release(active, false)
      void SoundManager.syncMusic()
      return
    }

    if (this.outgoing) {
      if (!this.active || this.active.baseVolume < this.outgoing.baseVolume) {
        if (this.active) this.release(this.active, false)
        this.active = this.outgoing
        this.outgoing = null
      } else this.release(this.outgoing, false)
    }

    if (this.active?.scene === scene) {
      if (this.active.audio.ended || !this.active.ready) return
      await this.playAndFade(this.active, generation)
      return
    }

    this.outgoing = this.active
    await this.startScene(scene, generation, false)
  }

  private retireCreditsTail(active: ActiveSoundtrack): void {
    const { audio } = active
    const finish = () => {
      this.stopCreditsTail?.()
      this.stopCreditsTail = undefined
      if (this.active === active) this.release(active, false)
    }
    const timeout = window.setTimeout(finish, 3000)
    audio.addEventListener('ended', finish)
    audio.addEventListener('pause', finish)
    audio.addEventListener('error', finish)
    this.stopCreditsTail = () => {
      window.clearTimeout(timeout)
      audio.removeEventListener('ended', finish)
      audio.removeEventListener('pause', finish)
      audio.removeEventListener('error', finish)
    }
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
    const prepared =
      scene === 'walk-of-shame'
        ? this.preparedWalk
        : scene === 'betrayer-reveal'
          ? this.preparedBetrayerReveal
          : null
    const audio = prepared ?? new Audio(new URL(source, document.baseURI).toString())
    if (scene === 'walk-of-shame') this.preparedWalk = null
    if (scene === 'betrayer-reveal') this.preparedBetrayerReveal = null
    if (!prepared) audio.preload = 'metadata'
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
        (this.active !== active && this.outgoing !== active)
      ) {
        return
      }
      audio.currentTime = startAtSec
      void audio.play().catch(() => undefined)
    }
    active.errorHandler = () => {
      void this.switchToFallback(active, this.generation)
    }

    this.active = active
    SoundManager.claimExternalMusic(MUSIC_OWNER, audio, 0, Boolean(this.outgoing))
    if (!active.fallback) {
      audio.addEventListener('error', active.errorHandler)
      active.startupTimer = window.setTimeout(active.errorHandler, STREAM_START_TIMEOUT_MS)
    }

    const seekReady = await this.seekToStart(active, startAtSec, generation)
    if (!seekReady || generation !== this.generation) {
      if (generation !== this.generation || this.active !== active || active.fallbackRequested) {
        return
      }
      if (!active.fallback) {
        await this.switchToFallback(active, generation)
        return
      }
      this.recoverOutgoing(active, generation)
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
      if (active.fallback) this.recoverOutgoing(active, generation)
      else await this.switchToFallback(active, generation)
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
      if (this.active !== active && this.outgoing !== active) active.audio.pause()
      return 'failed'
    }

    this.clearStartupTimer(active)
    const outgoing = this.outgoing
    const fadeMs =
      active.scene === 'walk-of-shame'
        ? WALK_FADE_MS
        : active.scene === 'betrayer-reveal'
          ? BETRAYER_REVEAL_FADE_MS
          : active.scene.endsWith('-win')
            ? WINNER_FADE_MS
            : SCENE_FADE_MS
    await this.fade(active, fadeMs, generation, outgoing)
    if (outgoing && generation === this.generation) this.release(outgoing, false)
    return 'played'
  }

  private recoverOutgoing(active: ActiveSoundtrack, generation: number): void {
    const outgoing = this.outgoing
    this.release(active, !outgoing)
    if (!outgoing) return
    this.active = outgoing
    this.outgoing = null
    void this.fade(outgoing, SCENE_FADE_MS, generation, null)
  }

  private fade(
    active: ActiveSoundtrack,
    durationMs: number,
    generation: number,
    outgoing: ActiveSoundtrack | null,
    target = BETRAYALS_SOUNDTRACKS[active.scene].volume
  ): Promise<void> {
    if (active.baseVolume === target && !outgoing) return Promise.resolve()
    const start = active.baseVolume
    const outgoingStart = outgoing?.baseVolume ?? 0
    const startedAt = performance.now()
    return new Promise((resolve) => {
      const step = (now: number) => {
        const progress = Math.min(1, (now - startedAt) / durationMs)
        this.setVolume(active, start + (target - start) * progress)
        if (outgoing) this.setVolume(outgoing, outgoingStart * (1 - progress))
        if (progress === 1 || generation !== this.generation) {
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

  private setVolume(active: ActiveSoundtrack, volume: number): void {
    active.baseVolume = volume
    SoundManager.setExternalMusicVolume(MUSIC_OWNER, active.audio, volume)
  }

  private release(active: ActiveSoundtrack, restore: boolean): void {
    this.clearStartupTimer(active)
    active.audio.pause()
    active.audio.removeEventListener('ended', active.endedHandler)
    active.audio.removeEventListener('error', active.errorHandler)
    if (this.active === active) this.active = null
    if (this.outgoing === active) this.outgoing = null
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
  prepareWalk = false,
  fadeToCredits = false,
  onBetrayerCredits?: () => boolean
) {
  const controllerRef = useRef<BetrayalsSoundtrackController | null>(null)
  const canCueCredits = Boolean(onBetrayerCredits)
  const advanceToCredits = useEffectEvent(() => onBetrayerCredits?.())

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
    void controllerRef.current?.transition(
      scene,
      fadeToCredits,
      canCueCredits ? () => Boolean(advanceToCredits()) : undefined
    )
  }, [scene, fadeToCredits, canCueCredits])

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

  return useCallback(() => {
    void controllerRef.current?.transition(null)
  }, [])
}
