import type { TourShot } from './betrayalsSeasonIntroTiming'

export type WallPoint = readonly [x: number, y: number]
export type WallKnot = readonly [at: number, x: number, y: number]
export type PortraitSlot = readonly [left: number, top: number, width: number]
type HangingPosition = readonly [angle: number, x: number, y: number]
export type GlassPattern = 'edge' | 'cross' | 'impact' | 'shear' | 'spall' | 'vertical'

export const portraitAspectRatio = 0.798

export const roomPortraits: readonly (readonly PortraitSlot[])[] = [
  [
    [445, 540, 188],
    [216, 585, 161],
    [700, 589, 161],
    [311, 845, 152],
    [614, 846, 152],
  ],
  [
    [304, 516, 166],
    [600, 482, 158],
    [216, 796, 143],
    [435, 830, 164],
    [692, 777, 146],
  ],
  [
    [173, 511, 143],
    [465, 659, 190],
    [743, 536, 154],
    [204, 820, 152],
    [702, 834, 148],
  ],
  [
    [128, 846, 144],
    [300, 740, 151],
    [472, 661, 168],
    [657, 755, 155],
    [837, 845, 142],
  ],
  [
    [435, 556, 185],
    [192, 617, 147],
    [734, 574, 150],
    [251, 843, 147],
    [700, 836, 153],
  ],
]

type StrikePlan = {
  slot: number
  root: number
  at: number
  touch: WallPoint
  via: readonly WallPoint[]
  glass: GlassPattern
  mirrored?: boolean
  shatter?: boolean
}

type RoomPlan = {
  spine: readonly WallKnot[]
  width: number
  strikes: readonly StrikePlan[]
}

export type PortraitFractureCue = {
  slot: number
  at: number
  touch: WallPoint
  hit: WallPoint
  growth: readonly WallKnot[]
  kind: 'crack' | 'shatter'
  glass: GlassPattern
  mirrored?: boolean
  hangingPosition?: HangingPosition
}

const shiftedFrames: readonly Partial<Record<number, HangingPosition>>[] = [
  { 0: [-5.4, -5, 5], 3: [4.2, 5, 7] },
  { 1: [5.5, 7, 5] },
  { 0: [4.1, 3, 5], 1: [-5.8, -5, 7] },
  { 3: [-4.8, -4, 7] },
  { 0: [6, 7, 6], 1: [-4.4, -4, 5] },
]

// The trunk follows the wall or trim. Each branch begins on a trunk knot
// and strikes at the moment its tip reaches the edge of the portrait frame.
const plans: readonly RoomPlan[] = [
  {
    // Great hall: out from the left tapestry, between the two rows, then up the right wall.
    width: 15,
    spine: [
      [0, -88, 922],
      [0.1, 125, 838],
      [0.21, 252, 806],
      [0.33, 391, 791],
      [0.47, 540, 817],
      [0.6, 675, 797],
      [0.72, 806, 826],
      [0.87, 943, 720],
      [1, 1172, 654],
    ],
    strikes: [
      {
        slot: 1,
        root: 1,
        at: 0.23,
        touch: [0, 0.64],
        via: [
          [153, 780],
          [177, 746],
        ],
        glass: 'edge',
        mirrored: true,
      },
      {
        slot: 3,
        root: 2,
        at: 0.36,
        touch: [0.22, 0],
        via: [
          [279, 797],
          [315, 823],
        ],
        glass: 'spall',
        shatter: true,
      },
      {
        slot: 0,
        root: 3,
        at: 0.54,
        touch: [0.5, 1],
        via: [
          [441, 821],
          [509, 807],
        ],
        glass: 'vertical',
      },
      {
        slot: 4,
        root: 5,
        at: 0.72,
        touch: [0.79, 0],
        via: [
          [710, 802],
          [738, 823],
        ],
        glass: 'cross',
      },
      {
        slot: 2,
        root: 6,
        at: 0.88,
        touch: [1, 0.58],
        via: [
          [855, 806],
          [892, 754],
        ],
        glass: 'impact',
        shatter: true,
      },
    ],
  },
  {
    // Armoury: around the right suit of armour and down through the centre to the left.
    width: 12,
    spine: [
      [0, 1170, 443],
      [0.11, 951, 537],
      [0.21, 856, 632],
      [0.32, 749, 719],
      [0.45, 633, 778],
      [0.53, 510, 756],
      [0.64, 386, 735],
      [0.76, 244, 777],
      [0.88, 103, 752],
      [1, -88, 873],
    ],
    strikes: [
      {
        slot: 1,
        root: 2,
        at: 0.34,
        touch: [1, 0.47],
        via: [
          [828, 575],
          [800, 556],
        ],
        glass: 'impact',
        shatter: true,
      },
      {
        slot: 4,
        root: 3,
        at: 0.46,
        touch: [0.68, 0],
        via: [
          [781, 721],
          [800, 752],
        ],
        glass: 'cross',
        mirrored: true,
      },
      { slot: 3, root: 4, at: 0.61, touch: [0.76, 0], via: [[610, 807]], glass: 'edge' },
      {
        slot: 0,
        root: 5,
        at: 0.74,
        touch: [1, 0.58],
        via: [
          [482, 705],
          [495, 654],
        ],
        glass: 'vertical',
        mirrored: true,
      },
      {
        slot: 2,
        root: 6,
        at: 0.87,
        touch: [1, 0.39],
        via: [
          [396, 785],
          [372, 822],
        ],
        glass: 'shear',
        shatter: true,
      },
    ],
  },
  {
    // Library: from the base of the shelving to the seams in the panelling and up the vault.
    width: 13.5,
    spine: [
      [0, -84, 1172],
      [0.1, 144, 1113],
      [0.2, 350, 1093],
      [0.31, 432, 959],
      [0.4, 405, 787],
      [0.51, 376, 667],
      [0.61, 490, 572],
      [0.72, 673, 516],
      [0.81, 737, 404],
      [0.9, 818, 242],
      [1, 930, -92],
    ],
    strikes: [
      {
        slot: 3,
        root: 1,
        at: 0.24,
        touch: [0.17, 1],
        via: [
          [182, 1053],
          [205, 1018],
        ],
        glass: 'vertical',
      },
      {
        slot: 4,
        root: 2,
        at: 0.45,
        touch: [0, 0.63],
        via: [
          [459, 1086],
          [584, 1040],
          [657, 1005],
        ],
        glass: 'edge',
        mirrored: true,
      },
      {
        slot: 1,
        root: 4,
        at: 0.57,
        touch: [0, 0.44],
        via: [
          [420, 744],
          [438, 738],
        ],
        glass: 'shear',
        mirrored: true,
        shatter: true,
      },
      {
        slot: 0,
        root: 5,
        at: 0.7,
        touch: [1, 0.4],
        via: [
          [358, 616],
          [349, 574],
        ],
        glass: 'spall',
        shatter: true,
      },
      {
        slot: 2,
        root: 7,
        at: 0.87,
        touch: [0.52, 0],
        via: [
          [737, 479],
          [788, 489],
        ],
        glass: 'cross',
      },
    ],
  },
  {
    // Chapel: down the side of the window, across the plaster, then out behind the right arch.
    width: 11,
    spine: [
      [0, 193, -86],
      [0.11, 143, 302],
      [0.22, 110, 542],
      [0.33, 107, 744],
      [0.43, 245, 820],
      [0.54, 431, 787],
      [0.63, 575, 875],
      [0.73, 703, 952],
      [0.82, 820, 1088],
      [0.91, 968, 1121],
      [1, 1170, 1030],
    ],
    strikes: [
      {
        slot: 1,
        root: 2,
        at: 0.34,
        touch: [0.36, 0],
        via: [
          [182, 587],
          [266, 669],
        ],
        glass: 'edge',
      },
      {
        slot: 0,
        root: 3,
        at: 0.45,
        touch: [0, 0.52],
        via: [
          [88, 837],
          [99, 901],
        ],
        glass: 'vertical',
      },
      {
        slot: 2,
        root: 4,
        at: 0.58,
        touch: [0, 0.44],
        via: [
          [338, 781],
          [392, 744],
        ],
        glass: 'cross',
        mirrored: true,
      },
      {
        slot: 3,
        root: 5,
        at: 0.72,
        touch: [0.32, 1],
        via: [
          [510, 861],
          [599, 930],
        ],
        glass: 'spall',
        mirrored: true,
        shatter: true,
      },
      {
        slot: 4,
        root: 7,
        at: 0.87,
        touch: [0, 0.66],
        via: [
          [754, 971],
          [801, 985],
        ],
        glass: 'shear',
      },
    ],
  },
  {
    // Council: out of the high right drape, around the centre, and down into the left corner.
    width: 17,
    spine: [
      [0, 1171, 506],
      [0.11, 956, 492],
      [0.21, 819, 520],
      [0.32, 721, 659],
      [0.43, 651, 782],
      [0.55, 560, 848],
      [0.65, 456, 823],
      [0.74, 390, 750],
      [0.86, 229, 751],
      [1, -92, 909],
    ],
    strikes: [
      {
        slot: 2,
        root: 2,
        at: 0.32,
        touch: [0.68, 0],
        via: [[854, 548]],
        glass: 'impact',
        mirrored: true,
        shatter: true,
      },
      {
        slot: 4,
        root: 3,
        at: 0.47,
        touch: [0.52, 0],
        via: [
          [756, 715],
          [798, 779],
        ],
        glass: 'edge',
        mirrored: true,
      },
      {
        slot: 0,
        root: 4,
        at: 0.62,
        touch: [1, 0.44],
        via: [
          [683, 727],
          [661, 677],
        ],
        glass: 'spall',
        shatter: true,
      },
      {
        slot: 3,
        root: 6,
        at: 0.76,
        touch: [1, 0.57],
        via: [
          [461, 872],
          [425, 937],
        ],
        glass: 'shear',
      },
      {
        slot: 1,
        root: 7,
        at: 0.89,
        touch: [0.53, 1],
        via: [
          [345, 763],
          [329, 810],
        ],
        glass: 'cross',
      },
    ],
  },
]

function composeBranch(
  root: WallKnot,
  via: readonly WallPoint[],
  hit: WallPoint,
  at: number
): WallKnot[] {
  const [start, x, y] = root
  const points: WallPoint[] = [[x, y], ...via, hit]
  const lengths = points.map(([px, py], index) =>
    index ? Math.hypot(px - points[index - 1][0], py - points[index - 1][1]) : 0
  )
  const total = lengths.reduce((sum, length) => sum + length, 0)
  let distance = 0
  return points.map(([px, py], index) => {
    distance += lengths[index]
    return [start + (at - start) * (distance / total), px, py]
  })
}

export const roomHauntings = plans.map(({ spine, width, strikes }, room) => ({
  spine,
  width,
  cues: strikes.map(
    ({ slot, root, at, touch, via, shatter, glass, mirrored }): PortraitFractureCue => {
      const [left, top, size] = roomPortraits[room][slot]
      const hit: WallPoint = [left + size * touch[0], top + (size / portraitAspectRatio) * touch[1]]
      return {
        slot,
        at,
        touch,
        hit,
        glass,
        mirrored,
        hangingPosition: shiftedFrames[room][slot],
        kind: shatter ? 'shatter' : 'crack',
        growth: composeBranch(spine[root], via, hit, at),
      }
    }
  ),
}))

export function wallShadowWindow(shot: TourShot, short: boolean) {
  const start = shot.overlap + Math.round((shot.frames - 2 * shot.overlap) * (short ? 0.37 : 0.4))
  const transition = shot.frames - shot.overlap
  return { start, travelEnd: transition - (short ? 3 : 7), end: shot.frames }
}

export function portraitFractureFrame(shot: TourShot, cue: PortraitFractureCue, short: boolean) {
  const { start, travelEnd } = wallShadowWindow(shot, short)
  return start + (travelEnd - start) * cue.at
}
