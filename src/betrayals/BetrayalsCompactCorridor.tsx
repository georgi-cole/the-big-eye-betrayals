import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import type { IntroPortrait } from '../remotion/betrayalsSeasonIntroTiming'
import { COMPACT_GUESTS_PER_GROUP, CORRIDOR } from './compactOpeningTiming'
import arch from './season-opening-art/arch.webp?inline'
import corridor from './season-opening-art/corridor.webp?inline'
import floor from './season-opening-art/floor.webp?inline'
import galleryFrame from './season-opening-art/gallery-frame.webp?inline'
import leftWall from './season-opening-art/left-wall.webp?inline'
import rightWall from './season-opening-art/right-wall.webp?inline'
import vault from './season-opening-art/vault.webp?inline'

const wallHeight = CORRIDOR.floor - CORRIDOR.vault
const depth = CORRIDOR.near - CORRIDOR.far

const surfaces = [
  {
    id: 'arch',
    src: arch,
    left: 0,
    top: CORRIDOR.vault,
    width: CORRIDOR.width,
    height: wallHeight,
    transform: `translateZ(${CORRIDOR.far}px)`,
  },
  {
    id: 'left-wall',
    src: leftWall,
    left: 0,
    top: CORRIDOR.vault,
    width: depth,
    height: wallHeight,
    transform: `translateZ(${CORRIDOR.near}px) rotateY(90deg)`,
  },
  {
    id: 'right-wall',
    src: rightWall,
    left: CORRIDOR.width,
    top: CORRIDOR.vault,
    width: depth,
    height: wallHeight,
    transform: `translateZ(${CORRIDOR.far}px) rotateY(-90deg)`,
  },
  {
    id: 'vault',
    src: vault,
    left: 0,
    top: CORRIDOR.vault,
    width: CORRIDOR.width,
    height: depth,
    transform: `translateZ(${CORRIDOR.near}px) rotateX(-90deg)`,
  },
  {
    id: 'floor',
    src: floor,
    left: 0,
    top: CORRIDOR.floor,
    width: CORRIDOR.width,
    height: depth,
    transform: `translateZ(${CORRIDOR.far}px) rotateX(90deg)`,
  },
]

function groupDepth(group: number, count: number) {
  return 165 + (group * 940) / Math.max(1, count - 1)
}

// Each alcove holds three portraits on one wall and two on the opposite wall.
function portraitPosition(index: number, groupCount: number) {
  const group = Math.floor(index / COMPACT_GUESTS_PER_GROUP)
  const slot = index % COMPACT_GUESTS_PER_GROUP
  const onLeft = slot < 3 === (group % 2 === 0)
  const width = slot < 3 ? 121 : 147
  return {
    x: onLeft ? 40 : CORRIDOR.width - 40,
    y: [423, 239, 607, 320, 542][slot],
    depth: groupDepth(group, groupCount) + (onLeft ? 0 : 38),
    width,
    angle: onLeft ? 65 : -65,
  }
}

function CorridorPortrait({
  guest,
  placement,
}: {
  guest: IntroPortrait
  placement: CSSProperties
}) {
  return (
    <li className="betrayals-opening-portrait" data-guest={guest.id} style={placement}>
      <div className="betrayals-opening-portrait__frame">
        <img className="betrayals-opening-portrait__frame-art" src={galleryFrame} alt="" />
        <div className="betrayals-opening-portrait__picture">
          <span aria-hidden="true">{Array.from(guest.name.trim())[0]?.toLocaleUpperCase()}</span>
          {guest.portrait && (
            <img
              src={guest.portrait}
              alt=""
              onError={(event) => {
                event.currentTarget.hidden = true
              }}
            />
          )}
        </div>
      </div>
      <span className="betrayals-opening-portrait__name">{guest.name}</span>
    </li>
  )
}

export default function BetrayalsCompactCorridor({
  cast,
  reducedMotion,
  welcome,
  stillGroup,
}: {
  cast: IntroPortrait[]
  reducedMotion: boolean
  welcome: boolean
  stillGroup: number
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const groupCount = Math.ceil(cast.length / COMPACT_GUESTS_PER_GROUP)

  useLayoutEffect(() => {
    const node = viewport.current
    if (!node || reducedMotion) return
    const fit = () => {
      const zoom = Math.max(node.clientWidth / CORRIDOR.width, node.clientHeight / CORRIDOR.height)
      node.style.setProperty('--betrayals-corridor-fit', String(zoom || 1))
    }

    fit()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    return () => observer.disconnect()
  }, [reducedMotion])

  if (reducedMotion) {
    const start = stillGroup * COMPACT_GUESTS_PER_GROUP
    return (
      <div className="betrayals-compact-corridor" data-scene="corridor" data-motion="off">
        <img
          className="betrayals-compact-corridor__backdrop"
          src={corridor}
          alt=""
          style={{ transform: `scale(${welcome ? 2 : 1 + stillGroup * 0.19})` }}
        />
        {!welcome && (
          <ul className="betrayals-compact-corridor__stills" aria-label="Featured season guests">
            {cast.slice(start, start + COMPACT_GUESTS_PER_GROUP).map((guest, slot) => {
              const { x, y } = portraitPosition(start + slot, groupCount)
              const onLeft = x < CORRIDOR.width / 2
              return (
                <CorridorPortrait
                  key={guest.id}
                  guest={guest}
                  placement={{
                    left: onLeft ? '23%' : '77%',
                    top: (y / CORRIDOR.height) * 100 + '%',
                    width: slot < 3 ? '17%' : '20%',
                    transform: `translate(-50%, -50%) perspective(500px) rotateY(${onLeft ? 16 : -16}deg)`,
                  }}
                />
              )
            })}
          </ul>
        )}
      </div>
    )
  }

  return (
    <div
      className="betrayals-compact-corridor"
      data-scene="corridor"
      data-motion="on"
      ref={viewport}
    >
      <img className="betrayals-compact-corridor__backdrop" src={corridor} alt="" />
      <div
        className="betrayals-compact-corridor__view"
        style={{
          width: CORRIDOR.width,
          height: CORRIDOR.height,
          perspective: CORRIDOR.focalLength,
          perspectiveOrigin: `50% ${CORRIDOR.horizon}px`,
        }}
      >
        <div className="betrayals-compact-corridor__world">
          {surfaces.map(({ id, src, ...placement }) => (
            <img
              key={id}
              className="betrayals-compact-corridor__plane"
              src={src}
              alt=""
              style={placement}
            />
          ))}
          <ul className="betrayals-compact-corridor__portraits" aria-label="Featured season guests">
            {cast.map((guest, index) => {
              const { x, y, depth, width, angle } = portraitPosition(index, groupCount)
              return (
                <CorridorPortrait
                  key={guest.id}
                  guest={guest}
                  placement={{
                    left: x - width / 2,
                    top: y - width * 0.66,
                    width,
                    transform: `translateZ(${-depth}px) rotateY(${angle}deg)`,
                  }}
                />
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}
