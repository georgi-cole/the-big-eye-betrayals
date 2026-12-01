import { FOREST_HEIGHT as height, FOREST_WIDTH as width } from './darkForestCamera'
import { forestFogTexture } from './darkForestAtmosphere'
import { ForestFilmCanvas } from './ForestFilmCanvas'
import {
  forestExileWalk,
  forestPlates,
  type FinaleFilmImages,
  type ForestMember,
  type ForestWalkAtlas,
} from './finaleFilmMedia'

export const FOREST_EXILE_MS = 4900

const pathDepth = 445
const fadeDuration = 1060
const blackAt = FOREST_EXILE_MS - 150
const startFade = blackAt - fadeDuration

function moonlight(atlas: HTMLImageElement) {
  const grade = document.createElement('canvas')
  grade.width = atlas.naturalWidth
  grade.height = atlas.naturalHeight
  const context = grade.getContext('2d')
  if (!context) return atlas
  context.drawImage(atlas, 0, 0)
  context.globalCompositeOperation = 'source-atop'
  context.fillStyle = '#11202e96'
  context.fillRect(0, 0, grade.width, grade.height)
  return grade
}

function trackPath(context: CanvasRenderingContext2D, elapsed: number, progress: number) {
  const settle = progress * progress * (3 - 2 * progress)
  const zoom = 1.25 - 0.21 * settle
  const sway = Math.sin(elapsed / 840) * 2.8
  // The camera backs away and looks up the path while the walker heads toward its vanishing point.
  const x = 289 - 28 * settle + sway * settle
  const y = 526 - 57 * settle + Math.sin(elapsed / 380) * 1.6 * settle
  const halfWidth = width / (2 * zoom)
  const halfHeight = height / (2 * zoom)
  const centerX = Math.max(halfWidth, Math.min(width - halfWidth, x))
  const centerY = Math.max(halfHeight, Math.min(height - halfHeight, y))
  context.translate(width / 2 - centerX * zoom, height / 2 - centerY * zoom)
  context.scale(zoom, zoom)
}

function drawFootShadow(context: CanvasRenderingContext2D, x: number, y: number, distance: number) {
  context.save()
  context.translate(x - 3 * distance, y)
  context.scale(1, 0.22)
  const radius = 48 * distance
  const shadow = context.createRadialGradient(0, 0, 0, 0, 0, radius)
  shadow.addColorStop(0, 'rgba(2,6,9,0.82)')
  shadow.addColorStop(1, 'rgba(2,6,9,0)')
  context.fillStyle = shadow
  context.fillRect(-radius, -radius, radius * 2, radius * 2)
  context.restore()
}

function drawWalk(
  context: CanvasRenderingContext2D,
  atlas: CanvasImageSource,
  walk: ForestWalkAtlas,
  elapsed: number,
  progress: number
) {
  const perspective = 1 / (1 + 1.7 * progress)
  // Evaluate apparent height and feet from the same point on the path.
  const ground = pathDepth + 307 * perspective
  const center = 269 + 32 * perspective - 13 * progress
  const actorHeight = 370 * perspective
  const actorWidth = (actorHeight * walk.frameWidth) / walk.height
  const step = Math.floor(elapsed / walk.frameMs) % walk.frames

  drawFootShadow(context, center, ground, perspective)
  context.drawImage(
    atlas,
    step * walk.frameWidth,
    0,
    walk.frameWidth,
    walk.height,
    center - actorWidth / 2,
    ground - actorHeight * 0.955,
    actorWidth,
    actorHeight
  )
}

export function DarkForestExile({
  guest,
  images,
}: {
  guest: ForestMember
  images: FinaleFilmImages
}) {
  return (
    <ForestFilmCanvas
      images={images}
      sceneKey={guest.id}
      createScene={() => {
        const background = images.get(forestPlates.exile)
        const walk = forestExileWalk(guest)
        const actor = images.get(walk.src)
        const graded = actor?.naturalWidth ? moonlight(actor) : undefined
        const fog = forestFogTexture(document)

        return {
          draw(context, _now, elapsed) {
            if (elapsed >= blackAt) {
              context.fillStyle = '#000'
              context.fillRect(0, 0, width, height)
              return
            }
            const progress = elapsed / blackAt
            context.fillStyle = '#080e15'
            context.fillRect(0, 0, width, height)
            context.save()
            trackPath(context, elapsed, progress)
            if (background) context.drawImage(background, 0, 0, width, height)
            if (fog) {
              context.globalAlpha = 0.28
              context.drawImage(fog, 89 + progress * 62, 341 - progress * 25, 319, 138)
              context.globalAlpha = 1
            }
            if (graded) drawWalk(context, graded, walk, elapsed, progress)
            context.restore()

            if (fog) {
              context.save()
              context.globalAlpha = 0.22 + progress * 0.28
              context.drawImage(fog, -143 + progress * 191, 500 - progress * 64, 514, 136)
              context.restore()
            }
            if (elapsed > startFade) {
              const fade = (elapsed - startFade) / fadeDuration
              context.fillStyle = 'rgba(0,0,0,' + fade * fade * (3 - 2 * fade) + ')'
              context.fillRect(0, 0, width, height)
            }
          },
        }
      }}
    />
  )
}
