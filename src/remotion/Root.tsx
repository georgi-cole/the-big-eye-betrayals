import { Composition, staticFile } from 'remotion'
import { CinematicComposition } from '../cinematic/components/CinematicComposition'
import { CINEMATIC_CONFIG } from '../cinematic/config/cinematicConfig'
import { CAST_SIZE } from '../betrayals/run'
import { getAppearanceAsset } from '../appearance/catalog'
import HOUSEGUESTS from '../data/houseguests'
import { RESERVE_HOUSEGUESTS } from '../data/reserveHouseguests'
import { BetrayalsSeasonIntro } from './BetrayalsSeasonIntro'
import {
  SEASON_INTRO_DURATION,
  SEASON_INTRO_FPS,
  SEASON_INTRO_HEIGHT,
  SEASON_INTRO_SHORT_DURATION,
  SEASON_INTRO_WIDTH,
  type BetrayalsSeasonIntroProps,
  type SeasonIntroCut,
} from './betrayalsSeasonIntroTiming'
import { TwinShockIntroBackground } from './TwinShockIntroBackground'

const previewPlayer = getAppearanceAsset({ kind: 'catalog', lookId: 'pc-015', revision: 1 }, 'main')
const introPreview: BetrayalsSeasonIntroProps = {
  assetBase: staticFile('assets/betrayals/season-intro') + '/',
  seasonNumber: 1,
  cast: [
    {
      id: 'human',
      name: 'Georgi',
      portrait: previewPlayer ? staticFile(decodeURIComponent(previewPlayer)) : undefined,
    },
    ...[...HOUSEGUESTS, ...RESERVE_HOUSEGUESTS]
      .slice(0, CAST_SIZE - 1)
      .map(({ id, name, avatar }) => ({
        id,
        name,
        portrait: staticFile(avatar ?? `assets/skins/${id === 'mimi' ? id : name}_avatar.webp`),
      })),
  ],
}

const introCuts: { id: string; cut: SeasonIntroCut; frames: number }[] = [
  { id: 'BetrayalsSeasonIntro', cut: 'castle-tour', frames: SEASON_INTRO_DURATION },
  { id: 'BetrayalsSeasonIntroHaunting', cut: 'haunting', frames: SEASON_INTRO_DURATION },
  { id: 'BetrayalsSeasonIntroShort', cut: 'short', frames: SEASON_INTRO_SHORT_DURATION },
]

export const RemotionRoot = () => (
  <>
    <Composition
      id={CINEMATIC_CONFIG.compositionId}
      component={CinematicComposition}
      durationInFrames={CINEMATIC_CONFIG.durationInFrames}
      fps={CINEMATIC_CONFIG.fps}
      width={CINEMATIC_CONFIG.width}
      height={CINEMATIC_CONFIG.height}
    />
    <Composition
      id="BigEyeCinematicBackground"
      component={CinematicComposition}
      durationInFrames={CINEMATIC_CONFIG.durationInFrames}
      fps={CINEMATIC_CONFIG.fps}
      width={720}
      height={1280}
      defaultProps={{ audioMode: 'silent', credits: [] }}
    />
    <Composition
      id="TwinShockIntroBackground"
      component={TwinShockIntroBackground}
      durationInFrames={486}
      fps={30}
      width={540}
      height={960}
    />
    {introCuts.map(({ id, cut, frames }) => (
      <Composition
        key={id}
        id={id}
        component={BetrayalsSeasonIntro}
        durationInFrames={frames}
        fps={SEASON_INTRO_FPS}
        width={SEASON_INTRO_WIDTH}
        height={SEASON_INTRO_HEIGHT}
        defaultProps={{ ...introPreview, cut }}
      />
    ))}
  </>
)
