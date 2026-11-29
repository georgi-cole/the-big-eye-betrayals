import { Capacitor } from '@capacitor/core'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import './BetrayalsSeasonOutro.css'

const clips = {
  credits: { file: 'betrayals-credits.mp4', label: 'Season credits' },
  promo: { file: 'kolequant-promo.mp4', label: 'Kolequant Games promo' },
} as const

const startupGraceMs = 8000
type PlaybackProblem = 'blocked' | 'failed'

export function BetrayalsSeasonOutro({
  clip,
  volume,
  onComplete,
}: {
  clip: keyof typeof clips
  volume: number
  onComplete: () => void
}) {
  const player = useRef<HTMLVideoElement>(null)
  const stalled = useRef<number | undefined>(undefined)
  const completed = useRef(false)
  const [attempt, setAttempt] = useState(0)
  const [problem, setProblem] = useState<PlaybackProblem>()
  const [blockedSound, setBlockedSound] = useState(false)
  const { file, label } = clips[clip]
  const source = import.meta.env.BASE_URL + 'assets/betrayals/outro/' + file
  const ios = Capacitor.getPlatform() === 'ios'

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
    if (completed.current) return
    clearStall()
    player.current?.pause()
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
    if (!ios) {
      void start(video)
      return clearStall
    }

    // Load one local clip as bytes so WebKit's media player does not stream
    // through the Capacitor custom-scheme handler.
    const request = new AbortController()
    let objectURL: string | undefined
    loadStarted()
    void (async () => {
      try {
        const response = await fetch(source, { signal: request.signal })
        if (!response.ok) throw new Error('Outro clip unavailable')
        const bytes = await response.blob()
        if (request.signal.aborted || completed.current) return
        if (!bytes.size) throw new Error('Outro clip is empty')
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
  }, [attempt, ios, source])

  return (
    <main className="betrayals-outro" aria-label={label}>
      <video
        key={attempt}
        ref={player}
        aria-label={label}
        src={ios ? undefined : source}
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
      <div className="betrayals-outro__actions">
        {blockedSound && volume > 0 && (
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
        )}
        <button type="button" onClick={finish} aria-label={'Skip ' + label.toLowerCase()}>
          Skip
        </button>
      </div>
    </main>
  )
}
