import { Player, type PlayerRef } from '@remotion/player'
import { useEffect, useRef } from 'react'
import { BetrayalsSeasonIntro } from '../remotion/BetrayalsSeasonIntro'
import {
  SEASON_INTRO_DURATION,
  SEASON_INTRO_FPS,
  SEASON_INTRO_HEIGHT,
  SEASON_INTRO_SHORT_DURATION,
  SEASON_INTRO_WIDTH,
  type IntroPortrait,
} from '../remotion/betrayalsSeasonIntroTiming'

const assetBase = import.meta.env.BASE_URL + 'assets/betrayals/season-intro/'
const stallGraceMs = 4000

export type SeasonOpeningFilmProps = {
  cast: IntroPortrait[]
  seasonNumber: number
  cut: 'haunting' | 'short'
  volume: number
  onComplete: () => void
  onFailure: () => void
}

export default function BetrayalsSeasonOpeningFilm({
  cast,
  seasonNumber,
  cut,
  volume,
  onComplete,
  onFailure,
}: SeasonOpeningFilmProps) {
  const player = useRef<PlayerRef>(null)

  useEffect(() => {
    const playback = player.current
    if (!playback) return

    let frame = playback.getCurrentFrame()
    let lastProgress = Date.now()
    const watch = window.setInterval(() => {
      const current = playback.getCurrentFrame()
      const now = Date.now()
      if (current !== frame || document.hidden) lastProgress = now
      frame = current
      if (now - lastProgress >= stallGraceMs) onFailure()
    }, 750)

    playback.addEventListener('ended', onComplete)
    playback.addEventListener('error', onFailure)
    return () => {
      window.clearInterval(watch)
      playback.removeEventListener('ended', onComplete)
      playback.removeEventListener('error', onFailure)
    }
  }, [onComplete, onFailure])

  return (
    <Player
      ref={player}
      component={BetrayalsSeasonIntro}
      inputProps={{
        assetBase,
        cast,
        seasonNumber,
        cut,
        livePlayback: true,
        onSceneError: onFailure,
      }}
      compositionWidth={SEASON_INTRO_WIDTH}
      compositionHeight={SEASON_INTRO_HEIGHT}
      fps={SEASON_INTRO_FPS}
      durationInFrames={cut === 'haunting' ? SEASON_INTRO_DURATION : SEASON_INTRO_SHORT_DURATION}
      autoPlay
      acknowledgeRemotionLicense
      errorFallback={() => null}
      initiallyMuted={volume === 0}
      initialVolume={volume}
      moveToBeginningWhenEnded={false}
      numberOfSharedAudioTags={1}
      style={{ width: '100%', height: '100%' }}
    />
  )
}
