import { getSocialView, hasPersonalAlliance, relationship } from './perception.ts'
import { publicNightShieldWinners } from './run.ts'
import type { Phase, Run, SocialEntry, SocialReaction } from './run.ts'
import { meetingDayRoll } from './dayMeetings.ts'
import { getCastlePersonality } from './characterPersonality.ts'
import {
  banishmentOpinion,
  opinionChangeCopy,
  opinionVoice,
  type OpinionTranslator,
  type VoteOpinion,
} from './banishmentOpinion.ts'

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
  breakfast: 'Compare what the group heard at breakfast.',
  'immunity-challenge': 'Hear how the group wants to approach Immunity.',
  banishment: 'Privately compare the cases the group is considering.',
  'safety-challenge': 'Talk through how the group wants to approach the Night Shield trial.',
  'shield-deals': 'Compare possible Night Shield deals.',
  cocktails: 'Discuss what the open vote changed for the group.',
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

export function allianceVoteWindow(phase: Phase) {
  return ['social', 'immunity', 'after-immunity', 'safety', 'shield-deals'].includes(phase)
}

const quietByTopic: Record<PhaseTopic, string> = {
  breakfast: '{person} wants to hear more breakfast accounts first.',
  'immunity-challenge': '{person} is keeping their challenge approach to themselves for now.',
  banishment: '{person} is still listening before putting a name forward.',
  'safety-challenge': '{person} wants to see who needs help in Safety.',
  'shield-deals': '{person} is waiting to hear what people are willing to promise.',
  cocktails: '{person} wants to hear why people voted the way they did.',
}

export function allianceConsultationReply(
  entry: Pick<SocialEntry, 'consultation' | 'reaction' | 'meeting' | 'suspectId'>
) {
  const { consultation, reaction } = entry
  if (reaction === 'held-back') return '{person} was reluctant to give you a read.'
  if (entry.meeting && !entry.suspectId) {
    return quietByTopic[consultation as PhaseTopic] ?? quietByTopic.banishment
  }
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

/** Choose a talking point from the listener's own observations and the open vote. */
export function allianceTalkingPoint(
  run: Run,
  allyId: string,
  candidates: readonly string[]
): Pick<SocialEntry, 'consultation' | 'reaction' | 'suspectId' | 'voteOpinion'> {
  const view = getSocialView(run, allyId)
  const topic = phaseTopic(run.phase)
  const trust = relationship(run.social, allyId, run.humanId)
  if (
    !hasPersonalAlliance(run.social, run.humanId, allyId) &&
    trust.bond + trust.reliability < 0.18
  )
    return { consultation: topic, reaction: 'held-back' }

  if (topic === 'banishment' || topic === 'breakfast' || topic === 'cocktails') {
    const opinion = banishmentOpinion(run, allyId, candidates)
    return opinion
      ? { ...allianceConsultationRead(run, allyId, opinion.suspectId), ...opinion }
      : { consultation: topic, reaction: 'uncertain' }
  }

  const personality = getCastlePersonality(allyId)
  const points = candidates
    .map((id) => {
      const currentRead = relationship(view, allyId, id)
      const value =
        (currentRead.bond + currentRead.reliability) * (0.84 + personality.warmth * 0.32)
      return { id, value: value + meetingDayRoll(run, allyId, id) * 0.12 }
    })
    .sort((a, b) => b.value - a.value)

  const strongest = points[0]
  if (!strongest || strongest.value < 0.25) return { consultation: topic, reaction: 'uncertain' }
  return {
    ...allianceConsultationRead(run, allyId, strongest.id),
    suspectId: strongest.id,
  }
}

export function alliancePitchReply(
  run: Run,
  recipientId: string,
  subjectId: string,
  leadership: number
): SocialReaction {
  const speaker = relationship(run.social, recipientId, run.humanId)
  const subject = relationship(run.social, recipientId, subjectId)
  const read = allianceConsultationRead(run, recipientId, subjectId)
  const personality = getCastlePersonality(recipientId)
  const score =
    0.29 +
    (1 - personality.assertiveness) * 0.08 +
    leadership * (1 - personality.assertiveness * 0.55) +
    (speaker.bond + speaker.reliability) * 0.48 -
    subject.bond * (0.45 + personality.loyalty * 0.3) +
    (read.reaction === 'wary' ? 0.22 : 0) -
    (read.reaction === 'held-back' ? 0.18 : 0)
  const roll = meetingDayRoll(run, recipientId, 'pitch:' + subjectId)
  return roll < score
    ? 'landed'
    : subject.bond > speaker.bond + 0.25 && roll > score + 0.25
      ? 'backfired'
      : 'unmoved'
}

/** Keep each guest's own read and let a close second choice become a point of agreement. */
export function findAllianceCompromise(run: Run, replies: SocialEntry[]) {
  const agreement = new Map<string, number>()
  for (const { suspectId, voteOpinion } of replies) {
    if (suspectId && voteOpinion) agreement.set(suspectId, (agreement.get(suspectId) ?? 0) + 1)
  }
  const offered = [...agreement].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (!offered) return
  for (const reply of replies) {
    const { recipientId, suspectId, voteOpinion } = reply
    if (!voteOpinion || !suspectId || suspectId === offered) continue
    const groupTarget = relationship(run.social, recipientId, offered)
    const ownTarget = relationship(run.social, recipientId, suspectId)
    const traits = getCastlePersonality(recipientId)
    const support = agreement.get(offered) ?? 0
    const canJoin =
      groupTarget.bond + groupTarget.reliability - ownTarget.bond < 0.24 &&
      meetingDayRoll(run, recipientId, 'compromise:' + offered) <
        0.35 + traits.loyalty * 0.3 + support * 0.1 - traits.assertiveness * 0.28
    if (canJoin) reply.voteOpinion = { ...voteOpinion, compromiseId: offered }
    else if (groupTarget.bond - ownTarget.bond >= 0.4)
      reply.voteOpinion = { ...voteOpinion, opposedId: offered }
  }
}

type OpinionLine = (t: OpinionTranslator) => string
type OpinionLinesByTone = Record<VoteOpinion['tone'], OpinionLine>

const opinionLines: Record<VoteOpinion['reason'], OpinionLinesByTone> = {
  ballot: {
    direct: (t) => t('I wrote {subject} down. Let’s finish that conversation at the Round Table.'),
    careful: (t) =>
      t('My ballot was for {subject}. I’d like to hear what the rest of you made of their answer.'),
    personal: (t) => t('Even after sleeping on my vote, I still have questions for {subject}.'),
  },
  account: {
    direct: (t) =>
      t(
        'Something I heard about {subject} doesn’t sit right. I want to ask them about it at the Table.'
      ),
    careful: (t) =>
      t('I’d compare stories with {subject}. There’s one account I haven’t been able to square.'),
    personal: (t) =>
      t(
        'I keep coming back to what I heard about {subject}. Can we give them a chance to answer it?'
      ),
  },
  distance: {
    direct: (t) => t('I don’t feel I can rely on {subject}. That’s where I’d start.'),
    careful: (t) =>
      t(
        'Things with {subject} haven’t felt settled for me. I’d like to hear where they stand first.'
      ),
    personal: (t) =>
      t(
        'I’ve had trouble trusting {subject} lately. I’d feel better if we heard from them together.'
      ),
  },
  questions: {
    direct: (t) =>
      t(
        'I’d start with {subject}. If I still have doubts after they answer, I’d put their name down.'
      ),
    careful: (t) =>
      t('I’m leaning toward {subject}. Before we settle on a vote, let’s see how they answer.'),
    personal: (t) =>
      t(
        'My instinct keeps pulling me toward {subject}. I want to hear what the rest of you are seeing.'
      ),
  },
}

const otherQuestions: OpinionLinesByTone = {
  direct: (t) => t('Let’s put a question to {subject} and see what they do with it.'),
  careful: (t) =>
    t('The name I keep writing and crossing out is {subject}. I want one more answer.'),
  personal: (t) =>
    t(
      'I can’t quite shake my feeling about {subject}. Can someone here talk me through their read?'
    ),
}

export function allianceOpinionCopy(
  entry: SocialEntry,
  t: OpinionTranslator = (template) => template
): string | undefined {
  const opinion = entry.voteOpinion
  if (!opinion) return
  const variant = opinionVoice(entry)
  return (
    opinionChangeCopy(opinion.change, variant, t) ??
    (opinion.reason === 'questions' && variant % 2
      ? otherQuestions[opinion.tone](t)
      : opinionLines[opinion.reason][opinion.tone](t))
  )
}

export function allianceCompromiseCopy(entry: SocialEntry, t: OpinionTranslator) {
  if (entry.voteOpinion?.opposedId)
    return t('I’d need a much stronger case to write down {compromise}.')
  return t(
    entry.voteOpinion?.tone === 'direct'
      ? 'If the group is going with {compromise}, I can back that.'
      : 'I could also get behind {compromise} if we think that’s the better vote for the group.'
  )
}
