import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Img } from 'remotion'
import { introDust, introRain } from './betrayalsIntroAtmosphere'
import {
  portraitAspectRatio,
  portraitFractureFrame,
  roomPortraits,
  type GlassPattern,
  type PortraitFractureCue,
} from './betrayalsIntroHaunting'
import { paintWallShadow } from './betrayalsWallShadowPaint'
import {
  drawIntroCover,
  drawIntroPortrait,
  introPortraitFrameMargin,
  introPortraitWindow,
} from './betrayalsLiveIntroPortrait'
import { tears } from './betrayalsPortraitFractureMotion'
import {
  SEASON_INTRO_HEIGHT,
  SEASON_INTRO_WIDTH,
  type IntroPortrait,
  type TourShot,
} from './betrayalsSeasonIntroTiming'

const width = SEASON_INTRO_WIDTH
const height = SEASON_INTRO_HEIGHT
// Composite the moving artwork at phone resolution to limit the cost of each frame.
const scale = 0.5
const liveWidth = width * scale
const liveHeight = height * scale

function buffer(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width)
  canvas.height = Math.ceil(height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Season intro canvas is unavailable')
  return ctx
}

function ovalLight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  stops: readonly (readonly [number, string])[]
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(rx, ry)
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  stops.forEach(([at, color]) => gradient.addColorStop(at, color))
  ctx.fillStyle = gradient
  ctx.fillRect(-x / rx, -y / ry, liveWidth / rx, liveHeight / ry)
  ctx.restore()
}

let lighting: { warm: HTMLCanvasElement; vignette: HTMLCanvasElement } | undefined

function paintLighting(ctx: CanvasRenderingContext2D, glow: number) {
  if (!lighting) {
    // Rasterize the full-screen gradients once. WebKit otherwise blends and rasterizes
    // both of these CSS layers again while the camera and shadows are moving.
    const warm = buffer(liveWidth, liveHeight)
    ovalLight(warm, liveWidth * 0.12, liveHeight * 0.71, liveWidth * 0.38, liveHeight * 0.3, [
      [0, '#ba69201e'],
      [1, '#ba692000'],
    ])
    ovalLight(warm, liveWidth * 0.91, liveHeight * 0.2, liveWidth * 0.4, liveHeight * 0.35, [
      [0, '#c07b2b23'],
      [1, '#c07b2b00'],
    ])
    const vignette = buffer(liveWidth, liveHeight)
    const edge = vignette.createLinearGradient(0, liveHeight, 0, 0)
    edge.addColorStop(0, '#08050755')
    edge.addColorStop(0.24, '#08050700')
    edge.addColorStop(0.84, '#09060b00')
    edge.addColorStop(1, '#09060b36')
    vignette.fillStyle = edge
    vignette.fillRect(0, 0, liveWidth, liveHeight)
    ovalLight(vignette, liveWidth * 0.51, liveHeight * 0.45, liveWidth * 0.72, liveHeight * 0.77, [
      [0.29, '#07071000'],
      [1, '#070710b3'],
    ])
    lighting = { warm: warm.canvas, vignette: vignette.canvas }
  }
  ctx.globalAlpha = glow
  ctx.drawImage(lighting.warm, 0, 0, width, height)
  ctx.globalAlpha = 1
  ctx.drawImage(lighting.vignette, 0, 0, width, height)
}

function gradedArt(
  image: HTMLImageElement,
  width: number,
  height: number,
  filter: string,
  verticalPosition?: number
) {
  const ctx = buffer(width, height)
  const supportsFilter = typeof ctx.filter === 'string'
  if (supportsFilter) ctx.filter = filter
  if (verticalPosition === undefined) ctx.drawImage(image, 0, 0, width, height)
  else drawIntroCover(ctx, image, width, height, verticalPosition)
  if (!supportsFilter) {
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = '#21120922'
    ctx.fillRect(0, 0, width, height)
  }
  return ctx.canvas
}

function prepareFrameArt(image: HTMLImageElement, chapel: boolean) {
  const width = 112
  const height = 140
  const padX = width * introPortraitFrameMargin
  const padY = height * introPortraitFrameMargin
  const art = gradedArt(
    image,
    width,
    height,
    chapel ? 'saturate(0.45) brightness(0.72)' : 'brightness(0.82) saturate(0.75)'
  )
  const ctx = buffer(width + padX * 2, height + padY * 2)
  ctx.shadowColor = '#050203a6'
  ctx.shadowBlur = 7
  ctx.shadowOffsetX = 3
  ctx.shadowOffsetY = 5
  ctx.drawImage(art, padX, padY)
  return ctx.canvas
}

async function decode(src?: string) {
  if (!src) return undefined
  const image = new Image()
  image.src = src
  try {
    await image.decode()
    return image
  } catch {
    // The room can still play when an individual guest image or overlay is absent.
    return undefined
  }
}

function paintAtmosphere(ctx: CanvasRenderingContext2D, frame: number, outside: boolean) {
  if (outside) {
    ctx.strokeStyle = '#bdcfde'
    ctx.lineWidth = 2
    for (const drop of introRain) {
      const y = ((drop.y + frame * drop.speed) % 2240) - 120
      const x = drop.x - y * 0.065
      ctx.globalAlpha = drop.opacity
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - drop.height * 0.14, y + drop.height)
      ctx.stroke()
    }
  } else {
    ctx.fillStyle = '#edc88d'
    introDust.forEach((mote, index) => {
      ctx.globalAlpha = mote.opacity * (0.65 + Math.sin(frame * 0.05 + index) * 0.35)
      ctx.fillRect(
        mote.x + Math.sin(frame * 0.033 + index) * 16,
        mote.y - frame * (0.28 + (index % 3) * 0.16),
        3,
        3
      )
    })
  }
  ctx.globalAlpha = 1
}

type LiveShotProps = {
  assetBase: string
  shot: TourShot
  frame: number
  cast: IntroPortrait[]
  cues: PortraitFractureCue[]
  short: boolean
  camera: readonly [x: number, y: number, zoom: number]
  shadow: number
  lightLoss: number
  glow: number
  onSceneError?: () => void
}

export function BetrayalsLiveIntroShot({
  assetBase,
  shot,
  frame,
  cast,
  cues,
  short,
  camera,
  shadow,
  lightLoss,
  glow,
  onSceneError,
}: LiveShotProps) {
  const { plate, room } = shot
  const [x, y, zoom] = camera
  const canvas = useRef<HTMLCanvasElement>(null)
  const shadowBuffer = useRef<CanvasRenderingContext2D>(null)
  const [backdrop, setBackdrop] = useState<HTMLCanvasElement>()
  const [frameArt, setFrameArt] = useState<HTMLCanvasElement>()
  const [faces, setFaces] = useState<Record<string, HTMLCanvasElement>>({})
  const [glassArt, setGlassArt] = useState<Partial<Record<GlassPattern, HTMLImageElement>>>({})
  const slots = room === undefined ? undefined : roomPortraits[room]

  useEffect(() => {
    if (!slots) return
    let mounted = true
    function load(src: string | undefined, prepare: (image: HTMLImageElement) => void) {
      void decode(src)
        .then((image) => {
          if (mounted && image) prepare(image)
        })
        .catch(() => {
          if (mounted) onSceneError?.()
        })
    }

    // Prepare each image when it arrives so a slow request can't hide the other portraits.
    load(assetBase + 'frame.webp', (image) => {
      setFrameArt(prepareFrameArt(image, plate === 'chapel'))
    })
    cast.forEach(({ id, portrait }, index) => {
      load(portrait, (image) => {
        const slotWidth = slots[index][2]
        const face = gradedArt(
          image,
          slotWidth * scale * introPortraitWindow.width,
          (slotWidth / portraitAspectRatio) * scale * introPortraitWindow.height,
          'saturate(0.7) sepia(0.19) contrast(0.98)',
          0.25
        )
        setFaces((current) => ({ ...current, [id]: face }))
      })
    })
    for (const { glass } of cues) {
      load(assetBase + 'glass-' + glass + '.webp', (image) => {
        setGlassArt((current) => ({ ...current, [glass]: image }))
      })
    }
    return () => {
      mounted = false
    }
  }, [assetBase, cast, cues, onSceneError, plate, slots])

  useLayoutEffect(() => {
    if (!backdrop) return
    const ctx = canvas.current?.getContext('2d', { alpha: false })
    if (!ctx) {
      onSceneError?.()
      return
    }
    const pivotY =
      height *
      (room !== undefined ? 0.42 : plate === 'approach' ? 0.52 : plate === 'passage' ? 0.53 : 0.5)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.fillStyle = '#090605'
    ctx.fillRect(0, 0, width, height)
    ctx.save()
    ctx.translate(x + width / 2, y + pivotY)
    ctx.scale(zoom, zoom)
    ctx.translate(-width / 2, -pivotY)
    ctx.drawImage(backdrop, 0, 0, width, height)

    if (room !== undefined && shadow > 0) {
      const dark = (shadowBuffer.current ??= buffer(liveWidth, liveHeight))
      dark.setTransform(scale, 0, 0, scale, 0, 0)
      dark.clearRect(0, 0, width, height)
      paintWallShadow(dark, room, cues, shadow, 0)
      ctx.globalCompositeOperation = 'multiply'
      ctx.drawImage(dark.canvas, 0, 0, width, height)
      ctx.globalCompositeOperation = 'source-over'
    }

    slots?.forEach((slot, index) => {
      const guest = cast[index]
      if (!guest) return
      const cue = cues.find(({ slot: target }) => index === target)
      const age = cue ? (frame - portraitFractureFrame(shot, cue, short)) * (short ? 1.7 : 1) : -1
      drawIntroPortrait(ctx, slot, frameArt, faces[guest.id], cue && glassArt[cue.glass], cue, age)
    })
    if (lightLoss > 0) {
      ctx.fillStyle = '#000'
      ctx.globalAlpha = lightLoss
      ctx.fillRect(0, 0, width, height)
      ctx.globalAlpha = 1
    }
    ctx.restore()
    paintAtmosphere(ctx, frame, plate === 'approach')
    paintLighting(ctx, glow)
  }, [
    backdrop,
    cast,
    cues,
    faces,
    frame,
    frameArt,
    glassArt,
    glow,
    lightLoss,
    onSceneError,
    plate,
    room,
    shadow,
    short,
    shot,
    slots,
    x,
    y,
    zoom,
  ])

  const shattering = cues.some((cue) => {
    const tear = cue.kind === 'shatter' ? tears[cue.glass] : undefined
    if (!tear) return false
    const age = (frame - portraitFractureFrame(shot, cue, short)) * (short ? 1.7 : 1)
    return age >= tear.at && age <= tear.at + 33
  })

  return (
    <>
      <Img
        src={assetBase + plate + '.webp'}
        alt=""
        style={{ display: 'none' }}
        pauseWhenLoading
        onError={onSceneError}
        onLoad={({ currentTarget }) => {
          try {
            setBackdrop(
              gradedArt(
                currentTarget,
                liveWidth,
                liveHeight,
                'saturate(0.87) brightness(0.84) contrast(1.075)',
                0.5
              )
            )
          } catch {
            onSceneError?.()
          }
        }}
      />
      <canvas
        ref={canvas}
        className="betrayals-intro-live-shot"
        width={liveWidth}
        height={liveHeight}
        data-shadow={shadow > 0 || undefined}
        data-shattering={shattering || undefined}
        aria-hidden="true"
      />
    </>
  )
}
