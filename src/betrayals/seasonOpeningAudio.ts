import { Capacitor } from '@capacitor/core'
import {
  SEASON_INTRO_SCORE_FILES,
  type SeasonIntroCut,
} from '../remotion/betrayalsSeasonIntroTiming'
import compactScoreInline from './season-opening-art/compact-score.mp3?inline'
import compactScoreFile from './season-opening-art/compact-score.mp3?url'

type OpeningCut = Exclude<SeasonIntroCut, 'castle-tour'> | 'compact'
const assetBase = import.meta.env.BASE_URL + 'assets/betrayals/season-intro/'

export function shouldUseCompactSeasonOpening(reducedMotion: boolean) {
  return (
    reducedMotion ||
    (!Capacitor.isNativePlatform() && typeof navigator !== 'undefined' && !navigator.onLine)
  )
}

export function seasonOpeningCut(seasonNumber: number, short = false) {
  return seasonNumber === 1 && !short ? 'haunting' : 'short'
}

export function createSeasonOpeningAudio() {
  const element = new Audio()
  element.preload = 'auto'
  let activeCut: OpeningCut | undefined
  let started = false

  function select(cut: OpeningCut) {
    if (cut === activeCut) return
    activeCut = cut
    element.src =
      cut === 'compact'
        ? import.meta.env.VITE_NATIVE_BUILD === 'true' || Capacitor.isNativePlatform()
          ? compactScoreFile
          : compactScoreInline
        : assetBase + SEASON_INTRO_SCORE_FILES[cut]
  }

  function align(position: number) {
    if (Math.abs(element.currentTime - position) > 0.18) element.currentTime = position
  }

  return {
    element,
    prime: (cut: OpeningCut) => {
      select(cut)
      element.volume = 0
      // Authorize this exact element within Start season's gesture, before saving or loading the film.
      void Promise.resolve(element.play()).then(
        () => {
          if (!started) element.pause()
        },
        () => undefined
      )
    },
    play: (cut: OpeningCut, volume: number, position: number) => {
      started = true
      select(cut)
      align(position)
      element.volume = cut === 'compact' ? volume : volume * 0.88
      return Promise.resolve(element.play())
    },
    sync: (position: number) => {
      if (!element.paused && !element.seeking && element.readyState >= 2) align(position)
    },
    pause: () => element.pause(),
  }
}

export type SeasonOpeningAudio = ReturnType<typeof createSeasonOpeningAudio>

export function prepareSeasonOpeningAudio(
  seasonNumber: number,
  reducedMotion: boolean,
  short = false
) {
  const audio = createSeasonOpeningAudio()
  audio.prime(
    shouldUseCompactSeasonOpening(reducedMotion) ? 'compact' : seasonOpeningCut(seasonNumber, short)
  )
  return audio
}
