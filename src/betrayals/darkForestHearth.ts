import { forestFogTexture } from './darkForestAtmosphere'

type Point = { x: number; y: number }

const flameFrameWidth = 192
const flameFrameHeight = 176
const flameFrames = 48
const flameColumns = 8
const flameBase = 167 / flameFrameHeight
const flameSurfaces = new WeakMap<Document, CanvasRenderingContext2D>()

const clamp = (value: number) => Math.max(0, Math.min(1, value))

function flameSurface(document: Document) {
  const existing = flameSurfaces.get(document)
  if (existing) return existing
  const canvas = document.createElement('canvas')
  canvas.width = flameFrameWidth
  canvas.height = flameFrameHeight
  const surface = canvas.getContext('2d')
  if (surface) flameSurfaces.set(document, surface)
  return surface
}

function flameExposure(atlas: HTMLImageElement, document: Document, time: number) {
  const surface = flameSurface(document)
  if (!surface) return undefined

  const exposure = time * 15.5
  const frame = Math.floor(exposure)
  const phase = exposure - frame
  const previous = (1 - phase) ** 2 / 2
  const next = phase ** 2 / 2
  const weights = [previous, 1 - previous - next, next]

  surface.clearRect(0, 0, flameFrameWidth, flameFrameHeight)
  // Accumulate the three weighted exposures on transparency before compositing once.
  surface.globalCompositeOperation = 'lighter'
  surface.filter = 'saturate(0.82) brightness(0.94)'
  for (const [offset, weight] of weights.entries()) {
    const slot = (frame + offset - 1 + flameFrames) % flameFrames
    surface.globalAlpha = weight
    surface.drawImage(
      atlas,
      (slot % flameColumns) * flameFrameWidth,
      Math.floor(slot / flameColumns) * flameFrameHeight,
      flameFrameWidth,
      flameFrameHeight,
      0,
      0,
      flameFrameWidth,
      flameFrameHeight
    )
  }
  return surface.canvas
}

function glow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  tint: string,
  opacity: number
) {
  context.save()
  context.translate(x, y)
  context.scale(width, height)
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1)
  gradient.addColorStop(0, 'rgba(' + tint + ',' + clamp(opacity) + ')')
  gradient.addColorStop(1, 'rgba(' + tint + ',0)')
  context.fillStyle = gradient
  context.fillRect(-1, -1, 2, 2)
  context.restore()
}

function firelight(
  context: CanvasRenderingContext2D,
  origin: Point,
  time: number,
  heat: number,
  scale: number
) {
  const pulse = 0.88 + Math.sin(time * 3.2) * 0.038 + Math.sin(time * 6.7) * 0.016
  const flicker = clamp(heat * pulse)
  const radiance = Math.pow(flicker, 1.65)
  context.save()
  context.globalCompositeOperation = 'screen'
  glow(context, origin.x, origin.y - 6 * scale, 48 * scale, 15 * scale, '214,82,28', flicker * 0.27)
  glow(
    context,
    origin.x,
    origin.y - 24 * scale,
    94 * scale,
    89 * scale,
    '217,90,41',
    radiance * 0.14
  )

  glow(
    context,
    origin.x,
    origin.y + 11 * scale,
    102 * scale,
    31 * scale,
    '201,115,56',
    radiance * 0.23
  )
  glow(
    context,
    origin.x - 7 * scale,
    origin.y + 67 * scale,
    48 * scale,
    89 * scale,
    '200,115,56',
    radiance * 0.19
  )
  context.restore()
}

function drawEmbers(
  context: CanvasRenderingContext2D,
  origin: Point,
  time: number,
  heat: number,
  scale: number
) {
  const lift = Math.min(heat, 1.55)
  context.save()
  context.globalCompositeOperation = 'screen'
  for (let index = 0; index < 12; index++) {
    const phase = (time * (0.54 + (index % 7) * 0.06) + index * 0.38197) % 1
    const life = Math.sin(phase * Math.PI) ** 2
    const fade = Math.pow(1 - phase, 1.5)
    const opacity = clamp(lift * 0.67) * life * fade
    const start = Math.sin(index * 47.85) * (29 - (index % 3) * 5)
    const drift = Math.sin(phase * 3.4 + index * 4.4) * phase * (21 + 10 * lift)
    const x = origin.x + (start + drift + phase * phase * 21) * scale
    const y = origin.y - (11 + phase * (56 + (index % 5) * 13) * lift) * scale
    const width = (0.48 + (index % 5) * 0.12) * scale
    const length = width * (0.68 + 0.5 * phase * lift)
    context.strokeStyle = 'rgba(255,' + (139 + (index % 7) * 13) + ',68,' + opacity + ')'
    context.lineWidth = width
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x - drift * 0.021, y + length)
    context.stroke()
  }
  context.restore()
}

export function drawForestSteam(
  context: CanvasRenderingContext2D,
  origin: Point,
  time: number,
  scale: number,
  steam: number
) {
  const moisture = clamp(steam)
  const smoke = forestFogTexture(context.canvas.ownerDocument)
  if (!smoke) return
  context.save()
  const opacity = context.globalAlpha
  for (let index = 0; index < 8; index++) {
    const phase = (time * (0.39 + (index % 3) * 0.026) + index / 8) % 1
    const rise = phase * (115 + moisture * 72)
    const density = Math.sin(phase * Math.PI) ** 2 * (0.11 + moisture * 0.48)
    const breeze = (7 + phase * 26) * Math.sin(phase * 4.6 + index * 2.9 + time * 0.54)
    const x = origin.x + (breeze + rise * 0.17) * scale
    const y = origin.y - (15 + rise) * scale
    const width = (25 + phase * (55 + moisture * 53)) * scale
    const height = (17 + phase * (64 + moisture * 25)) * scale
    context.save()
    context.translate(x, y)
    context.rotate(phase * 0.44 + Math.sin(index * 4) * 0.27)
    context.globalAlpha = opacity * density
    context.drawImage(smoke, -width / 2, -height / 2, width, height)
    context.restore()
  }
  context.restore()
}

/** A seated flame animation. Heat, reflections and the steam outlive individual tongues of flame. */
export function drawForestHearth(
  context: CanvasRenderingContext2D,
  atlas: HTMLImageElement | undefined,
  origin: Point,
  time: number,
  heat: number,
  scale: number,
  steam: number
) {
  if (heat > 0.02) {
    firelight(context, origin, time, heat, scale)
    const flame = atlas && flameExposure(atlas, context.canvas.ownerDocument, time)
    if (flame) {
      const size = Math.min(heat, 1.85)
      const width = (51 + 94 * Math.sqrt(size)) * scale
      const breathing = 1 + Math.sin(time * 3.2) * 0.018 + Math.sin(time * 6.7) * 0.01
      const height = (12 + 105 * size + 22 * Math.max(0, size - 1)) * breathing * scale
      context.save()
      context.globalAlpha *= clamp(heat * 1.85)
      context.drawImage(flame, origin.x - width / 2, origin.y - height * flameBase, width, height)
      context.restore()
    }
    drawEmbers(context, origin, time, heat, scale)
  }
  drawForestSteam(context, origin, time, scale, steam)
}
