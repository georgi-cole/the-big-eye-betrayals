import {
  FINALE_PLAYER_SHOTS,
  forestPlates,
  forestPortrait,
  type FinaleFilmImages,
  type ForestMember,
} from './finaleFilmMedia'
import { drawForestHearth } from './darkForestHearth'
import { drawForestAtmosphere } from './darkForestAtmosphere'
import { drawForestPour, FOREST_POUR_CUT_MS, FOREST_POUR_IMPACT_MS } from './darkForestPour'
import {
  FOREST_PERFORMANCE_CUT_MS,
  FOREST_PERFORMANCE_POUR_MS,
  FOREST_PERFORMANCE_RETURN_MS,
} from './darkForestPerformance'
import type { EndVote } from './run'

export const FOREST_WIDTH = 540
export const FOREST_HEIGHT = 960
export const FOREST_OPENING_MS = 1150
export const FOREST_LOYAL_REVEAL_MS = 1750
export const FOREST_VOTE_CAPTION_DELAY_MS = 410

const moonSaturation = 0.16
const moonBrightness = 0.82
export const FOREST_LOYAL_MOON_GRADE = `saturate(${moonSaturation}) brightness(${moonBrightness})`

type Point = { x: number; y: number }
const fire = { x: 273, y: 629 }
const closeFire = { x: 267, y: 688 }
const gradedPlates = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement>>()
const ritualGrade = { filter: 'saturate(0.76) brightness(0.9)', wash: '#2832441a' }
const moonGrade = { filter: FOREST_LOYAL_MOON_GRADE, wash: 'transparent' }

type ForestVoteTiming = {
  pourMs: number
  fireMs: number
  durationMs: number
}

export function forestVoteTiming(
  index: number,
  total: number,
  hasPerformance = false
): ForestVoteTiming {
  const deciding = index === total - 1
  const pourMs = hasPerformance ? FOREST_PERFORMANCE_POUR_MS : deciding ? 1460 : 1150
  const fireMs = hasPerformance ? FOREST_PERFORMANCE_CUT_MS : pourMs + FOREST_POUR_CUT_MS
  const durationMs = fireMs + (deciding ? 1530 : 1240)
  return { pourMs, fireMs, durationMs }
}

export type ForestShot =
  | {
      kind: 'ceremony'
      guests: readonly ForestMember[]
      vote?: EndVote
      timing?: ForestVoteTiming
      performance?: HTMLVideoElement
      arriving?: boolean
      verdict?: boolean
      heatBefore: number
      heatAfter: number
    }
  | { kind: 'victory'; guests: readonly ForestMember[] }

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const mix = (from: number, to: number, fraction: number) => from + (to - from) * fraction

function ease(value: number) {
  const amount = clamp(value)
  return amount * amount * (3 - 2 * amount)
}

export function forestHeatAfter(heat: number, vote: EndVote) {
  return vote.choice === 'banish' ? 1.36 : Math.max(0.25, heat - 0.16)
}

function pool(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  color: string,
  middle?: string
) {
  context.save()
  context.translate(x, y)
  context.scale(radiusX, radiusY)
  const light = context.createRadialGradient(0, 0, 0, 0, 0, 1)
  light.addColorStop(0, color)
  if (middle) light.addColorStop(0.42, middle)
  light.addColorStop(1, 'transparent')
  context.fillStyle = light
  context.fillRect(-1, -1, 2, 2)
  context.restore()
}

function filmPlate(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement | undefined,
  panel?: number
) {
  if (!image) return
  const divisor = panel === undefined ? 1 : 2
  const width = image.naturalWidth / divisor
  const height = image.naturalHeight / divisor
  const cropWidth = Math.min(width, (height * FOREST_WIDTH) / FOREST_HEIGHT)
  const cropHeight = Math.min(height, (width * FOREST_HEIGHT) / FOREST_WIDTH)
  context.drawImage(
    image,
    ((panel ?? 0) % divisor) * width + (width - cropWidth) / 2,
    Math.floor((panel ?? 0) / divisor) * height + (height - cropHeight) / 2,
    cropWidth,
    cropHeight,
    0,
    0,
    FOREST_WIDTH,
    FOREST_HEIGHT
  )
}

function gradedPlate(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement | undefined,
  panel?: number,
  look = ritualGrade
) {
  if (!image) return
  const key = `${panel ?? -1}:${look.filter}`
  const grades = gradedPlates.get(image) ?? new Map<string, HTMLCanvasElement>()
  let plate = grades.get(key)
  if (!plate) {
    plate = context.canvas.ownerDocument.createElement('canvas')
    plate.width = 675
    plate.height = 1200
    const grade = plate.getContext('2d', { alpha: false })
    if (!grade) {
      filmPlate(context, image, panel)
      return
    }

    grade.scale(plate.width / FOREST_WIDTH, plate.height / FOREST_HEIGHT)
    const supportsFilter = typeof grade.filter === 'string'
    if (supportsFilter) grade.filter = look.filter
    grade.imageSmoothingQuality = 'high'
    filmPlate(grade, image, panel)
    if (supportsFilter) grade.filter = 'none'
    if (!supportsFilter && look === moonGrade) {
      // Older WebViews can grade the moon with blend modes.
      grade.globalCompositeOperation = 'saturation'
      grade.fillStyle = `rgba(0,0,0,${1 - moonSaturation})`
      grade.fillRect(0, 0, FOREST_WIDTH, FOREST_HEIGHT)
      grade.globalCompositeOperation = 'source-over'
      grade.fillStyle = `rgba(0,0,0,${1 - moonBrightness})`
      grade.fillRect(0, 0, FOREST_WIDTH, FOREST_HEIGHT)
    }
    grade.fillStyle = look.wash
    grade.fillRect(0, 0, FOREST_WIDTH, FOREST_HEIGHT)
    grades.set(key, plate)
    gradedPlates.set(image, grades)
  }
  context.drawImage(plate, 0, 0, FOREST_WIDTH, FOREST_HEIGHT)
}

function camera(context: CanvasRenderingContext2D, zoom: number, x: number, y: number) {
  const halfWidth = FOREST_WIDTH / (zoom * 2)
  const halfHeight = FOREST_HEIGHT / (zoom * 2)
  const aimX = Math.max(halfWidth, Math.min(FOREST_WIDTH - halfWidth, x))
  const aimY = Math.max(halfHeight, Math.min(FOREST_HEIGHT - halfHeight, y))
  context.translate(FOREST_WIDTH / 2 - aimX * zoom, FOREST_HEIGHT / 2 - aimY * zoom)
  context.scale(zoom, zoom)
}

const portraitWidth = 256

function hearthEffects(
  context: CanvasRenderingContext2D,
  images: FinaleFilmImages,
  origin: Point,
  time: number,
  heat: number,
  scale: number,
  steam: number
) {
  drawForestHearth(context, images.get(forestPlates.fire), origin, time, heat, scale, steam)
}

function drawFirstPerson(
  context: CanvasRenderingContext2D,
  images: FinaleFilmImages,
  time: number,
  age: number,
  heat: number,
  fuel: boolean,
  steam: number,
  impact: number,
  side: number
) {
  gradedPlate(context, images.get(forestPlates.hearth), 3)
  hearthEffects(context, images, closeFire, time, heat, 1.46, steam)
  splash(context, closeFire, age - FOREST_POUR_IMPACT_MS, fuel, impact * 0.46)
  const image = images.get(forestPlates.goblet)
  if (image) drawForestPour(context, image, FOREST_WIDTH, closeFire.y, age, time, fuel, side)
}

function drawClearing(
  context: CanvasRenderingContext2D,
  images: FinaleFilmImages,
  time: number,
  heat: number,
  steam: number,
  elapsed: number
) {
  const walking = ease(elapsed / 2400)
  context.save()
  camera(
    context,
    1.05 + walking * 0.09,
    270 + mix(-8, 15, walking) + Math.sin(time * 0.62) * 2,
    517 + walking * 12 + Math.sin(elapsed / 190) * (1 - walking) * 1.7
  )
  gradedPlate(context, images.get(forestPlates.clearing))
  hearthEffects(context, images, fire, time, heat, 0.75, steam)
  context.restore()
  drawForestAtmosphere(context, time, {
    warmth: clamp(heat),
    tension: 0.36,
    wind: 1.12,
  })
}

function drawApproach(
  context: CanvasRenderingContext2D,
  images: FinaleFilmImages,
  time: number,
  heat: number,
  elapsed: number
) {
  const path = images.get(forestPlates.exile)
  if (!path || elapsed >= 1160) {
    drawClearing(context, images, time, heat, 0, Math.max(0, elapsed - 1160))
    return
  }

  // Rise from the wet path into the clearing. The camera moves while the painted shot stays intact.
  const approach = ease(elapsed / 1280)
  context.save()
  camera(
    context,
    mix(1.26, 1.18, approach),
    270 + Math.sin(elapsed / 190) * (1 - approach) * 9,
    mix(583, 512, approach) + Math.sin(elapsed / 125) * (1 - approach) * 4
  )
  gradedPlate(context, path)
  context.restore()
  drawForestAtmosphere(context, time, { warmth: 0.22 + approach * 0.12, tension: 0.48 })
  const cut = ease((elapsed - 960) / 200)
  if (cut > 0) {
    overlayShot(context, cut, () => drawClearing(context, images, time, heat, 0, 0))
  }
}

function overlayShot(context: CanvasRenderingContext2D, opacity: number, draw: () => void) {
  if (opacity <= 0) return
  context.save()
  context.globalAlpha = opacity
  draw()
  context.restore()
}

function drawReadyProfile(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  time: number,
  elapsed: number,
  side: number,
  holdMs: number
) {
  const push = ease(elapsed / holdMs)
  const zoom = 1.025 + push * 0.07
  camera(context, zoom, 270 + side * mix(-9, 15, push), FOREST_HEIGHT / (zoom * 2))
  filmPlate(context, image, 3)
  context.globalCompositeOperation = 'screen'
  const light = 0.083 + Math.sin(time * 3.2) * 0.013 + Math.sin(time * 6.7) * 0.006
  pool(context, side > 0 ? 465 : 75, 618, 290, 420, 'rgba(190,92,42,' + light + ')')
  context.globalCompositeOperation = 'source-over'
}

function splash(
  context: CanvasRenderingContext2D,
  origin: Point,
  elapsed: number,
  fuel: boolean,
  strength: number
) {
  if (strength <= 0) return
  context.save()
  context.globalCompositeOperation = 'screen'
  context.strokeStyle = fuel ? '#faa056' : '#c7dce0'
  context.lineCap = 'round'
  for (let index = 0; index < 12; index++) {
    const age = (elapsed - index * 11) / (470 + index * 13)
    if (age <= 0 || age >= 1) continue
    const spread = Math.sin(index * 15.7) * (22 + index * 1.9)
    const height = 16 + ((index * 13) % 44)
    const x = origin.x + age * spread
    const y = origin.y - Math.sin(age * Math.PI) * height
    context.globalAlpha = (1 - age) * strength * (index % 3 === 0 ? 0.48 : 0.25)
    context.lineWidth = index % 4 === 0 ? 1.4 : 0.9
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x - spread * 0.08, y + (0.6 - age) * height * 0.27)
    context.stroke()
  }
  context.restore()
}

function drawFireInsert(
  context: CanvasRenderingContext2D,
  images: FinaleFilmImages,
  time: number,
  heat: number,
  steam: number,
  push: number,
  impact = 0
) {
  camera(context, 1.075 + push * 0.17, 270 - 2 * impact, 520 + push * 56 + 2.5 * impact)
  gradedPlate(context, images.get(forestPlates.hearth), 3)
  hearthEffects(context, images, closeFire, time, heat, 1.45, steam)
}

function drawCeremony(
  context: CanvasRenderingContext2D,
  images: FinaleFilmImages,
  shot: Extract<ForestShot, { kind: 'ceremony' }>,
  time: number,
  elapsed: number
) {
  const active = shot.guests.find(({ id }) => id === shot.vote?.voterId)
  const performance = shot.performance
  const timing = shot.timing ?? forestVoteTiming(0, 1, Boolean(performance))
  const age = elapsed - timing.pourMs
  const insertAge = elapsed - timing.fireMs
  const strike = performance ? insertAge : age - FOREST_POUR_IMPACT_MS
  const fuel = shot.vote?.choice === 'banish'
  const response = ease(strike / (fuel ? 285 : 690))
  const heat = mix(shot.heatBefore, shot.heatAfter, response)
  const steam = !fuel ? response * (1 - ease((strike - 1130) / 1040)) : 0
  const impact = ease(strike / (fuel ? 185 : 385)) * (1 - ease((strike - 380) / 780))

  if (!active) {
    if (shot.verdict) {
      context.save()
      const vapour = heat === 0 ? mix(0.55, 0.06, ease(elapsed / 3800)) : 0
      drawFireInsert(context, images, time, heat, vapour, 1 - ease(elapsed / 2400) * 0.45)
      context.restore()
      drawForestAtmosphere(context, time, { warmth: clamp(heat), tension: 0.54, close: true })
    } else if (shot.arriving) {
      drawApproach(context, images, time, heat, elapsed)
    } else {
      drawClearing(context, images, time, heat, 0, elapsed)
    }
    return
  }

  const profile = forestPortrait(active)
  const photo = profile && images.get(profile.file)
  const side = profile && profile.pour[0] < portraitWidth / 2 ? -1 : 1
  const holdMs = timing.pourMs - 435
  const returningToGuest =
    shot.heatAfter > 0 &&
    elapsed >= FOREST_PERFORMANCE_RETURN_MS &&
    performance &&
    performance.duration * 1000 > FOREST_PERFORMANCE_RETURN_MS &&
    performance.currentTime * 1000 >= FOREST_PERFORMANCE_RETURN_MS - 100
  const playingTake =
    performance && performance.readyState >= 2 && (insertAge < 0 || returningToGuest)
  context.save()
  if (playingTake) {
    const aspect = context.canvas.width / context.canvas.height
    const overscan = Math.max(0, (FOREST_WIDTH - FOREST_HEIGHT * aspect) / 2)
    const followCup = returningToGuest
      ? 0
      : overscan * ease((elapsed - 650) / 530) * (active.id === 'echo' ? 1 : 0.34)
    context.drawImage(performance, -followCup, 0, FOREST_WIDTH, FOREST_HEIGHT)
  } else if (insertAge >= 0) {
    const flare = fuel ? impact * 0.88 : 0
    const travel = 0.93 - ease(insertAge / 1200) * 0.28
    drawFireInsert(context, images, time, heat + flare, steam * 1.22, travel, impact)
    splash(context, closeFire, strike, fuel, impact * 0.7)
  } else if (photo && elapsed < holdMs) {
    drawReadyProfile(context, photo, time, elapsed, side, holdMs)
  } else if (images.has(forestPlates.goblet)) {
    const approach = ease((age + 500) / 1450)
    camera(context, 1.065 + approach * 0.15, 270 + side * 4 * (1 - approach), 517 + approach * 45)
    drawFirstPerson(
      context,
      images,
      time,
      age,
      heat + (fuel ? impact * 0.88 : 0),
      fuel,
      steam,
      impact,
      side
    )
  } else {
    drawFireInsert(context, images, time, heat, steam, ease(elapsed / timing.pourMs) * 0.52)
  }
  context.restore()
  drawForestAtmosphere(context, time, {
    close: true,
    warmth: clamp(heat + (fuel ? impact * 0.65 : 0)),
    tension: age < 0 ? mix(0.42, 0.69, ease(elapsed / timing.pourMs)) : 0.65,
    impact: impact * (fuel ? 0.78 : 0.25),
    wind: side * (1 + impact * 1.7),
  })
}

export const FOREST_WINNER_SHOT_MS = 1500
const cutFadeMs = 175

// Frame the winners clear of the moon and the bright edges of the hearth.
const loyalPortraitCenters = new Map([
  ['ash', 0.41],
  ['jax', 0.41],
  ['rune', 0.41],
  ['kai', 0.575],
])

export function forestLoyalPortraitCenter(id: string) {
  return loyalPortraitCenters.get(id) ?? 0.5
}

function darkenShot(context: CanvasRenderingContext2D, amount: number) {
  context.fillStyle = 'rgba(4,7,12,' + clamp(amount) + ')'
  context.fillRect(0, 0, FOREST_WIDTH, FOREST_HEIGHT)
}

function drawWinnerFrame(
  context: CanvasRenderingContext2D,
  frame: { guest: ForestMember; image: HTMLImageElement },
  elapsed: number
) {
  const push = ease(elapsed / (FOREST_WINNER_SHOT_MS + 420))
  const { guest, image } = frame
  const zoom = (guest.human ? 1.44 : 1.94) + push * 0.09
  const top = guest.human ? mix(270, 291, push) : mix(7, 16, push)
  const panelWidth = (2 * FOREST_HEIGHT) / 3
  const center = FOREST_WIDTH / 2 + (forestLoyalPortraitCenter(guest.id) - 0.5) * panelWidth
  context.save()
  camera(context, zoom, center, FOREST_HEIGHT / (2 * zoom) + top)
  // The cut drops below the moon. Favor the raised cup or the face, lit from above.
  gradedPlate(context, image, guest.human ? 3 : 0)
  context.restore()
  context.globalCompositeOperation = 'screen'
  pool(context, 270, 200, 320, 460, 'rgba(149,173,192,0.15)')
}

function drawReveal(
  context: CanvasRenderingContext2D,
  images: FinaleFilmImages,
  shot: Extract<ForestShot, { kind: 'victory' }>,
  time: number,
  elapsed: number
) {
  const sequence = [...shot.guests]
    .sort((left, right) => Number(Boolean(right.human)) - Number(Boolean(left.human)))
    .flatMap((guest) => {
      const art = guest.human ? FINALE_PLAYER_SHOTS : forestPortrait(guest)?.file
      const image = art && images.get(art)
      return image ? [{ guest, image }] : []
    })

  const sequenceAge = elapsed - FOREST_LOYAL_REVEAL_MS
  if (sequenceAge < 0 || !sequence.length) {
    const moon = ease((elapsed - 200) / 750)
    const lift = ease(elapsed / FOREST_LOYAL_REVEAL_MS)
    context.save()
    drawFireInsert(context, images, time, 0, (1 - lift) * 0.86, 0.98 - lift * 0.63)
    context.restore()
    overlayShot(context, moon, () => {
      camera(context, mix(1.05, 1.025, lift), FOREST_WIDTH / 2, FOREST_HEIGHT / 2)
      gradedPlate(context, images.get(forestPlates.victory), undefined, moonGrade)
    })
    drawForestAtmosphere(context, time, {
      warmth: 0,
      tension: 0.22,
      impact: moon * (1 - ease((elapsed - 1510) / 720)) * 0.23,
      wind: 0.9,
    })
    if (sequence.length) darkenShot(context, ease((cutFadeMs + sequenceAge) / cutFadeMs) * 0.62)
    return
  }

  const index = Math.min(sequence.length - 1, Math.floor(sequenceAge / FOREST_WINNER_SHOT_MS))
  const local = sequenceAge - index * FOREST_WINNER_SHOT_MS
  context.save()
  const frame = sequence[index]
  drawWinnerFrame(context, frame, local)
  context.restore()
  drawForestAtmosphere(context, time, {
    warmth: 0,
    tension: 0.22,
    impact: index === 0 ? (1 - ease(local / 790)) * 0.34 : 0,
    wind: 0.8,
  })
  if (index === 0 && local < cutFadeMs) darkenShot(context, (1 - ease(local / cutFadeMs)) * 0.62)
  return frame.guest.id
}

export function drawDarkForestFilm(
  context: CanvasRenderingContext2D,
  images: FinaleFilmImages,
  shot: ForestShot,
  time: number,
  elapsed: number
) {
  context.save()
  context.fillStyle = '#100f16'
  context.fillRect(0, 0, FOREST_WIDTH, FOREST_HEIGHT)
  let featured: string | undefined
  switch (shot.kind) {
    case 'ceremony':
      drawCeremony(context, images, shot, time, elapsed)
      break
    case 'victory':
      featured = drawReveal(context, images, shot, time, elapsed)
      break
  }
  context.restore()
  return featured
}
