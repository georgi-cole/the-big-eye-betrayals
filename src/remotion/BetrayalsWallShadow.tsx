import { useLayoutEffect, useRef } from 'react'
import { random } from 'remotion'
import { roomHauntings, type PortraitFractureCue, type WallKnot } from './betrayalsIntroHaunting'
import { SEASON_INTRO_HEIGHT, SEASON_INTRO_WIDTH } from './betrayalsSeasonIntroTiming'

type Sample = {
  at: number
  x: number
  y: number
  distance: number
  nx: number
  ny: number
}

type Stem = {
  samples: Sample[]
  width: number
  length: number
  phase: number
}

function curve(a: number, b: number, c: number, d: number, t: number) {
  const before = 0.43 * (c - a)
  const after = 0.43 * (d - b)
  return (
    b + t * (before + t * (3 * (c - b) - 2 * before - after + t * (2 * (b - c) + before + after)))
  )
}

function traceStem(knots: readonly WallKnot[], width: number, phase: number): Stem {
  const samples: Sample[] = []
  let length = 0
  for (let index = 0; index < knots.length - 1; index++) {
    const [at, bx, by] = knots[index]
    const [next, cx, cy] = knots[index + 1]
    const [, ax, ay] = knots[Math.max(index - 1, 0)]
    const [, dx, dy] = knots[Math.min(index + 2, knots.length - 1)]
    const chord = Math.hypot(cx - bx, cy - by) || 1
    const steps = Math.max(5, Math.ceil(chord / 7))
    for (let step = index ? 1 : 0; step <= steps; step++) {
      const unit = step / steps
      const texture =
        Math.sin(Math.PI * unit) *
        (Math.sin(unit * 8.3 + phase + index) + 0.42 * Math.sin(unit * 22.4 + index)) *
        Math.min(3.3, chord * 0.05)
      const x = curve(ax, bx, cx, dx, unit) - ((cy - by) / chord) * texture
      const y = curve(ay, by, cy, dy, unit) + ((cx - bx) / chord) * texture
      const previous = samples.at(-1)
      if (previous) length += Math.hypot(x - previous.x, y - previous.y)
      samples.push({ at: at + (next - at) * unit, x, y, distance: length, nx: 0, ny: 0 })
    }
  }
  for (let index = 0; index < samples.length; index++) {
    const before = samples[Math.max(0, index - 1)]
    const after = samples[Math.min(samples.length - 1, index + 1)]
    const dx = after.x - before.x
    const dy = after.y - before.y
    const magnitude = Math.hypot(dx, dy) || 1
    samples[index].nx = -dy / magnitude
    samples[index].ny = dx / magnitude
  }
  return { samples, width, length, phase }
}

function stemTip(stem: Stem, time: number) {
  const samples = stem.samples
  const after = samples.findIndex(({ at }) => at > time)
  if (after === -1) return { tip: samples[samples.length - 1], before: samples.length - 1 }

  const before = Math.max(0, after - 1)
  const a = samples[before]
  const b = samples[after]
  const mix = Math.max(0, (time - a.at) / (b.at - a.at || 1))
  return {
    before,
    tip: {
      at: time,
      x: a.x + (b.x - a.x) * mix,
      y: a.y + (b.y - a.y) * mix,
      distance: a.distance + (b.distance - a.distance) * mix,
      nx: a.nx + (b.nx - a.nx) * mix,
      ny: a.ny + (b.ny - a.ny) * mix,
    },
  }
}

function curlTendril(
  stem: Stem,
  at: number,
  duration: number,
  size: number,
  side: number,
  seed: number
) {
  const { tip: root } = stemTip(stem, at)
  const sweep = random('tendril-sweep-' + seed) - 0.5
  const kink = random('tendril-kink-' + seed) - 0.5
  const curl: readonly WallKnot[] = [
    [0, 0, 0],
    [0.29, 0.3, 0.16 + kink * 0.18],
    [0.58, 0.61 + sweep * 0.22, 0.42 + kink * 0.2],
    [0.79, 0.69 + sweep * 0.36, 0.72],
    [0.92, 0.53 + sweep * 0.3, 0.88 + kink * 0.28],
    [1, 0.38 + sweep * 0.76, 0.82 + kink * 0.48],
  ]
  const knots = curl.map(
    ([time, ahead, sideways]): WallKnot => [
      at + time * duration,
      root.x + size * (root.ny * ahead + root.nx * sideways * side),
      root.y + size * (-root.nx * ahead + root.ny * sideways * side),
    ]
  )
  return traceStem(knots, 1.8 + size * 0.025, seed)
}

const geometry = roomHauntings.map(({ spine, width, cues }, room) => {
  const trunk = traceStem(spine, width, room * 1.72)
  const tendrils = [0.1, 0.24, 0.41, 0.55, 0.67, 0.77, 0.88].map((time, index) => {
    const seed = random('wall-tendril-' + room + '-' + index)
    const at = time + 0.047 * (seed - 0.5)
    return curlTendril(
      trunk,
      at,
      at > 0.74 ? 0.28 + 0.16 * seed : 0.1 + 0.09 * seed,
      47 + 78 * seed,
      seed < 0.52 ? -1 : 1,
      seed * 13
    )
  })
  const branches = cues.map((cue, index) => {
    const seed = random('portrait-vine-' + room + '-' + index)
    const { growth } = cue
    const branch = traceStem(growth, width * (0.43 + 0.24 * seed), seed * 11)
    const start = growth[0][0]
    const sproutAt = start + (cue.at - start) * (0.38 + seed * 0.2)
    const fork = curlTendril(
      branch,
      sproutAt,
      0.11 + 0.05 * seed,
      32 + 59 * seed,
      seed < 0.53 ? -1 : 1,
      seed * 7
    )
    return { branch, fork, cue }
  })
  return { trunk, tendrils, branches }
})

type WallLight = {
  shade: string
  depth: string
  ridge: string
  cast: readonly [x: number, y: number]
}

const roomLights: readonly WallLight[] = [
  { shade: '#30221e', depth: '#120d11', ridge: '167,133,100', cast: [0.36, -0.86] },
  { shade: '#2e3025', depth: '#0d1110', ridge: '142,144,113', cast: [-0.43, 0.79] },
  { shade: '#362b27', depth: '#170c10', ridge: '159,123,100', cast: [0.67, 0.62] },
  { shade: '#232d3b', depth: '#091019', ridge: '113,139,171', cast: [-0.22, 0.91] },
  { shade: '#321c25', depth: '#160b12', ridge: '145,108,119', cast: [0.23, 0.86] },
]

type RibbonPoint = {
  x: number
  y: number
  nx: number
  ny: number
  radius: number
  facing: number
  roughness: number
  grain: number
}

function ribbonOutline(
  ribbon: readonly RibbonPoint[],
  inner: number,
  outer: number,
  bias = 0,
  offsetX = 0,
  offsetY = 0
) {
  const path = new Path2D()
  for (const [index, point] of ribbon.entries()) {
    const edge = point.radius * (inner + point.roughness + point.facing * bias)
    const x = point.x + point.nx * edge + offsetX
    const y = point.y + point.ny * edge + offsetY
    if (index === 0) path.moveTo(x, y)
    else path.lineTo(x, y)
  }
  for (let index = ribbon.length - 1; index >= 0; index--) {
    const point = ribbon[index]
    const edge = point.radius * (outer + point.roughness + point.facing * bias)
    path.lineTo(point.x + point.nx * edge + offsetX, point.y + point.ny * edge + offsetY)
  }
  path.closePath()
  return path
}

function drawStem(
  ctx: CanvasRenderingContext2D,
  stem: Stem,
  time: number,
  light: WallLight,
  strength: number,
  wakeBlur = 0
) {
  if (time <= stem.samples[0].at) return
  const { tip, before } = stemTip(stem, time)
  const [castX, castY] = light.cast
  const ribbon: RibbonPoint[] = []
  for (let index = 0; index <= before + 1; index++) {
    const point = stem.samples[index]?.at < time ? stem.samples[index] : tip
    const { distance, nx, ny } = point
    const behind = Math.max(0, tip.distance - distance)
    const head = Math.min(1, behind / (12 + stem.width * 3.4))
    const taper = (1 - 0.32 * (distance / stem.length)) * head ** 0.74
    const texture =
      0.88 +
      0.17 * Math.sin(distance * 0.052 + stem.phase) +
      0.07 * Math.sin(distance * 0.193 - stem.phase) +
      0.027 * Math.sin(distance * 0.42 + stem.phase)
    const settled = 0.77 + 0.23 * Math.exp(-2.6 * Math.max(0, time - point.at - 0.23))
    const tipCurl =
      Math.sin(Math.PI * head) *
      Math.sin(distance * 0.052 - time * 27 + stem.phase) *
      Math.min(stem.width * 0.67, (stem.length - distance) * 0.05)
    const bodyShift =
      Math.sin(distance * 0.035 - time * 11 + stem.phase) *
      Math.min(stem.width * 0.16, distance * 0.03, (stem.length - distance) * 0.05) *
      head
    const bend = tipCurl + bodyShift
    ribbon.push({
      x: point.x + nx * bend,
      y: point.y + ny * bend,
      nx,
      ny,
      radius: stem.width * taper * texture * settled,
      facing: nx * castX + ny * castY,
      roughness: 0.13 * Math.sin(distance * 0.105 + stem.phase),
      grain:
        0.52 + 0.28 * Math.sin(distance * 0.067 - stem.phase) + 0.19 * Math.sin(distance * 0.214),
    })
  }

  ctx.save()
  if (wakeBlur) {
    // The path lowers the light on the wall around it as it advances.
    ctx.globalAlpha = 0.16
    ctx.fillStyle = light.depth
    ctx.filter = `blur(${wakeBlur}px)`
    ctx.fill(ribbonOutline(ribbon, -4.7, 4.9, 0.35, castX * 10, castY * 10))
    ctx.filter = 'none'
  }

  ctx.globalAlpha = strength * 0.16
  ctx.fillStyle = light.depth
  ctx.fill(
    ribbonOutline(ribbon, -1.55, 1.58, 0.3, castX * stem.width * 0.58, castY * stem.width * 0.58)
  )
  ctx.globalAlpha = strength * 0.19
  ctx.fill(
    ribbonOutline(ribbon, -1.15, 1.22, 0.3, castX * stem.width * 0.4, castY * stem.width * 0.4)
  )

  ctx.globalAlpha = strength * 0.36
  ctx.fillStyle = light.shade
  ctx.fill(ribbonOutline(ribbon, -1.06, 1.06, 0.04))

  ctx.globalAlpha = strength * 0.49
  ctx.fillStyle = light.depth
  ctx.fill(ribbonOutline(ribbon, -0.63, 0.68, 0.22))

  // Batch reflected light by intensity so each ridge does not require a separate paint pass.
  const glints: Path2D[] = []
  ctx.globalCompositeOperation = 'source-atop'
  ctx.lineCap = 'round'
  ctx.globalAlpha = strength
  ctx.lineWidth = Math.min(2.6, Math.max(0.75, stem.width * 0.17))
  for (let index = 0; index < ribbon.length - 1; index += 2) {
    const a = ribbon[index]
    const b = ribbon[Math.min(ribbon.length - 1, index + 2)]
    const glint = Math.abs(a.facing) * a.grain * 0.65
    if (glint < 0.075 || a.radius < 1.6) continue
    const edge = Math.sign(-a.facing) * (0.48 + a.roughness * 0.8)
    const bucket = Math.min(3, Math.floor((glint - 0.075) * 11))
    const path = (glints[bucket] ??= new Path2D())
    path.moveTo(a.x + a.nx * a.radius * edge, a.y + a.ny * a.radius * edge)
    path.lineTo(b.x + b.nx * b.radius * edge, b.y + b.ny * b.radius * edge)
  }
  glints.forEach((path, bucket) => {
    ctx.strokeStyle = `rgba(${light.ridge}, ${0.11 + bucket * 0.09})`
    ctx.stroke(path)
  })
  ctx.restore()
}

export function BetrayalsWallShadow({
  room,
  cues,
  progress,
  livePlayback,
}: {
  room: number
  cues: readonly PortraitFractureCue[]
  progress: number
  livePlayback: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  // The shadow is soft and translucent. Keep the 1080p backing canvas for video exports.
  const canvasScale = livePlayback ? 0.5 : 1

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0)
    ctx.clearRect(0, 0, SEASON_INTRO_WIDTH, SEASON_INTRO_HEIGHT)
    const { trunk, tendrils, branches } = geometry[room]
    const light = roomLights[room]
    for (const stem of tendrils) drawStem(ctx, stem, progress, light, 0.72)
    for (const { branch, fork, cue } of branches) {
      if (!cues.includes(cue)) continue
      drawStem(ctx, fork, progress, light, 0.69)
      drawStem(ctx, branch, progress, light, 0.95)
    }
    drawStem(ctx, trunk, progress, light, 1, 24 * canvasScale)
  }, [canvasScale, cues, progress, room])

  return (
    <canvas
      ref={canvas}
      className="betrayals-intro-wall-shadow"
      width={SEASON_INTRO_WIDTH * canvasScale}
      height={SEASON_INTRO_HEIGHT * canvasScale}
      aria-hidden="true"
    />
  )
}
