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
      shot('misdirect', 1650),
      shot('feint', 1250, 'loyal'),
      shot('turn', 520, 'betrayer'),
      shot('turn', 670, 'laugh'),
      shot('verdict', 2910),
    ],
  },
  hood: {
    misdirect: '“You’ve been looking in the wrong direction all night.”',
    confession: '“Because I pointed you there.”',
    beats: [
      shot('misdirect', 2780),
      shot('turn', 300, 'betrayer'),
      shot('hood', 240),
      shot('turn', 320),
      shot('verdict', 2860),
    ],
  },
} as const

export function betrayalRevealCut(sceneId: string): keyof typeof betrayalRevealCuts {
  return mulberry32(hashId('betrayal-reveal:' + sceneId))() < 0.5 ? 'wings' : 'hood'
}
