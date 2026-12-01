type Atmosphere = {
  warmth: number
  tension: number
  close?: boolean
  impact?: number
  wind?: number
}

const width = 540
const height = 960
const normalize = (value: number) => Math.max(0, Math.min(1, value))
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount

function smooth(amount: number) {
  return amount * amount * (3 - 2 * amount)
}

function noise(x: number, y: number) {
  const column = Math.floor(x)
  const row = Math.floor(y)
  const horizontal = smooth(x - column)
  const vertical = smooth(y - row)
  return mix(
    mix(lattice(column, row), lattice(column + 1, row), horizontal),
    mix(lattice(column, row + 1), lattice(column + 1, row + 1), horizontal),
    vertical
  )
}

function lattice(column: number, row: number) {
  const seed = Math.imul(column, 0x1f123bb5) ^ Math.imul(row, 0x05491333)
  const mixed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b)
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 0x100000000
}

let fogTexture: HTMLCanvasElement | undefined
export function forestFogTexture(document: Document) {
  if (fogTexture) return fogTexture
  const texture = document.createElement('canvas')
  texture.width = 192
  texture.height = 76
  const context = texture.getContext('2d')
  if (!context) return undefined
  const image = context.createImageData(texture.width, texture.height)

  for (let row = 0; row < texture.height; row++) {
    const v = row / (texture.height - 1)
    for (let column = 0; column < texture.width; column++) {
      const u = column / (texture.width - 1)
      const cloud = noise(u * 5 + 9, v * 3 + 6)
      const tendrils = noise(u * 12 + 2, v * 8 + 7)
      const grain = noise(u * 29 + 7, v * 20 + 8)
      const taper = Math.sin(u * Math.PI) * Math.pow(Math.sin(v * Math.PI), 2)
      const wisps = (cloud * 0.64 + tendrils * 0.26 + grain * 0.1) * taper
      const pixel = (row * texture.width + column) * 4
      image.data[pixel] = 152
      image.data[pixel + 1] = 176
      image.data[pixel + 2] = 188
      image.data[pixel + 3] = Math.round(wisps * 200)
    }
  }
  context.putImageData(image, 0, 0)
  fogTexture = texture
  return fogTexture
}

let branchTexture: HTMLCanvasElement | undefined
function forestBranchTexture(document: Document) {
  if (branchTexture) return branchTexture
  const texture = document.createElement('canvas')
  texture.width = 128
  texture.height = 256
  const context = texture.getContext('2d')
  if (!context) return undefined

  context.fillStyle = '#060c12'
  context.shadowColor = '#05090d'
  context.shadowBlur = 9
  context.beginPath()
  context.moveTo(0, 194)
  context.bezierCurveTo(34, 178, 74, 172, 121, 127)
  context.bezierCurveTo(94, 166, 57, 188, 0, 223)
  context.closePath()
  context.fill()

  context.lineCap = 'round'
  context.strokeStyle = '#070d14'
  context.lineWidth = 4.4
  context.beginPath()
  context.moveTo(73, 165)
  context.quadraticCurveTo(93, 168, 119, 157)
  context.moveTo(73, 165)
  context.quadraticCurveTo(66, 139, 89, 117)
  context.moveTo(45, 178)
  context.quadraticCurveTo(40, 146, 59, 111)
  context.moveTo(28, 193)
  context.quadraticCurveTo(63, 204, 85, 188)
  context.stroke()
  branchTexture = texture
  return branchTexture
}

function driftingFog(
  context: CanvasRenderingContext2D,
  texture: HTMLCanvasElement,
  time: number,
  wind: number,
  tension: number,
  impact: number
) {
  const float = Math.sin(time * 0.44)
  const swell = Math.sin(time * 0.72 + 1.4)
  context.save()
  context.globalCompositeOperation = 'screen'
  context.globalAlpha = 0.24 + 0.18 * tension
  context.drawImage(texture, -172 + float * 108 * wind, 453 + swell * 19, 808, 235)
  context.globalAlpha = 0.19 + 0.24 * tension + 0.21 * impact
  context.drawImage(texture, -234 + swell * 175 * wind, 683 - 83 * impact, 972, 273)
  context.restore()
}

function nearBranches(
  context: CanvasRenderingContext2D,
  texture: HTMLCanvasElement,
  time: number,
  wind: number,
  tension: number
) {
  const drift = (Math.sin(time * 0.62) * 10 + Math.sin(time * 1.19) * 4) * wind
  context.save()
  context.globalAlpha = 0.29 + tension * 0.15
  context.translate(-28 + drift, 333 + Math.sin(time * 0.63) * 15)
  context.rotate(-0.11 + drift * 0.002)
  context.drawImage(texture, 0, 0, 153, 488)
  context.restore()

  context.save()
  context.globalAlpha = 0.21 + tension * 0.15
  context.translate(width + 24 + drift * 1.55, 84)
  context.scale(-1, 1)
  context.rotate(0.19 + drift * 0.001)
  context.drawImage(texture, 0, 0, 171, 540)
  context.restore()
}

function passingEmbers(
  context: CanvasRenderingContext2D,
  time: number,
  warmth: number,
  impact: number,
  wind: number
) {
  const energy = normalize(warmth * 0.43 + impact * 0.42)
  if (energy < 0.02) return
  context.save()
  context.globalCompositeOperation = 'screen'
  context.lineCap = 'round'
  for (let index = 0; index < 9; index++) {
    const phase = (time * (0.29 + (index % 5) * 0.09) + index * 0.381966) % 1
    const lift = 150 + (index % 4) * 78
    const drift = 27 + (index % 6) * 24
    const source = 270 + Math.sin(index * 57.4) * (43 + impact * 70)
    const x = source + (Math.sin(phase * 5 + index) * 36 + phase * drift * wind) * phase
    const y = 736 - phase * lift - impact * phase * 86
    const sharpness = 1 + (index % 5) * 0.39
    const opacity = Math.sin(phase * Math.PI) ** 2 * energy * (0.45 + (index % 3) * 0.15)

    context.strokeStyle = 'rgba(255,132,73,' + opacity * 0.25 + ')'
    context.lineWidth = sharpness * 4
    context.beginPath()
    context.moveTo(x - wind * sharpness, y + sharpness * 3)
    context.lineTo(x, y)
    context.stroke()

    context.strokeStyle = 'rgba(255,202,133,' + opacity + ')'
    context.lineWidth = sharpness
    context.stroke()
  }
  context.restore()
}

function forestLight(
  context: CanvasRenderingContext2D,
  time: number,
  warmth: number,
  tension: number,
  impact: number
) {
  const flicker = 0.54 + Math.sin(time * 3.2) * 0.11 + Math.sin(time * 6.7) * 0.045
  const intensity = warmth * (0.072 + flicker * 0.075) + impact * 0.23
  const amber = normalize(warmth * 2.25)
  const tint = [mix(152, 238, amber), mix(176, 141, amber), mix(201, 88, amber)]
    .map(Math.round)
    .join(',')
  context.save()
  if (intensity > 0.01) {
    context.globalCompositeOperation = 'screen'
    context.translate(270 + Math.sin(time * 1.4) * 39, 770 - 155 * impact)
    context.scale(297 + 175 * impact, 390 + 90 * impact)
    const light = context.createRadialGradient(0, 0, 0, 0, 0, 1)
    light.addColorStop(0, 'rgba(' + tint + ',' + intensity + ')')
    light.addColorStop(0.56, 'rgba(' + tint + ',' + intensity * 0.21 + ')')
    light.addColorStop(1, 'rgba(' + tint + ',0)')
    context.fillStyle = light
    context.fillRect(-1, -1, 2, 2)
  }
  context.restore()

  const shade = context.createRadialGradient(270, 410, 185, 270, 490, 593)
  shade.addColorStop(0, 'transparent')
  shade.addColorStop(1, 'rgba(3,7,13,' + (0.28 + tension * 0.21) + ')')
  context.save()
  context.fillStyle = shade
  context.fillRect(0, 0, width, height)
  context.restore()
}

/** Paint foreground depth and light after restoring the shot camera transform. */
export function drawForestAtmosphere(
  context: CanvasRenderingContext2D,
  time: number,
  { warmth, tension, impact = 0, wind = 1, close = false }: Atmosphere
) {
  const document = context.canvas.ownerDocument
  const fog = forestFogTexture(document)
  const branches = close ? undefined : forestBranchTexture(document)
  const heat = normalize(warmth)
  const pressure = normalize(tension)
  const flare = normalize(impact)
  if (fog && !close) driftingFog(context, fog, time, wind, pressure, flare)
  forestLight(context, time, heat, pressure, flare)
  if (branches) nearBranches(context, branches, time, wind, pressure)
  passingEmbers(context, time, heat, flare, wind)
}
