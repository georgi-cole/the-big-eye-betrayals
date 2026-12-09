import { random } from 'remotion'

export const introRain = Array.from({ length: 27 }, (_, index) => ({
  x: random('rain-x-' + index) * 1130,
  y: random('rain-y-' + index) * 2240,
  speed: 13 + random('rain-speed-' + index) * 12,
  height: 28 + random('rain-height-' + index) * 60,
  opacity: 0.08 + random('rain-opacity-' + index) * 0.21,
}))
export const introDust = Array.from({ length: 19 }, (_, index) => ({
  x: random('dust-x-' + index) * 1056,
  y: random('dust-y-' + index) * 1800,
  opacity: 0.16 + random('dust-opacity-' + index) * 0.32,
}))
