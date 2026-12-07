import type { CastleNightShot } from './presentation'

export const nightfallArt = import.meta.env.BASE_URL + 'assets/betrayals/castle-nightfall.jpg'
export const nightfallWindows =
  import.meta.env.BASE_URL + 'assets/betrayals/castle-nightfall-unlit.png'
export const clearMoonSky =
  import.meta.env.BASE_URL + 'assets/betrayals/castle-nightfall-clear-sky.png'
const castleArtRoot = import.meta.env.BASE_URL + 'assets/betrayals/'
export const castleExteriorAngles = {
  courtyard: { lit: nightfallArt, unlit: nightfallWindows },
  'west-tower': {
    lit: castleArtRoot + 'castle-nightfall-west.webp',
    unlit: castleArtRoot + 'castle-nightfall-west-unlit.webp',
  },
  'east-wing': {
    lit: castleArtRoot + 'castle-nightfall-east.webp',
    unlit: castleArtRoot + 'castle-nightfall-east-unlit.webp',
  },
  ridge: {
    lit: castleArtRoot + 'castle-nightfall-ridge.webp',
    unlit: castleArtRoot + 'castle-nightfall-ridge-unlit.webp',
  },
  gate: {
    lit: castleArtRoot + 'castle-nightfall-gate.webp',
    unlit: castleArtRoot + 'castle-nightfall-gate-unlit.webp',
  },
} satisfies Record<CastleNightShot, { lit: string; unlit: string }>
