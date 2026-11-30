export const COMPACT_CASTLE_MS = 1080
export const COMPACT_CORRIDOR_MS = 4500
export const COMPACT_WELCOME_MS = 5250
export const COMPACT_OPENING_MS = 7500
export const COMPACT_GUESTS_PER_GROUP = 5

// World coordinates at the reference artwork's camera position.
export const CORRIDOR = {
  width: 480,
  height: 854,
  focalLength: 360,
  horizon: 468,
  vault: -220,
  floor: 740,
  near: 175,
  far: -1600,
} as const
