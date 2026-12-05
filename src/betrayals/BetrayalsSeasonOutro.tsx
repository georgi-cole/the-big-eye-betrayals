import { Capacitor } from '@capacitor/core'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import CinematicSkipButton from '../components/CinematicSkipButton/CinematicSkipButton'
import {
  hasNativeOutro,
  loadBetrayalsOutro,
  nativeOutro,
  outroClips,
  outroSource,
} from './betrayalsOutroMedia'
import './BetrayalsSeasonOutro.css'

const startupGraceMs = 8000
type PlaybackProblem = 'blocked' | 'failed'

interface OutroProps {
  clip: keyof typeof outroClips
  volume: number
  onComplete: () => void
}

export function BetrayalsSeasonOutro(props: OutroProps) {
  return hasNativeOutro() ? <NativeSeasonOutro {...props} /> : <WebSeasonOutro {...props} />
}

function NativeSeasonOutro({ clip, volume, onComplete }: OutroProps) {
  const [failed, setFailed] = useState(false)
  const complete = useEffectEvent(onComplete)
  const start = useEffectEvent(() => nativeOutro.play({ clip, volume }))

  useEffect(() => {
    let active = true
    let settled = false
    void start().then(
      () => {
        settled = true
        if (active) complete()
      },
      () => {
        settled = true
        if (active) setFailed(true)
      }
    )
    return () => {
      active = false
      if (!settled) void nativeOutro.stop().catch(() => undefined)
    }
  }, [clip])

  if (failed) return <WebSeasonOutro clip={clip} volume={volume} onComplete={onComplete} />
  return <main className="betrayals-outro" aria-label={outroClips[clip].label} />
}

function WebSeasonOutro({ clip, volume, onComplete }: OutroProps) {
  const player = useRef<HTMLVideoElement>(null)
  const stalled = useRef<number | undefined>(undefined)
  const completed = useRef(false)
  const failedSource = useRef<HTMLVideoElement | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [problem, setProblem] = useState<PlaybackProblem>()
  const [blockedSound, setBlockedSound] = useState(false)
  const { file, label } = outroClips[clip]
  const source = outroSource(file)
  const platform = Capacitor.getPlatform()
  const readLocalBytes =
    platform === 'ios' ? attempt % 2 === 0 : platform === 'android' && attempt % 2 === 1

  function clearStall() {
    window.clearTimeout(stalled.current)
    stalled.current = undefined
  }

  function finish() {
    if (completed.current) return
    completed.current = true
    clearStall()
    player.current?.pause()
    onComplete()
  }

  function reportProblem(next: PlaybackProblem) {
    const video = player.current
    if (completed.current || !video || video === failedSource.current) return
    clearStall()
    video.pause()
    if (next === 'failed' && platform !== 'web' && !failedSource.current) {
      failedSource.current = video
      setAttempt((value) => value + 1)
      return
    }
    setProblem(next)
  }

  function watchStall() {
    if (completed.current || stalled.current !== undefined) return
    stalled.current = window.setTimeout(() => reportProblem('failed'), startupGraceMs)
  }

  async function play(video: HTMLVideoElement) {
    watchStall()
    video.volume = volume
    try {
      await video.play()
    } catch (error) {
      if (player.current !== video || completed.current) return
      if (!(error instanceof DOMException) || error.name !== 'NotAllowedError') {
        reportProblem('failed')
        return
      }
      if (video.muted) {
        reportProblem('blocked')
        return
      }

      video.muted = true
      setBlockedSound(true)
      try {
        await video.play()
      } catch (retryError) {
        if (player.current !== video) return
        reportProblem(
          retryError instanceof DOMException && retryError.name === 'NotAllowedError'
            ? 'blocked'
            : 'failed'
        )
      }
    }
  }
  const start = useEffectEvent(play)
  const loadStarted = useEffectEvent(watchStall)
  const loadFailed = useEffectEvent(() => reportProblem('failed'))

  useEffect(() => {
    const video = player.current
    if (!video) return
    if (!readLocalBytes) {
      void start(video)
      return clearStall
    }

    // Let the media decoder read local bytes if the native webview cannot
    // play from its app asset URL.
    const request = new AbortController()
    let objectURL: string | undefined
    loadStarted()
    void (async () => {
      try {
        const bytes = await loadBetrayalsOutro(
          source,
          request.signal,
          clip === 'credits' && attempt === 0
        )
        if (request.signal.aborted || completed.current) return
        objectURL = URL.createObjectURL(bytes.slice(0, bytes.size, 'video/mp4'))
        video.src = objectURL
        void start(video)
      } catch {
        if (!request.signal.aborted) loadFailed()
      }
    })()

    return () => {
      request.abort()
      clearStall()
      if (objectURL) {
        video.removeAttribute('src')
        URL.revokeObjectURL(objectURL)
      }
    }
  }, [attempt, clip, readLocalBytes, source])

  return (
    <main className="betrayals-outro" aria-label={label}>
      <video
        key={attempt}
        ref={player}
        aria-label={label}
        src={readLocalBytes ? undefined : source}
        playsInline
        preload="none"
        muted={volume === 0 || blockedSound}
        onPlaying={() => {
          clearStall()
          setProblem(undefined)
        }}
        onWaiting={watchStall}
        onEnded={finish}
        onError={() => reportProblem('failed')}
      />
      {problem && (
        <div className="betrayals-outro__status">
          <p role="status">
            {problem === 'blocked' ? 'Tap to start this video.' : 'This video could not play.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setProblem(undefined)
              if (problem === 'blocked' && player.current) void play(player.current)
              else setAttempt((value) => value + 1)
            }}
          >
            {problem === 'blocked' ? 'Play video' : 'Try again'}
          </button>
        </div>
      )}
      {blockedSound && volume > 0 && (
        <div className="betrayals-outro__actions">
          <button
            type="button"
            onClick={() => {
              const video = player.current
              if (video) video.muted = false
              setBlockedSound(false)
            }}
          >
            Enable sound
          </button>
        </div>
      )}
      <CinematicSkipButton ariaLabel={'Skip ' + label.toLowerCase()} onClick={finish} />
    </main>
  )
}
