import { Capacitor } from '@capacitor/core'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
} from 'react'
import type { IntroPortrait } from '../remotion/betrayalsSeasonIntroTiming'
import BetrayalsCompactCorridor from './BetrayalsCompactCorridor'
import type { SeasonOpeningFilmProps } from './BetrayalsSeasonOpeningFilm'
import {
  COMPACT_CASTLE_MS,
  COMPACT_CORRIDOR_MS,
  COMPACT_GUESTS_PER_GROUP,
  COMPACT_OPENING_MS,
  COMPACT_WELCOME_MS,
} from './compactOpeningTiming'
import castle from './season-opening-art/castle.webp?inline'
import compactScoreInline from './season-opening-art/compact-score.mp3?inline'
import compactScoreFile from './season-opening-art/compact-score.mp3?url'
import './betrayals-season-opening.css'

type Beat = 'castle' | 'corridor' | 'welcome'

const transitions = [
  [COMPACT_CASTLE_MS, 'corridor'],
  [COMPACT_WELCOME_MS, 'welcome'],
] as const
const filmLoadGraceMs = 4000
const compactTimingStyle = {
  '--compact-castle-duration': COMPACT_CASTLE_MS + 'ms',
  '--compact-corridor-duration': COMPACT_CORRIDOR_MS + 'ms',
} as CSSProperties

function CompactOpening({
  cast,
  seasonNumber,
  reducedMotion,
  volume,
  onComplete,
}: {
  cast: IntroPortrait[]
  seasonNumber: number
  reducedMotion: boolean
  volume: number
  onComplete: () => void
}) {
  const [beat, setBeat] = useState<Beat>('castle')
  const [stillGroup, setStillGroup] = useState(0)
  // Native builds can always read the local score. Only an offline tab needs an inline copy.
  const [scoreSource] = useState(() =>
    import.meta.env.VITE_NATIVE_BUILD !== 'true' &&
    typeof navigator !== 'undefined' &&
    navigator.onLine === false &&
    !Capacitor.isNativePlatform()
      ? compactScoreInline
      : compactScoreFile
  )
  const score = useRef<HTMLAudioElement>(null)
  const groupCount = Math.ceil(cast.length / COMPACT_GUESTS_PER_GROUP)

  useEffect(() => {
    const audio = score.current
    if (!audio) return
    audio.volume = volume
    void audio.play().catch(() => undefined)
    return () => audio.pause()
  }, [volume])

  useEffect(() => {
    const cuts = transitions.map(([time, next]) => window.setTimeout(() => setBeat(next), time))
    for (let group = 1; group < groupCount; group++) {
      const time =
        COMPACT_CASTLE_MS + (group * (COMPACT_WELCOME_MS - COMPACT_CASTLE_MS)) / groupCount
      cuts.push(window.setTimeout(() => setStillGroup(group), time))
    }
    const end = window.setTimeout(onComplete, COMPACT_OPENING_MS)
    return () => {
      cuts.forEach((timer) => window.clearTimeout(timer))
      window.clearTimeout(end)
    }
  }, [groupCount, onComplete])

  return (
    <div
      className="betrayals-opening-stills"
      data-motion={reducedMotion ? 'off' : 'on'}
      style={compactTimingStyle}
    >
      {volume > 0 && <audio ref={score} src={scoreSource} preload="auto" />}
      {beat === 'castle' ? (
        <div className="betrayals-opening-stills__shot" data-scene="castle">
          <img className="betrayals-opening-stills__art" src={castle} alt="" />
        </div>
      ) : (
        <BetrayalsCompactCorridor
          cast={cast}
          reducedMotion={reducedMotion}
          welcome={beat === 'welcome'}
          stillGroup={stillGroup}
        />
      )}
      <header className="betrayals-opening-stills__welcome" aria-live="polite">
        {beat === 'welcome' && (
          <h1 aria-label={`Welcome to Season ${seasonNumber}, guests.`}>
            Welcome to <strong>Season {seasonNumber},</strong>
            <em>guests.</em>
          </h1>
        )}
      </header>
    </div>
  )
}

export default function BetrayalsSeasonOpening({
  cast,
  seasonNumber,
  reducedMotion,
  volume,
  onComplete,
}: {
  cast: IntroPortrait[]
  seasonNumber: number
  reducedMotion: boolean
  volume: number
  onComplete: () => void
}) {
  const requiresNetwork = !Capacitor.isNativePlatform()
  const [Film, setFilm] = useState<ComponentType<SeasonOpeningFilmProps>>()
  const [fallback, setFallback] = useState(
    () =>
      reducedMotion ||
      (requiresNetwork && typeof navigator !== 'undefined' && navigator.onLine === false)
  )
  const completed = useRef(false)
  const showCompact = fallback || reducedMotion
  const cut = seasonNumber === 1 ? 'haunting' : 'short'
  const finish = useCallback(() => {
    if (completed.current) return
    completed.current = true
    onComplete()
  }, [onComplete])
  const fallBack = useCallback(() => {
    if (!completed.current) setFallback(true)
  }, [])

  useEffect(() => {
    if (fallback) return
    if (reducedMotion || (requiresNetwork && navigator.onLine === false)) {
      fallBack()
      return
    }
    let active = true
    const loadDeadline = window.setTimeout(fallBack, filmLoadGraceMs)
    if (requiresNetwork) window.addEventListener('offline', fallBack)

    void import('./BetrayalsSeasonOpeningFilm').then(
      ({ default: OpeningFilm }) => {
        if (!active) return
        window.clearTimeout(loadDeadline)
        setFilm(() => OpeningFilm)
      },
      () => {
        if (active) fallBack()
      }
    )

    return () => {
      active = false
      window.clearTimeout(loadDeadline)
      if (requiresNetwork) window.removeEventListener('offline', fallBack)
    }
  }, [fallback, reducedMotion, requiresNetwork, fallBack])

  return (
    <main
      className="betrayals-season-opening"
      aria-label="Season intro"
      data-cut={showCompact ? 'compact' : cut}
      onErrorCapture={({ target }) => {
        if (!showCompact && volume > 0 && target instanceof HTMLAudioElement) fallBack()
      }}
    >
      {showCompact ? (
        <CompactOpening
          cast={cast}
          seasonNumber={seasonNumber}
          reducedMotion={reducedMotion}
          volume={volume}
          onComplete={finish}
        />
      ) : Film ? (
        <Film
          cast={cast}
          seasonNumber={seasonNumber}
          cut={cut}
          volume={volume}
          onComplete={finish}
          onFailure={fallBack}
        />
      ) : (
        <div className="betrayals-opening-stills" aria-hidden="true">
          <div className="betrayals-opening-stills__shot" data-scene="castle">
            <img className="betrayals-opening-stills__art" src={castle} alt="" />
          </div>
        </div>
      )}
      <button type="button" onClick={finish} aria-label="Skip season intro">
        Skip
      </button>
    </main>
  )
}
