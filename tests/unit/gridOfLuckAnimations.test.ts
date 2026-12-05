import { describe, expect, it } from 'vitest'
import { boxOpenSequence, boxVariants } from '../../src/animations/gridOfLuckAnimations'

describe('gridOfLuckAnimations', () => {
  it('holds idle and opened boxes steady and fades in only the newly revealed symbol', () => {
    expect(boxVariants.idle).toEqual({ opacity: 1, scale: 1 })
    expect(boxVariants.opened).toMatchObject({ opacity: 0.9, scale: 1 })
    expect(boxOpenSequence.reveal).toMatchObject({ opacity: [0.65, 1] })
    expect(boxOpenSequence.settle).toEqual({ opacity: 1 })
  })
})
