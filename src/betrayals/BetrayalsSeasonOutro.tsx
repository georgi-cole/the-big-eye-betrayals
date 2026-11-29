import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './BetrayalsSeasonOutro.css'

const clips = {
  credits: { file: 'betrayals-credits.mp4', label: 'Season credits' },
  promo: { file: 'kolequant-promo.mp4', label: 'Kolequant Games promo' },
} as const

const startupGraceMs = 8000

export function BetrayalsSeasonOutro({
  clip,
  volume,
  onComplete,
}: {
  clip: keyof typeof clips
  volume: number
  onComplete: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const player = useRef<HTMLVideoElement>(null)
  const stalled = useRef<number | undefined>(undefined)
  const completed = useRef(false)
  const [blockedSound, setBlockedSound] = useState(false)
  const { file, label } = clips[clip]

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

  function watchStall() {
    if (completed.current || stalled.current !== undefined) return
    stalled.current = window.setTimeout(finish, startupGraceMs)
  }

  const start = useEffectEvent(async (video: HTMLVideoElement) => {
    watchStall()
    video.volume = volume
    try {
      await video.play()
    } catch (error) {
      if (player.current !== video || completed.current) return
      if (!(error instanceof DOMException) || error.name !== 'NotAllowedError' || video.muted) {
        finish()
        return
      }

      video.muted = true
      setBlockedSound(true)
      try {
        await video.play()
      } catch {
        if (player.current === video) finish()
      }
    }
  })

  useEffect(() => {
    const video = player.current
    if (video) void start(video)
    return clearStall
  }, [])

  return (
    <main className="betrayals-outro" aria-label={t(label)}>
      <video
        ref={player}
        aria-label={t(label)}
        src={import.meta.env.BASE_URL + 'assets/betrayals/outro/' + file}
        playsInline
        preload="auto"
        muted={volume === 0 || blockedSound}
        onPlaying={clearStall}
        onWaiting={watchStall}
        onEnded={finish}
        onError={finish}
      />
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
            {t('Enable sound')}
          </button>
        )}
        <button type="button" onClick={finish} aria-label={t('Skip ' + label.toLowerCase())}>
          {t('Skip')}
        </button>
      </div>
    </main>
  )
}
