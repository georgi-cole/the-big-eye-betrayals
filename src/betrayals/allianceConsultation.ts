import { getSocialView, hasPersonalAlliance, relationship } from './perception.ts'
import { publicNightShieldWinners, publicShieldPending } from './run.ts'
import type { Phase, Run, SocialEntry } from './run.ts'

const phaseTopics = {
  dawn: 'breakfast',
  immunity: 'immunity-challenge',
  'after-immunity': 'banishment',
  social: 'banishment',
  safety: 'safety-challenge',
  'shield-deals': 'shield-deals',
  cocktail: 'cocktails',
} as const

type PhaseTopic = (typeof phaseTopics)[keyof typeof phaseTopics]
type Read = 'wary' | 'trusts' | 'uncertain'

const descriptions: Record<PhaseTopic, string> = {
  breakfast: 'Compare a guest’s breakfast account and first impressions.',
  'immunity-challenge': 'Ask whether a guest is worth comparing approaches with before Immunity.',
  banishment: 'Privately compare a possible Round Table case.',
  'safety-challenge': 'Ask whether to make a deal before the Night Shield trial.',
  'shield-deals': 'Talk through a Night Shield deal before the Round Table.',
  cocktails: 'Discuss a guest’s conduct and any public votes before nightfall.',
}

const replyByTopic = {
  breakfast: {
    trusts: '{person} would compare breakfast accounts with {subject}.',
    wary: '{person} would check {subject}’s account with someone else before trusting it.',
    uncertain: '{person} wants to hear {subject}’s account before drawing conclusions.',
  },
  'immunity-challenge': {
    trusts: '{person} would compare approaches with {subject} before the Immunity Challenge.',
    wary: '{person} would keep their challenge approach to themselves around {subject}.',
    uncertain: '{person} wants to see how {subject} handles the Immunity Challenge first.',
  },
  banishment: {
    trusts:
      '{person} would hear {subject} out before putting their name forward at the Round Table.',
    wary: '{person} would raise what they know about {subject} at the Round Table.',
    uncertain: '{person} wants more evidence before making a case against {subject}.',
  },
  'safety-challenge': {
    trusts: '{person} would ask {subject} to share a Night Shield if they earn one.',
    wary: '{person} would avoid relying on {subject} for cover before the Safety Challenge.',
    uncertain: '{person} would wait for the Safety Challenge results before approaching {subject}.',
  },
  'shield-deals': {
    trusts: '{person} expects {subject} to honor a deal for a Night Shield.',
    wary: '{person} would ask for a clear agreement before trusting {subject} with a Night Shield.',
    uncertain: '{person} would ask {subject} directly before counting on a Night Shield deal.',
  },
  cocktails: {
    trusts: '{person} would speak with {subject} over cocktails about where the group stands.',
    wary: '{person} would compare notes on {subject} before sharing any plans for the night.',
    uncertain: '{person} would hold off on promises to {subject} until breakfast.',
  },
  'full-immunity':
    '{person} points out that {subject} has Full Immunity through the vote and Night.',
  'public-shield':
    '{person} points out that {subject} has the Public Shield and is off today’s ballot.',
  'waiting-for-shield':
    '{person} would wait for the Public Shield reveal before settling on {subject}.',
  'public-night-award':
    '{person} saw {subject} win a Night Shield. A private handoff could change who holds it.',
} satisfies Record<PhaseTopic, Record<Read, string>> & Record<string, string | Record<Read, string>>

export type AllianceConsultationTopic = keyof typeof replyByTopic

export function isAllianceConsultationTopic(value: unknown): value is AllianceConsultationTopic {
  return typeof value === 'string' && Object.hasOwn(replyByTopic, value)
}

function phaseTopic(phase: Phase): PhaseTopic {
  return phaseTopics[phase as keyof typeof phaseTopics] ?? 'banishment'
}

export function allianceConsultationDescription(phase: Phase): string {
  return descriptions[phaseTopic(phase)]
}

export function allianceConsultationRead(
  run: Run,
  allyId: string,
  subjectId: string
): Pick<SocialEntry, 'consultation' | 'reaction'> {
  const topic = phaseTopic(run.phase)
  const actorId = run.humanId
  const { bond: trust, reliability: trustHistory } = relationship(run.social, allyId, actorId)
  if (!hasPersonalAlliance(run.social, actorId, allyId) && trust + trustHistory < 0.18)
    return { consultation: topic, reaction: 'held-back' }

  if (
    (topic === 'banishment' || topic === 'safety-challenge' || topic === 'shield-deals') &&
    subjectId === run.immunityId
  )
    return { consultation: 'full-immunity' }
  if (topic === 'banishment') {
    if (publicShieldPending(run)) return { consultation: 'waiting-for-shield' }
    if (run.publicShield?.day === run.day && subjectId === run.publicShield.id)
      return { consultation: 'public-shield' }
  }
  if (topic === 'shield-deals' && publicNightShieldWinners(run).includes(subjectId))
    return { consultation: 'public-night-award' }

  const { bond, reliability } = relationship(run.social, allyId, subjectId)
  const publicVotes = run.lastTable?.blind === false ? (run.lastTable.tally[subjectId] ?? 0) : 0
  const groundedSuspicion = getSocialView(run, allyId).some(
    (note) =>
      note.kind === 'share-suspicion' &&
      note.suspectId === subjectId &&
      note.day >= run.day - 1 &&
      (note.actorId === allyId || note.reaction === 'landed')
  )
  const evidenceMatters = topic === 'banishment' || topic === 'breakfast' || topic === 'cocktails'
  const wary = reliability < 0 || (evidenceMatters && (groundedSuspicion || publicVotes >= 2))
  const reaction = wary ? 'wary' : bond >= 0.24 ? 'trusts' : 'uncertain'
  return { consultation: topic, reaction }
}

export function allianceConsultationReply(entry: Pick<SocialEntry, 'consultation' | 'reaction'>) {
  const { consultation, reaction } = entry
  if (reaction === 'held-back') return '{person} was reluctant to give you a read.'
  if (!consultation) {
    if (reaction === 'trusts') return '{person} says they trust {subject}.'
    if (reaction === 'wary') return '{person} is wary of {subject} after the last vote.'
    return '{person} is still undecided about {subject}.'
  }
  const copy = replyByTopic[consultation]
  return typeof copy === 'string'
    ? copy
    : copy[reaction === 'trusts' || reaction === 'wary' ? reaction : 'uncertain']
}
