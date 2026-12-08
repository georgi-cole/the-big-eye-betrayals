import { memo } from 'react'
import { Img, interpolate, random } from 'remotion'
import {
  portraitAspectRatio,
  type GlassPattern,
  type PortraitFractureCue,
} from './betrayalsIntroHaunting'

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

type Point = readonly [x: number, y: number]
type Chip = {
  points: readonly Point[]
  travel: readonly [x: number, lift: number, spin: number]
  delay: number
}
type Tear = {
  remaining: readonly Point[]
  chips: readonly Chip[]
  at: number
}

const contact: Record<GlassPattern, Point> = {
  edge: [93, 27],
  vertical: [11, 51],
  cross: [64, 52],
  impact: [68, 45],
  shear: [46, 48],
  spall: [61, 38],
}

// Each silhouette follows the largest facets of its glass texture.
const tears: Partial<Record<GlassPattern, Tear>> = {
  impact: {
    at: 7,
    remaining: [
      [0, 0],
      [100, 0],
      [100, 24],
      [87, 29],
      [72, 31],
      [64, 41],
      [60, 54],
      [57, 62],
      [68, 66],
      [81, 63],
      [100, 67],
      [100, 100],
      [0, 100],
    ],
    chips: [
      {
        points: [
          [64, 41],
          [72, 31],
          [87, 29],
          [100, 24],
          [100, 41],
          [78, 46],
        ],
        travel: [98, -23, 69],
        delay: 0,
      },
      {
        points: [
          [64, 41],
          [78, 46],
          [100, 41],
          [100, 54],
          [84, 56],
          [69, 55],
        ],
        travel: [164, 13, 102],
        delay: 1.5,
      },
      {
        points: [
          [64, 41],
          [69, 55],
          [84, 56],
          [100, 54],
          [100, 67],
          [81, 63],
          [68, 66],
          [57, 62],
          [60, 54],
        ],
        travel: [77, 49, -68],
        delay: 1,
      },
    ],
  },
  shear: {
    at: 10,
    remaining: [
      [0, 0],
      [100, 0],
      [100, 16],
      [82, 24],
      [71, 34],
      [50, 46],
      [55, 53],
      [55, 62],
      [66, 68],
      [84, 66],
      [100, 77],
      [100, 100],
      [0, 100],
    ],
    chips: [
      {
        points: [
          [100, 16],
          [100, 38],
          [80, 41],
          [50, 46],
          [71, 34],
          [82, 24],
        ],
        travel: [104, -30, 47],
        delay: 0,
      },
      {
        points: [
          [50, 46],
          [80, 41],
          [100, 38],
          [100, 77],
          [84, 66],
          [66, 68],
          [55, 62],
          [55, 53],
        ],
        travel: [51, 66, -119],
        delay: 2,
      },
    ],
  },
  spall: {
    at: 7,
    remaining: [
      [0, 0],
      [100, 0],
      [100, 34],
      [91, 33],
      [77, 39],
      [69, 33],
      [60, 39],
      [63, 50],
      [56, 60],
      [62, 71],
      [64, 87],
      [79, 100],
      [0, 100],
    ],
    chips: [
      {
        points: [
          [60, 39],
          [69, 33],
          [77, 39],
          [91, 33],
          [100, 34],
          [100, 55],
          [85, 57],
          [73, 53],
          [63, 50],
        ],
        travel: [137, -43, 94],
        delay: 0,
      },
      {
        points: [
          [63, 50],
          [73, 53],
          [85, 57],
          [100, 55],
          [100, 75],
          [90, 69],
          [78, 72],
          [62, 71],
          [56, 60],
        ],
        travel: [162, 18, -82],
        delay: 1,
      },
      {
        points: [
          [62, 71],
          [78, 72],
          [90, 69],
          [100, 75],
          [100, 100],
          [79, 100],
          [64, 87],
        ],
        travel: [60, 92, 43],
        delay: 4,
      },
    ],
  },
}

const debris = Array.from({ length: 15 }, (_, index) => ({
  angle: (random(`break-angle-${index}`) - 0.4) * 2.85,
  distance: 42 + random(`break-dist-${index}`) * 151,
  delay: random(`break-delay-${index}`) * 6,
  size: 1.2 + random(`break-size-${index}`) * 4.2,
  twist: (random(`break-twist-${index}`) - 0.5) * 320,
}))

function polygon(points: readonly Point[], mirrored = false) {
  return `polygon(${points.map(([x, y]) => `${mirrored ? 100 - x : x}% ${y}%`).join(', ')})`
}

function PortraitFracture({
  assetBase,
  cue,
  age,
  portrait,
  livePlayback,
}: {
  assetBase: string
  cue: PortraitFractureCue
  age: number
  portrait?: string
  livePlayback: boolean
}) {
  const [x, y] = contact[cue.glass]
  const direction = cue.mirrored ? -1 : 1
  const tear = cue.kind === 'shatter' ? tears[cue.glass] : undefined
  const reveal = livePlayback
    ? undefined
    : interpolate(age, [0, 2, tear?.at ?? 7], [8, 68, 148], clamp)
  const reflection = interpolate(age, [0, 1.5, 7, 26], [0, 1, 0.98, 0.81], clamp)
  const scatterAt = tear?.at ?? 2
  const scatter = age >= scatterAt && age <= scatterAt + 33
  const origin = `${cue.mirrored ? 100 - x : x}% ${y}%`
  const Image = livePlayback ? 'img' : Img
  const fragments = livePlayback ? tear?.chips.slice(0, 2) : tear?.chips
  const fleckCount = livePlayback ? (tear ? 5 : 3) : tear ? debris.length : 6

  return (
    <div className="betrayals-fracture" aria-hidden="true">
      <div
        className="betrayals-fracture-glass"
        style={{
          opacity: reflection,
          maskImage:
            reveal === undefined
              ? undefined
              : `radial-gradient(circle at ${origin}, black ${reveal * 0.77}%, transparent ${reveal}%)`,
        }}
      >
        <Image
          src={assetBase + `glass-${cue.glass}.webp`}
          alt=""
          decoding={livePlayback ? 'async' : undefined}
          style={{ transform: cue.mirrored ? 'scaleX(-1)' : undefined }}
        />
      </div>
      {scatter &&
        tear &&
        fragments?.map(({ points, travel: [dx, lift, spin], delay }) => {
          const elapsed = Math.max(0, age - tear.at - delay)
          const flight = interpolate(elapsed, [0, 27], [0, 1], clamp)
          const drop = lift * flight + 98 * flight * flight
          const opacity = interpolate(flight, [0, 0.49, 1], [1, 0.96, 0], clamp)
          return (
            <div
              className="betrayals-fracture-piece"
              key={polygon(points)}
              style={{
                clipPath: polygon(points, cue.mirrored),
                opacity,
                transformOrigin: origin,
                transform: `translate(${direction * dx * flight}px, ${drop}px) rotate(${direction * spin * flight}deg) scale(${1 - flight * 0.22})`,
              }}
            >
              {portrait && <img className="betrayals-intro-face" src={portrait} alt="" />}
            </div>
          )
        })}
      {scatter &&
        debris.slice(0, fleckCount).map(({ angle, distance, delay, size, twist }, index) => {
          const flight = interpolate(age - scatterAt, [delay, 26 + delay], [0, 1], clamp)
          const shine = interpolate(flight, [0, 0.08, 0.3, 1], [0, 0.78, 0.48, 0], clamp)
          const range = distance * (tear ? 1 : 0.44)
          const dx = direction * Math.cos(angle) * range * flight
          const dy = Math.sin(angle) * range * flight * 0.8 + 160 * flight * flight
          return (
            <i
              key={index}
              className="betrayals-fracture-fleck"
              style={{
                top: `${y}%`,
                left: `${cue.mirrored ? 100 - x : x}%`,
                width: size,
                height: size * 2.1,
                opacity: shine,
                transform: `translate(${dx}px, ${dy}px) rotate(${twist * flight}deg)`,
              }}
            />
          )
        })}
    </div>
  )
}

export const BetrayalsPortraitArtwork = memo(function BetrayalsPortraitArtwork({
  assetBase,
  cue,
  age,
  portrait,
  livePlayback,
}: {
  assetBase: string
  cue?: PortraitFractureCue
  age: number
  portrait?: string
  livePlayback: boolean
}) {
  const tear = cue?.kind === 'shatter' ? tears[cue.glass] : undefined
  const shattered = Boolean(tear && age >= tear.at)
  const canvasMask = tear && shattered ? polygon(tear.remaining, cue?.mirrored) : undefined
  const [side, height] = cue?.touch ?? [1, 0.4]
  const impulse = cue ? interpolate(age, [0, 2, 5, 11], [0, 1, -0.24, 0], clamp) : 0
  const settle = interpolate(age, [4, 19], [0, 1], clamp)
  const ageSinceImpact = Math.max(0, age)
  const swing = cue?.hangingPosition
    ? 1 -
      Math.exp(-ageSinceImpact / 8) *
        (Math.cos(ageSinceImpact * 0.32) + 0.39 * Math.sin(ageSinceImpact * 0.32))
    : 0
  const [angle, slide, drop] = cue?.hangingPosition ?? [0, 0, 0]
  const frameJolt = shattered
    ? (Math.sin(age * 0.27) * 3.4 - 2) * Math.exp(-age / 47) - 0.9
    : ((side - 0.5) * 3.2 + (height - 0.5) * 1.15) * settle
  const tilt = cue?.hangingPosition ? angle * swing : frameJolt
  const frameX = slide * swing + (0.5 - side) * impulse * 8
  const frameY = drop * swing + (0.5 - height) * impulse * 5
  const contactShade = cue ? interpolate(age, [-5, 0, 9], [0, 0.58, 0], clamp) : 0
  const Image = livePlayback ? 'img' : Img
  const decoding = livePlayback ? 'async' : undefined

  return (
    <div
      className="betrayals-intro-frame"
      data-shifted={Boolean(cue?.hangingPosition) || undefined}
      style={{
        aspectRatio: portraitAspectRatio,
        transform:
          tilt || impulse
            ? `translate(${frameX}px, ${frameY}px) rotate(${tilt + (side - 0.5) * impulse * 3.3}deg)`
            : undefined,
      }}
    >
      <Image
        className="betrayals-intro-frame-art"
        src={assetBase + 'frame.webp'}
        alt=""
        decoding={decoding}
      />
      <div className="betrayals-intro-canvas" data-shattered={shattered || undefined}>
        {portrait && (
          <Image
            className="betrayals-intro-face"
            src={portrait}
            alt=""
            decoding={decoding}
            style={{ clipPath: canvasMask }}
          />
        )}
      </div>
      {contactShade > 0 && (
        <div
          className="betrayals-frame-contact-shadow"
          style={{
            opacity: contactShade,
            background: `radial-gradient(ellipse at ${side * 100}% ${height * 100}%, #030205 4%, transparent 64%)`,
          }}
        />
      )}
      {cue && (!livePlayback || age > 0) && (
        <PortraitFracture
          assetBase={assetBase}
          cue={cue}
          age={age}
          portrait={portrait}
          livePlayback={livePlayback}
        />
      )}
    </div>
  )
})
