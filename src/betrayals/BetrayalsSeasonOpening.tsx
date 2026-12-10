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
import BetrayalsCinematicSkipButton from './BetrayalsCinematicSkipButton'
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
import {
  createSeasonOpeningAudio,
  seasonOpeningCut,
  shouldUseCompactSeasonOpening,
  type SeasonOpeningAudio,
} from './seasonOpeningAudio'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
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
  onComplete,
}: {
  cast: IntroPortrait[]
  seasonNumber: number
  reducedMotion: boolean
  onComplete: () => void
}) {
  const [beat, setBeat] = useState<Beat>('castle')
  const [stillGroup, setStillGroup] = useState(0)
  const groupCount = Math.ceil(cast.length / COMPACT_GUESTS_PER_GROUP)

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
  short = false,
  reducedMotion,
  volume,
  preparedAudio,
  onComplete,
}: {
  cast: IntroPortrait[]
  seasonNumber: number
  short?: boolean
  reducedMotion: boolean
  volume: number
  preparedAudio?: SeasonOpeningAudio
  onComplete: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const requiresNetwork = !Capacitor.isNativePlatform()
  const [Film, setFilm] = useState<ComponentType<SeasonOpeningFilmProps>>()
  const [fallback, setFallback] = useState(() => shouldUseCompactSeasonOpening(reducedMotion))
  const [audio] = useState(() => preparedAudio ?? createSeasonOpeningAudio())
  const [audioBlocked, setAudioBlocked] = useState(false)
  const audioMount = useRef<HTMLDivElement>(null)
  const completed = useRef(false)
  const scoreGeneration = useRef(0)
  const clock = useRef({ position: 0, lastSync: 0, requested: false })
  const showCompact = fallback || reducedMotion
  const cut = seasonOpeningCut(seasonNumber, short)
  const audibleCut = showCompact ? 'compact' : Film ? cut : undefined
  const pauseScore = useCallback(() => {
    scoreGeneration.current += 1
    clock.current.requested = false
    audio.pause()
  }, [audio])
  const finish = useCallback(() => {
    if (completed.current) return
    completed.current = true
    pauseScore()
    onComplete()
  }, [onComplete, pauseScore])
  const fallBack = useCallback(() => {
    if (!completed.current) setFallback(true)
  }, [])

  const playScore = useCallback(
    (position: number) => {
      if (!audibleCut || volume <= 0 || completed.current) return
      const generation = ++scoreGeneration.current
      void audio.play(audibleCut, volume, position).then(
        () => {
          if (generation === scoreGeneration.current && !completed.current) setAudioBlocked(false)
        },
        (error: unknown) => {
          if (generation !== scoreGeneration.current || completed.current) return
          if (error instanceof DOMException && error.name === 'NotAllowedError') {
            setAudioBlocked(true)
          } else if (!showCompact) {
            fallBack()
          }
        }
      )
    },
    [audio, audibleCut, volume, showCompact, fallBack]
  )

  const followFilm = useCallback(
    (position: number) => {
      const timing = clock.current
      timing.position = position
      if (!timing.requested) {
        timing.requested = true
        timing.lastSync = position
        playScore(position)
      } else if (position - timing.lastSync >= 0.5) {
        timing.lastSync = position
        audio.sync(position)
      }
    },
    [audio, playScore]
  )

  useEffect(() => {
    const mount = audioMount.current
    if (!mount || !audibleCut || volume <= 0) return
    const { element } = audio
    if (!showCompact) element.addEventListener('error', fallBack)
    mount.appendChild(element)
    if (showCompact) playScore(0)
    return () => {
      pauseScore()
      element.removeEventListener('error', fallBack)
      element.remove()
    }
  }, [audio, audibleCut, pauseScore, playScore, volume, showCompact, fallBack])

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
    >
      <div hidden ref={audioMount} />
      {showCompact ? (
        <CompactOpening
          cast={cast}
          seasonNumber={seasonNumber}
          reducedMotion={reducedMotion}
          onComplete={finish}
        />
      ) : Film ? (
        <Film
          cast={cast}
          seasonNumber={seasonNumber}
          cut={cut}
          onComplete={finish}
          onFailure={fallBack}
          onFrame={followFilm}
          onPause={pauseScore}
        />
      ) : (
        <div className="betrayals-opening-stills" aria-hidden="true">
          <div className="betrayals-opening-stills__shot" data-scene="castle">
            <img className="betrayals-opening-stills__art" src={castle} alt="" />
          </div>
        </div>
      )}
      {audioBlocked && volume > 0 && (
        <button
          className="betrayals-season-opening__sound"
          type="button"
          onClick={() => playScore(showCompact ? 0 : clock.current.position)}
        >
          {t('Play intro music')}
        </button>
      )}
      <BetrayalsCinematicSkipButton
        ariaLabel="Skip season intro"
        label={t('Skip')}
        onClick={finish}
      />
    </main>
  )
}
