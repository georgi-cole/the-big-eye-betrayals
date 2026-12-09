import type { CastleRoleId } from './castleRoles'

const castle = 'assets/betrayals/'
const film = castle + 'role-cinematics/v1/'
const portraits = castle + 'season-intro/'
const conclave = castle + 'conclave/'

export const ROLE_CINEMATIC_MEDIA = {
  'secret-betrayer': {
    wide: conclave + 'corridor.webp',
    detail: portraits + 'seal.webp',
    letter: castle + 'wax-envelope.webp',
  },
  doctor: {
    wide: castle + 'hotel-door.webp',
    detail: film + 'apothecary.webp',
  },
  medium: {
    wide: portraits + 'chapel.webp',
    detail: castle + 'dawn-mist.webp',
  },
  extrasense: {
    wide: castle + 'portrait-wall.webp',
    detail: film + 'astrolabe.webp',
  },
  mayor: {
    wide: castle + 'council.jpg',
    detail: conclave + 'council-oak.webp',
  },
  'last-will': {
    wide: portraits + 'library.webp',
    detail: castle + 'hotel-night/letter.webp',
  },
  cursed: {
    wide: castle + 'hotel-night/arrival.webp',
    detail: portraits + 'mask.webp',
  },
  'alpha-betrayer': {
    wide: conclave + 'room.webp',
    detail: conclave + 'council-oak.webp',
  },
  'bad-witch': {
    wide: castle + 'council.jpg',
    detail: castle + 'hotel-night/asleep.webp',
  },
  'good-witch': {
    wide: film + 'witch-candle.webp',
    detail: conclave + 'room.webp',
    front: conclave + 'seated-front.webp',
  },
  illusionist: {
    wide: castle + 'hotel-night/letter.webp',
    detail: conclave + 'corridor.webp',
    letter: castle + 'wax-envelope.webp',
  },
  kamikaze: {
    wide: castle + 'departure-hall.webp',
    detail: castle + 'departure-door.webp',
  },
  columbus: {
    wide: castle + 'observatory.jpg',
    detail: film + 'astrolabe.webp',
  },
  introvert: {
    wide: portraits + 'great-hall.webp',
    detail: castle + 'hotel-chair.webp',
  },
  fatigued: {
    wide: portraits + 'armoury.webp',
    detail: conclave + 'council-oak.webp',
    crown: 'assets/ceremonies/shared/crown.webp',
    shield: 'assets/ceremonies/shared/shield.webp',
  },
  diva: {
    wide: castle + 'changing-room.webp',
    detail: castle + 'round-table/observatory.webp',
  },
  politician: {
    wide: castle + 'round-table/observatory.webp',
    detail: castle + 'council.jpg',
  },
  'dark-angel': {
    wide: portraits + 'chapel.webp',
    detail: castle + 'loyal-wings.webp',
  },
  'change-of-heart': {
    wide: conclave + 'threshold.webp',
    detail: portraits + 'letter.webp',
  },
} satisfies Record<CastleRoleId, Record<string, string>>
