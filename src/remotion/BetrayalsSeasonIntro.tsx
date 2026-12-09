import { memo, useEffect, useMemo } from 'react'
import {
  AbsoluteFill,
  Easing,
  Html5Audio,
  Img,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion'
import { preloadImages } from '../utils/preloadImages'
import {
  SEASON_INTRO_SCORE_FILES,
  SEASON_INTRO_SHORT_TOUR,
  SEASON_INTRO_TOUR,
  SEASON_INTRO_WIDTH,
  type BetrayalsSeasonIntroProps,
  type IntroPortrait,
  type SeasonIntroCut,
  type TourShot,
} from './betrayalsSeasonIntroTiming'
import {
  portraitAspectRatio,
  portraitFractureFrame,
  roomHauntings,
  roomPortraits,
  wallShadowWindow,
  type PortraitFractureCue,
  type PortraitSlot,
} from './betrayalsIntroHaunting'
import { BetrayalsPortraitArtwork } from './BetrayalsPortraitFracture'
import { BetrayalsWallShadow } from './BetrayalsWallShadow'
import { BetrayalsLiveIntroShot } from './BetrayalsLiveIntroShot'
import { introDust, introRain } from './betrayalsIntroAtmosphere'
import './betrayals-season-intro.css'

const portraitsPerRoom = 5

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
function Atmosphere({ outside }: { outside: boolean }) {
  const frame = useCurrentFrame()
  return (
    <AbsoluteFill className="betrayals-intro-atmosphere">
      {outside
        ? introRain.map((drop, index) => {
            const y = ((drop.y + frame * drop.speed) % 2240) - 120
            return (
              <i
                key={index}
                className="betrayals-intro-rain"
                style={{
                  transform: `translate(${drop.x - y * 0.065}px, ${y}px) rotate(8deg)`,
                  height: drop.height,
                  opacity: drop.opacity,
                }}
              />
            )
          })
        : introDust.map((mote, index) => (
            <i
              key={index}
              className="betrayals-intro-dust"
              style={{
                transform: `translate(${mote.x + Math.sin(frame * 0.033 + index) * 16}px, ${mote.y - frame * (0.28 + (index % 3) * 0.16)}px)`,
                opacity: mote.opacity * (0.65 + Math.sin(frame * 0.05 + index) * 0.35),
              }}
            />
          ))}
    </AbsoluteFill>
  )
}

function captionFade(
  frame: number,
  shot: TourShot,
  index: number,
  short: boolean,
  shadowStart: number
) {
  const stagger = index * (short ? 1 : 2)
  const first = shot.overlap - (short ? 5 : 4) + stagger
  const gone = shadowStart - (short ? 5 : 10) + stagger
  return interpolate(
    frame,
    [first, first + (short ? 4 : 8), gone - (short ? 5 : 9), gone],
    [0, 1, 1, 0],
    clamp
  )
}

function Shot({
  assetBase,
  shot,
  cast,
  seasonNumber,
  cut,
  livePlayback,
  onSceneError,
}: {
  assetBase: string
  shot: TourShot
  cast: IntroPortrait[]
  seasonNumber: number
  cut: SeasonIntroCut
  livePlayback: boolean
  onSceneError?: () => void
}) {
  const frame = useCurrentFrame()
  const { plate, frames, transition, camera, room, overlap } = shot
  const haunted = cut !== 'castle-tour'
  const short = cut === 'short'
  const progress = frame / (frames - 1)
  const [near, far, from, to, startY, endY] = camera
  const cameraScale = interpolate(progress, [0, 1], [near, far])
  const x = interpolate(progress, [0, 1], [from, to])
  const y = interpolate(progress, [0, 1], [startY, endY])
  const entering = interpolate(frame, [0, overlap - 1], [0, 1], clamp)
  const throughDoor = transition === 'doorway' && entering < 1
  const jamb = interpolate(entering, [0, 1], [SEASON_INTRO_WIDTH + 161, -161], {
    easing: Easing.bezier(0.32, 0.08, 0.64, 0.91),
  })
  const edge = Math.max(0, Math.min(SEASON_INTRO_WIDTH, jamb))
  const finalFade = interpolate(frame, [frames - (short ? 13 : 20), frames - 1], [1, 0], clamp)
  const entryOpacity = transition === 'doorway' ? 1 : Easing.inOut(Easing.quad)(entering)
  const isTitle = plate === 'seal'
  const roomStart = (room ?? 0) * portraitsPerRoom
  const roomCast = useMemo(
    () => (room === undefined ? [] : cast.slice(roomStart, roomStart + portraitsPerRoom)),
    [cast, room, roomStart]
  )
  const shadowCues = useMemo(
    () =>
      haunted && room !== undefined
        ? roomHauntings[room].cues.filter(({ slot }) => roomCast[slot]?.portrait)
        : [],
    [haunted, room, roomCast]
  )
  const shadowWindow = wallShadowWindow(shot, short)
  const shadowProgress =
    (frame - shadowWindow.start) / (shadowWindow.travelEnd - shadowWindow.start)
  const shadowActive = shadowCues.length > 0 && shadowProgress > 0 && frame < shadowWindow.end
  const cameraPush = shadowCues.length
    ? interpolate(shadowProgress, [0, 0.7], [0, short ? 0.05 : 0.067], {
        ...clamp,
        easing: Easing.inOut(Easing.sin),
      })
    : 0
  const lightLoss = shadowActive
    ? interpolate(shadowProgress, [0.08, 0.94], [0, 0.14], {
        ...clamp,
        easing: Easing.inOut(Easing.sin),
      })
    : 0
  const glow = (0.64 + Math.sin(frame * 0.075) * 0.105) * (1 - lightLoss * 2.8)
  return (
    <>
      <AbsoluteFill
        className={`betrayals-intro-shot betrayals-intro-shot--${plate}`}
        style={{
          opacity: isTitle ? entryOpacity * finalFade : entryOpacity,
          clipPath: throughDoor ? `inset(0 0 0 ${edge}px)` : undefined,
        }}
      >
        {livePlayback && (
          <BetrayalsLiveIntroShot
            assetBase={assetBase}
            shot={shot}
            frame={frame}
            cast={roomCast}
            cues={shadowCues}
            short={short}
            camera={[x, y, cameraScale + cameraPush]}
            shadow={shadowActive ? shadowProgress : 0}
            lightLoss={lightLoss}
            glow={glow}
            onSceneError={onSceneError}
          />
        )}
        <AbsoluteFill
          className="betrayals-intro-world"
          style={{
            transform: `translate(${x}px, ${y}px) scale(${cameraScale + cameraPush})`,
            transformOrigin: haunted && room !== undefined ? '50% 42%' : undefined,
          }}
        >
          {!livePlayback && (
            <Img
              className="betrayals-intro-plate"
              src={assetBase + plate + '.webp'}
              alt=""
              pauseWhenLoading={Boolean(onSceneError)}
              onError={onSceneError}
            />
          )}
          {!livePlayback && room !== undefined && shadowActive && (
            <BetrayalsWallShadow room={room} cues={shadowCues} progress={shadowProgress} />
          )}
          {room !== undefined &&
            roomPortraits[room].map((slot, index) => {
              const guest = roomCast[index]
              const cue = livePlayback
                ? undefined
                : shadowCues.find((entry) => entry.slot === index)
              const age = cue
                ? (frame - portraitFractureFrame(shot, cue, short)) * (short ? 1.7 : 1)
                : -1
              return (
                guest && (
                  <Portrait
                    assetBase={assetBase}
                    guest={guest}
                    key={guest.id}
                    slot={slot}
                    captionOpacity={
                      haunted
                        ? captionFade(frame, shot, index, short, shadowWindow.start)
                        : undefined
                    }
                    fracture={cue}
                    fractureAge={age}
                    livePlayback={livePlayback}
                  />
                )
              )
            })}
          {isTitle && <Title seasonNumber={seasonNumber} short={short} />}
          {!livePlayback && lightLoss > 0 && (
            <AbsoluteFill
              aria-hidden="true"
              className="betrayals-intro-light-loss"
              style={{ opacity: lightLoss }}
            />
          )}
        </AbsoluteFill>
        {!livePlayback && <Atmosphere outside={plate === 'approach'} />}
        {!livePlayback && (
          <>
            <AbsoluteFill className="betrayals-intro-warm-light" style={{ opacity: glow }} />
            <AbsoluteFill className="betrayals-intro-vignette" />
          </>
        )}
      </AbsoluteFill>
      {throughDoor && (
        <div className="betrayals-intro-jamb" style={{ transform: `translateX(${jamb - 143}px)` }}>
          <Img src={assetBase + 'jamb.webp'} alt="" />
        </div>
      )}
    </>
  )
}

const Portrait = memo(function Portrait({
  assetBase,
  guest,
  slot: [left, top, width],
  captionOpacity,
  fracture,
  fractureAge,
  livePlayback,
}: {
  assetBase: string
  guest: IntroPortrait
  slot: PortraitSlot
  captionOpacity?: number
  fracture?: PortraitFractureCue
  fractureAge: number
  livePlayback: boolean
}) {
  return (
    <figure className="betrayals-intro-portrait" style={{ left, top, width }}>
      {livePlayback ? (
        <div style={{ aspectRatio: portraitAspectRatio }} aria-hidden="true" />
      ) : (
        <BetrayalsPortraitArtwork
          assetBase={assetBase}
          cue={fracture}
          age={fractureAge}
          portrait={guest.portrait}
        />
      )}
      <figcaption
        className={captionOpacity === undefined ? undefined : 'betrayals-intro-engraving'}
        style={{
          fontSize: guest.name.length > 14 ? 25 : undefined,
          opacity: captionOpacity,
        }}
      >
        {guest.name}
      </figcaption>
    </figure>
  )
})

function Title({ seasonNumber, short }: { seasonNumber: number; short: boolean }) {
  const frame = useCurrentFrame()
  const appearance = interpolate(frame, short ? [13, 31] : [26, 53], [0, 1], clamp)
  return (
    <div
      className="betrayals-intro-title"
      style={{ opacity: appearance, transform: `translateY(${(1 - appearance) * 18}px)` }}
    >
      <div className="betrayals-intro-title-series">The Big Eye</div>
      <div className="betrayals-intro-title-name">Betrayals</div>
      <div className="betrayals-intro-title-season">
        <span />
        Season {seasonNumber}
        <span />
      </div>
    </div>
  )
}

export function BetrayalsSeasonIntro({
  assetBase,
  cast,
  seasonNumber,
  cut = 'castle-tour',
  livePlayback = false,
  onSceneError,
}: BetrayalsSeasonIntroProps) {
  const { durationInFrames } = useVideoConfig()
  const tour = cut === 'short' ? SEASON_INTRO_SHORT_TOUR : SEASON_INTRO_TOUR
  const scoreFade = cut === 'short' ? 24 : 36

  useEffect(() => {
    if (!livePlayback || cut === 'castle-tour') return
    // Load the small shared overlays before the first portrait is struck.
    const glass = new Set(roomHauntings.flatMap(({ cues }) => cues.map((cue) => cue.glass)))
    preloadImages(
      Array.from(glass, (pattern) => assetBase + `glass-${pattern}.webp`),
      'low'
    )
  }, [assetBase, cut, livePlayback])

  return (
    <AbsoluteFill
      className="betrayals-intro-film"
      data-cut={cut}
      data-live={livePlayback || undefined}
    >
      {!livePlayback && (
        <Html5Audio
          src={assetBase + SEASON_INTRO_SCORE_FILES[cut]}
          volume={(frame) =>
            Math.min(
              interpolate(frame, [0, cut === 'short' ? 12 : 18], [0, 0.88], clamp),
              interpolate(
                frame,
                [durationInFrames - scoreFade, durationInFrames - 1],
                [0.88, 0],
                clamp
              )
            )
          }
        />
      )}
      {tour.map((shot) => (
        <Sequence
          key={shot.plate}
          from={shot.start}
          durationInFrames={shot.frames}
          premountFor={30}
          name={shot.plate}
        >
          <Shot
            assetBase={assetBase}
            shot={shot}
            cast={cast}
            seasonNumber={seasonNumber}
            cut={cut}
            livePlayback={livePlayback}
            onSceneError={onSceneError}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}
