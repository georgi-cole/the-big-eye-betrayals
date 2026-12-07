export const SEASON_INTRO_WIDTH = 1080
export const SEASON_INTRO_HEIGHT = 1920
export const SEASON_INTRO_FPS = 30

export type IntroPortrait = {
  id: string
  name: string
  portrait?: string
}

export type SeasonIntroCut = 'castle-tour' | 'haunting' | 'short'

export const SEASON_INTRO_SCORE_FILES: Record<SeasonIntroCut, string> = {
  'castle-tour': 'opening-score.mp3',
  haunting: 'haunting-score.mp3',
  short: 'short-score.mp3',
}

export type BetrayalsSeasonIntroProps = {
  assetBase: string
  cast: IntroPortrait[]
  seasonNumber: number
  cut?: SeasonIntroCut
  livePlayback?: boolean
  onSceneError?: () => void
}

type ShotPlan = {
  plate: string
  frames: number
  transition: 'fade' | 'doorway' | 'dissolve'
  camera: readonly [number, number, number, number, number, number]
  room?: number
}

export type TourShot = ShotPlan & { start: number; overlap: number }

// The camera coordinates are start/end scale, start/end X, and start/end Y.
const shots: ShotPlan[] = [
  { plate: 'approach', frames: 99, transition: 'fade', camera: [1.025, 1.21, 2, -11, -3, 12] },
  { plate: 'passage', frames: 87, transition: 'dissolve', camera: [1.06, 1.26, 14, -26, 8, -6] },
  {
    plate: 'great-hall',
    frames: 156,
    transition: 'doorway',
    camera: [1.05, 1.15, 23, -33, -8, 9],
    room: 0,
  },
  {
    plate: 'armoury',
    frames: 156,
    transition: 'doorway',
    camera: [1.067, 1.125, 27, -44, 7, -4],
    room: 1,
  },
  { plate: 'letter', frames: 72, transition: 'dissolve', camera: [1.105, 1.215, 19, -21, 4, -12] },
  {
    plate: 'library',
    frames: 156,
    transition: 'dissolve',
    camera: [1.068, 1.14, 25, -39, 3, -11],
    room: 2,
  },
  {
    plate: 'chapel',
    frames: 159,
    transition: 'doorway',
    camera: [1.07, 1.12, 30, -41, 12, -7],
    room: 3,
  },
  { plate: 'mask', frames: 75, transition: 'dissolve', camera: [1.14, 1.245, 32, -19, 4, -13] },
  {
    plate: 'council',
    frames: 171,
    transition: 'dissolve',
    camera: [1.063, 1.126, 22, -36, 8, -7],
    room: 4,
  },
  { plate: 'seal', frames: 123, transition: 'doorway', camera: [1.05, 1.16, 18, -14, 1, 4] },
]

function scheduleTour(plan: ShotPlan[], overlap: number) {
  let start = 0
  return plan.map((shot) => {
    const scheduled = { ...shot, start, overlap }
    start += shot.frames - overlap
    return scheduled
  })
}

const shortFrames = [54, 38, 74, 71, 31, 70, 70, 33, 75, 84]

export const SEASON_INTRO_TOUR = scheduleTour(shots, 24)
export const SEASON_INTRO_SHORT_TOUR = scheduleTour(
  shots.map((shot, index) => ({ ...shot, frames: shortFrames[index] })),
  10
)

function tourDuration(tour: TourShot[]) {
  const lastShot = tour[tour.length - 1]
  return lastShot.start + lastShot.frames
}

export const SEASON_INTRO_DURATION = tourDuration(SEASON_INTRO_TOUR)
export const SEASON_INTRO_SHORT_DURATION = tourDuration(SEASON_INTRO_SHORT_TOUR)
