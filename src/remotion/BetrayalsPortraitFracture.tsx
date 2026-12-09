import { Img, interpolate } from 'remotion'
import { portraitAspectRatio, type PortraitFractureCue } from './betrayalsIntroHaunting'
import {
  contact,
  debris,
  portraitFrameMotion,
  tears,
  type Point,
} from './betrayalsPortraitFractureMotion'

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

function polygon(points: readonly Point[], mirrored = false) {
  return `polygon(${points.map(([x, y]) => `${mirrored ? 100 - x : x}% ${y}%`).join(', ')})`
}

function PortraitFracture({
  assetBase,
  cue,
  age,
  portrait,
}: {
  assetBase: string
  cue: PortraitFractureCue
  age: number
  portrait?: string
}) {
  const [x, y] = contact[cue.glass]
  const direction = cue.mirrored ? -1 : 1
  const tear = cue.kind === 'shatter' ? tears[cue.glass] : undefined
  const reveal = interpolate(age, [0, 2, tear?.at ?? 7], [8, 68, 148], clamp)
  const reflection = interpolate(age, [0, 1.5, 7, 26], [0, 1, 0.98, 0.81], clamp)
  const scatterAt = tear?.at ?? 2
  const scatter = age >= scatterAt && age <= scatterAt + 33
  const origin = `${cue.mirrored ? 100 - x : x}% ${y}%`
  const fleckCount = tear ? debris.length : 6

  return (
    <div className="betrayals-fracture" aria-hidden="true">
      <div
        className="betrayals-fracture-glass"
        style={{
          opacity: reflection,
          maskImage: `radial-gradient(circle at ${origin}, black ${reveal * 0.77}%, transparent ${reveal}%)`,
        }}
      >
        <Img
          src={assetBase + `glass-${cue.glass}.webp`}
          alt=""
          style={{ transform: cue.mirrored ? 'scaleX(-1)' : undefined }}
        />
      </div>
      {scatter &&
        tear &&
        tear.chips.map(({ points, travel: [dx, lift, spin], delay }) => {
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

export function BetrayalsPortraitArtwork({
  assetBase,
  cue,
  age,
  portrait,
}: {
  assetBase: string
  cue?: PortraitFractureCue
  age: number
  portrait?: string
}) {
  const { contactShade, frameX, frameY, rotation, shattered, tear } = portraitFrameMotion(cue, age)
  const canvasMask = tear && shattered ? polygon(tear.remaining, cue?.mirrored) : undefined
  const [side, height] = cue?.touch ?? [1, 0.4]

  return (
    <div
      className="betrayals-intro-frame"
      data-shifted={Boolean(cue?.hangingPosition) || undefined}
      style={{
        aspectRatio: portraitAspectRatio,
        transform:
          rotation || frameX || frameY
            ? `translate(${frameX}px, ${frameY}px) rotate(${rotation}deg)`
            : undefined,
      }}
    >
      <Img className="betrayals-intro-frame-art" src={assetBase + 'frame.webp'} alt="" />
      <div className="betrayals-intro-canvas" data-shattered={shattered || undefined}>
        {portrait && (
          <Img
            className="betrayals-intro-face"
            src={portrait}
            alt=""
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
      {cue && <PortraitFracture assetBase={assetBase} cue={cue} age={age} portrait={portrait} />}
    </div>
  )
}
