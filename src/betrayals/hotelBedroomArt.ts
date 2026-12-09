import type { CastleWeather } from './presentation'

export const hotelNightSkies = [
  'crescent',
  'quarter',
  'gibbous',
  'full',
  'waning',
  'storm',
] as const
export const hotelBedroomAngles = ['overhead', 'footboard', 'pillow', 'bedside'] as const

export type NightRoom = {
  sky: (typeof hotelNightSkies)[number]
  silhouette: 'narrow' | 'broad'
  angle?: (typeof hotelBedroomAngles)[number]
}

const hotelNightArt = 'assets/betrayals/hotel-night/'
const defaultRoom: NightRoom = { sky: 'full', silhouette: 'narrow' }
const curtainSides = ['left', 'right'] as const
const pillowCurtain = ['right'] as const

export function hotelBedroomPath(room: NightRoom = defaultRoom) {
  return hotelNightArt + 'asleep-' + (room.angle ?? room.silhouette + '-' + room.sky) + '.webp'
}

export function hotelCurtainSides(angle: NightRoom['angle']) {
  return angle === 'pillow' ? pillowCurtain : curtainSides
}

export function hotelBedroomWeather(room: NightRoom | undefined, weather?: CastleWeather) {
  return room?.sky === 'storm' ? 'rain' : (weather ?? 'clear')
}

export function hotelCurtainPath(
  side: (typeof curtainSides)[number],
  still: boolean,
  weather?: CastleWeather
) {
  const quietCloth = still || weather === 'mist'
  return hotelNightArt + 'curtains/' + side + (quietCloth ? '-still.webp' : '-breeze.webp')
}
