import { interpolate } from 'remotion'
import {
  portraitAspectRatio,
  type PortraitFractureCue,
  type PortraitSlot,
} from './betrayalsIntroHaunting'
import { contact, debris, portraitFrameMotion, type Point } from './betrayalsPortraitFractureMotion'

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const radians = Math.PI / 180

export function drawIntroCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
  verticalPosition = 0.5
) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
  const cropWidth = width / scale
  const cropHeight = height / scale
  ctx.drawImage(
    image,
    (image.naturalWidth - cropWidth) / 2,
    (image.naturalHeight - cropHeight) * verticalPosition,
    cropWidth,
    cropHeight,
    0,
    0,
    width,
    height
  )
}

function clipFragment(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  width: number,
  height: number,
  mirrored: boolean
) {
  ctx.beginPath()
  points.forEach(([x, y], index) => {
    const px = ((mirrored ? 100 - x : x) * width) / 100
    const py = (y * height) / 100
    if (index === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  })
  ctx.closePath()
  ctx.clip()
}

export const introPortraitFrameMargin = 0.1
export const introPortraitWindow = { left: 0.104, top: 0.077, width: 0.794, height: 0.846 }

export function drawIntroPortrait(
  ctx: CanvasRenderingContext2D,
  [left, top, width]: PortraitSlot,
  frameArt: HTMLCanvasElement | undefined,
  photo: HTMLCanvasElement | undefined,
  glass: HTMLImageElement | undefined,
  cue: PortraitFractureCue | undefined,
  age: number
) {
  const height = width / portraitAspectRatio
  const { contactShade, frameX, frameY, rotation, shattered, tear } = portraitFrameMotion(cue, age)
  const pivotY = cue?.hangingPosition || shattered ? height * 0.03 : height / 2
  ctx.save()
  ctx.translate(left + frameX + width / 2, top + frameY + pivotY)
  ctx.rotate(rotation * radians)
  ctx.translate(-width / 2, -pivotY)
  if (frameArt) {
    const padX = width * introPortraitFrameMargin
    const padY = height * introPortraitFrameMargin
    ctx.drawImage(frameArt, -padX, -padY, width + padX * 2, height + padY * 2)
  }

  ctx.translate(width * introPortraitWindow.left, height * introPortraitWindow.top)
  const photoWidth = width * introPortraitWindow.width
  const photoHeight = height * introPortraitWindow.height
  ctx.fillStyle = shattered ? '#1d110e' : '#34231b'
  ctx.fillRect(0, 0, photoWidth, photoHeight)
  if (photo) {
    ctx.save()
    if (tear && shattered) {
      clipFragment(ctx, tear.remaining, photoWidth, photoHeight, Boolean(cue?.mirrored))
    }
    ctx.drawImage(photo, 0, 0, photoWidth, photoHeight)
    ctx.restore()
  }

  if (cue && contactShade > 0) {
    const [side, entry] = cue.touch
    const x = side * photoWidth
    const y = entry * photoHeight
    const shade = ctx.createRadialGradient(x, y, 0, x, y, photoHeight * 0.67)
    shade.addColorStop(0, '#030205')
    shade.addColorStop(1, '#03020500')
    ctx.globalAlpha = contactShade
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, photoWidth, photoHeight)
    ctx.globalAlpha = 1
  }

  if (cue && age > 0) {
    const mirrored = Boolean(cue.mirrored)
    const direction = mirrored ? -1 : 1
    const [contactX, contactY] = contact[cue.glass]
    const x = ((mirrored ? 100 - contactX : contactX) * photoWidth) / 100
    const y = (contactY * photoHeight) / 100
    if (glass) {
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha = interpolate(age, [0, 1.5, 7, 26], [0, 1, 0.98, 0.81], clamp)
      if (mirrored) {
        ctx.translate(photoWidth, 0)
        ctx.scale(-1, 1)
      }
      ctx.drawImage(glass, 0, 0, photoWidth, photoHeight)
      ctx.restore()
    }

    const scatterAt = tear?.at ?? 2
    if (age >= scatterAt && age <= scatterAt + 33) {
      for (const {
        points,
        delay,
        travel: [dx, lift, spin],
      } of tear?.chips.slice(0, 2) ?? []) {
        const flight = interpolate(age - scatterAt - delay, [0, 27], [0, 1], clamp)
        if (flight === 1) continue
        ctx.save()
        ctx.translate(x + direction * dx * flight, y + lift * flight + 98 * flight * flight)
        ctx.rotate(direction * spin * flight * radians)
        ctx.scale(1 - flight * 0.22, 1 - flight * 0.22)
        ctx.translate(-x, -y)
        clipFragment(ctx, points, photoWidth, photoHeight, mirrored)
        ctx.globalAlpha = interpolate(flight, [0, 0.49, 1], [1, 0.96, 0], clamp)
        ctx.fillStyle = '#493322'
        ctx.fillRect(0, 0, photoWidth, photoHeight)
        if (photo) ctx.drawImage(photo, 0, 0, photoWidth, photoHeight)
        ctx.fillStyle = '#dfc7a333'
        ctx.fillRect(0, 0, photoWidth, photoHeight)
        ctx.restore()
      }

      for (const { angle, delay, distance, size, twist } of debris.slice(0, tear ? 5 : 3)) {
        const flight = interpolate(age - scatterAt, [delay, delay + 26], [0, 1], clamp)
        if (flight === 0 || flight === 1) continue
        const range = distance * (tear ? 1 : 0.44)
        ctx.save()
        ctx.translate(
          x + direction * Math.cos(angle) * range * flight,
          y + Math.sin(angle) * range * flight * 0.8 + 160 * flight * flight
        )
        ctx.rotate(twist * flight * radians)
        ctx.globalAlpha = interpolate(flight, [0, 0.08, 0.3, 1], [0, 0.78, 0.48, 0], clamp)
        ctx.fillStyle = '#edcca5'
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(size, size * 0.65)
        ctx.lineTo(size * 0.27, size * 2.1)
        ctx.fill()
        ctx.restore()
      }
    }
  }
  ctx.restore()
}
