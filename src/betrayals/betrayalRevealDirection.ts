import { mulberry32 } from '../store/rng'
import { hashId } from './run'

type RevealBeat = {
  title: 'Banished'
  hold: number
  phase: 'misdirect' | 'feint' | 'turn' | 'hood' | 'verdict'
  cue?: 'loyal' | 'betrayer' | 'laugh'
}

function shot(phase: RevealBeat['phase'], hold: number, cue?: RevealBeat['cue']): RevealBeat {
  return { title: 'Banished', phase, hold, cue }
}

export const betrayalRevealCuts = {
  wings: {
    misdirect: '“I stood with you at that table.”',
    confession: '“You just never asked which side.”',
    beats: [
      shot('misdirect', 2200),
      shot('feint', 2000, 'loyal'),
      shot('turn', 630, 'betrayer'),
      shot('turn', 800, 'laugh'),
      shot('verdict', 3300),
    ],
  },
  hood: {
    misdirect: '“You’ve been looking in the wrong direction all night.”',
    confession: '“Because I pointed you there.”',
    beats: [
      shot('misdirect', 3450),
      shot('turn', 420, 'betrayer'),
      shot('hood', 240),
      shot('turn', 660),
      shot('verdict', 3300),
    ],
  },
} as const

export function betrayalRevealCut(sceneId: string): keyof typeof betrayalRevealCuts {
  return mulberry32(hashId('betrayal-reveal:' + sceneId))() < 0.5 ? 'wings' : 'hood'
}
