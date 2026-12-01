type Point = { x: number; y: number }

const settle = (value: number) => {
  const progress = Math.max(0, Math.min(1, value))
  return progress * progress * (3 - 2 * progress)
}

export const FOREST_POUR_IMPACT_MS = 240
export const FOREST_POUR_CUT_MS = 950

const wrist = { x: 393, y: 733 }
const rim = { x: 197, y: 367 }
const glassScale = 0.82

function gobletPose(age: number, time: number) {
  const lift = settle((age + 485) / 490)
  const lower = settle((age - 620) / 480)
  const tilt = lift * (1 - lower)
  const angle = -0.07 - tilt * 0.72
  const x = 485 + 112 * tilt + Math.sin(time * 2.4) * 2
  const y = 1040 - 359 * tilt + Math.cos(time * 2) * 2
  const dx = (rim.x - wrist.x) * glassScale
  const dy = (rim.y - wrist.y) * glassScale
  return {
    x,
    y,
    angle,
    lip: {
      x: x + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: y + dx * Math.sin(angle) + dy * Math.cos(angle),
    },
  }
}

function release(age: number) {
  return settle(age / 95) * (1 - settle((age - 420) / 245))
}

function fall(lip: Point, seconds: number) {
  return {
    x: lip.x - 35 * seconds,
    y: lip.y + (70 + 1510 * seconds) * seconds,
  }
}

function drawLiquid(
  context: CanvasRenderingContext2D,
  age: number,
  time: number,
  sceneryWidth: number,
  ground: number,
  fuel: boolean
) {
  if (age <= 0 || age > FOREST_POUR_CUT_MS) return
  context.save()
  context.beginPath()
  context.rect(0, 0, sceneryWidth, ground)
  context.clip()
  const opacity = context.globalAlpha
  const light = context.createLinearGradient(0, ground - 128, 0, ground)
  light.addColorStop(0, '#d7eaf0')
  light.addColorStop(0.74, fuel ? '#e5c4a2' : '#bdced3')
  light.addColorStop(1, '#e6a668')
  context.fillStyle = light
  context.strokeStyle = light
  context.lineCap = 'round'

  // Sample the position of the moving lip at emission time. Liquid already in the air keeps falling.
  for (let index = 0; index < 26; index++) {
    const seconds = index * 0.012
    const emitted = age - seconds * 1000
    const amount = release(emitted)
    if (amount < 0.025) continue
    const lip = gobletPose(emitted, time - seconds).lip
    const start = fall(lip, seconds)
    if (start.y >= ground + 5) continue
    const end = fall(lip, seconds + 0.016)
    const breakup = settle((seconds - 0.085) / 0.21)
    const turbulence = Math.sin(emitted * 0.027 + index * 0.52)
    const width = (4.4 - 2.65 * breakup) * amount * (0.83 + turbulence * 0.17)
    const shift = turbulence * breakup * 2.2
    context.globalAlpha = opacity * amount * (0.22 + (0.17 * (1 + turbulence)) / 2)
    context.lineWidth = Math.max(0.32, width)
    context.beginPath()
    context.moveTo(start.x + shift, start.y)
    context.lineTo(end.x + shift * 1.08, end.y)
    context.stroke()

    if (index % 2 === 0 || turbulence > 0.55) {
      context.globalAlpha = opacity * amount * (0.31 + 0.18 * turbulence)
      context.lineWidth = Math.max(0.35, width * 0.17)
      context.beginPath()
      context.moveTo(start.x + shift + width * 0.31, start.y)
      context.lineTo(end.x + shift + width * 0.31, start.y + (end.y - start.y) * 0.68)
      context.stroke()
    }
  }

  const lastParcel = Math.floor(Math.min(age, 680) / 26)
  for (let parcel = Math.max(0, lastParcel - 13); parcel <= lastParcel; parcel++) {
    const emitted = parcel * 26
    const seconds = (age - emitted) / 1000
    if (seconds < 0.032 || seconds > 0.34) continue
    const lip = gobletPose(emitted, time - seconds).lip
    const point = fall(lip, seconds)
    const amount = release(emitted)
    const drift = Math.sin(parcel * 24.7) * (8 + seconds * 62)
    const radius = 0.35 + (parcel % 4) * 0.24
    context.globalAlpha = opacity * amount * (0.35 + (parcel % 3) * 0.16)
    context.beginPath()
    context.ellipse(
      point.x + drift * seconds,
      point.y + Math.sin(parcel * 7.5) * 12 * seconds,
      radius,
      radius * (1 + seconds * 6),
      -0.07,
      0,
      Math.PI * 2
    )
    context.fill()
  }
  context.restore()
}

export function drawForestPour(
  context: CanvasRenderingContext2D,
  goblet: HTMLImageElement,
  sceneryWidth: number,
  ground: number,
  age: number,
  time: number,
  fuel: boolean,
  side: number
) {
  const pose = gobletPose(age, time)
  context.save()
  if (side < 0) {
    context.translate(sceneryWidth, 0)
    context.scale(-1, 1)
  }
  drawLiquid(context, age, time, sceneryWidth, ground, fuel)
  context.translate(pose.x, pose.y)
  context.rotate(pose.angle)
  context.scale(glassScale, glassScale)
  context.drawImage(goblet, -wrist.x, -wrist.y, 512, 768)
  context.restore()
}
