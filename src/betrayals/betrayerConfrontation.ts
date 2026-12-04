import { getSocialPersonality } from '../social/socialPersonalityBank.ts'
import { mulberry32 } from '../store/rng.ts'
import { relationship } from './perception.ts'
import { hashId, type Run } from './run.ts'
import { publicTableMemory } from './tableConsequences.ts'

export const BETRAYER_CONFRONTATION_CHOICES = [
  'apologize',
  'claim-cover',
  'call-their-bluff',
  'offer-truce',
] as const
export const BETRAYER_CONFRONTATION_OUTCOMES = ['believed', 'pretended', 'retaliates'] as const

export type BetrayerConfrontationChoice = (typeof BETRAYER_CONFRONTATION_CHOICES)[number]
export type BetrayerConfrontationOutcome = (typeof BETRAYER_CONFRONTATION_OUTCOMES)[number]
export type BetrayerConfrontation = {
  day: number
  guestId: string
  choice: BetrayerConfrontationChoice
  outcome: BetrayerConfrontationOutcome
}

export function judgeBetrayerReply(
  run: Run,
  guestId: string,
  choice: BetrayerConfrontationChoice
): BetrayerConfrontation {
  const { day, humanId, publicSeed, social } = run
  const personality = getSocialPersonality(guestId)
  const { strain, spoke, voted } = publicTableMemory(social, humanId, guestId, day - 1, day - 1)
  const { bond, reliability } = relationship(social, guestId, humanId)
  const roll = mulberry32(publicSeed ^ hashId(`confrontation:${day}:${guestId}`))() - 0.5

  // The same reply can land differently depending on who heard it and what they saw at the Table.
  const approach = {
    apologize: 0.41 + personality.forgiveness * 0.34,
    'claim-cover': 0.63 + personality.deceptionComfort * 0.23 - (spoke && voted ? 0.17 : 0),
    'call-their-bluff': 0,
    'offer-truce': 0.36 + personality.strategicCalculation * 0.44,
  }[choice]
  const credibility = approach + bond * 0.5 + reliability * 0.35 - strain * 0.36 + roll * 0.26
  const breakingPoint =
    -0.07 + personality.emotionalReactivity * 0.12 + personality.riskTolerance * 0.11
  let outcome: BetrayerConfrontationOutcome = 'pretended'
  if (choice === 'call-their-bluff' || credibility < breakingPoint) outcome = 'retaliates'
  else if (credibility >= 0.13) outcome = 'believed'
  return { day, guestId, choice, outcome }
}

export function activeConfrontation(run: Run, guestId: string) {
  for (let index = (run.private.betrayerConfrontations?.length ?? 0) - 1; index >= 0; index--) {
    const reply = run.private.betrayerConfrontations?.[index]
    if (reply?.guestId === guestId && reply.day <= run.day && run.day - reply.day < 3) return reply
  }
}

export function confrontationBanishmentPressure(run: Run, guestId: string) {
  const reply = activeConfrontation(run, guestId)
  if (!reply || reply.outcome !== 'retaliates') return 0
  // This changes the guest's choice of whom to take on. Their public case still needs public evidence.
  return (
    (0.91 + getSocialPersonality(guestId).assertiveness * 0.14) * (1 - (run.day - reply.day) * 0.25)
  )
}

export function confrontationPitchFactor(run: Run, guestId: string) {
  const reply = activeConfrontation(run, guestId)
  if (!reply) return 1
  const impact = { believed: 1.18, pretended: 0.64, retaliates: 0.15 }[reply.outcome]
  return 1 + (impact - 1) * (1 - (run.day - reply.day) * 0.25)
}
