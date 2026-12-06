import { getCastlePersonality } from './characterPersonality.ts'
import { getSocialView, relationship } from './perception.ts'
import { eligibleBanishmentTargets, hashId, type Run, type SocialEntry } from './run.ts'
import { rankedTargets, resolutionPerspective } from './strategy.ts'

const opinionReasons = ['ballot', 'account', 'distance', 'questions'] as const
const opinionChanges = ['immunity', 'departure', 'ballot', 'account'] as const
type OpinionReason = (typeof opinionReasons)[number]
type OpinionChange = (typeof opinionChanges)[number]

export type VoteOpinion = {
  reason: OpinionReason
  previousId?: string
  change?: OpinionChange
  compromiseId?: string
  opposedId?: string
  tone: 'direct' | 'careful' | 'personal'
}

export function validVoteOpinion(value: unknown, ids: ReadonlySet<string>) {
  if (value === undefined) return true
  if (typeof value !== 'object' || value === null) return false
  const { reason, previousId, change, tone, compromiseId, opposedId } =
    value as Partial<VoteOpinion>
  return (
    opinionReasons.some((id) => reason === id) &&
    (previousId === undefined
      ? change === undefined
      : ids.has(previousId) && opinionChanges.some((id) => change === id)) &&
    (compromiseId === undefined || ids.has(compromiseId)) &&
    (opposedId === undefined || (compromiseId === undefined && ids.has(opposedId))) &&
    (tone === 'direct' || tone === 'careful' || tone === 'personal')
  )
}

function statedOpinion(run: Run, guestId: string) {
  for (let index = run.social.length - 1; index >= 0; index--) {
    const entry = run.social[index]
    const { day, suspectId, kind, actorId, recipientId } = entry
    if (!suspectId) continue
    const asked = actorId === run.humanId && recipientId === guestId
    const volunteered = actorId === guestId && recipientId === run.humanId
    if (
      (kind === 'question' && (asked || volunteered)) ||
      (kind === 'vote-plan' &&
        (volunteered || (asked && entry.accepted && !entry.witnessReportId))) ||
      (kind === 'consult-alliance' && asked && entry.voteOpinion)
    ) {
      return { id: suspectId, day, index, opinion: entry.voteOpinion }
    }
  }
}

function evidenceFor(run: Run, guestId: string, targetId: string, since: number) {
  const vote =
    run.lastTable?.blind === false &&
    run.lastTable.revealedBallots?.some(
      ({ voterId, targetId: votedFor }) => voterId === guestId && votedFor === targetId
    )
  const account = run.social.some(
    ({ kind, actorId, recipientId, suspectId, reaction, day }, index) =>
      index >= since &&
      day >= run.day - 2 &&
      kind === 'share-suspicion' &&
      suspectId === targetId &&
      ((recipientId === guestId && reaction === 'landed') || actorId === guestId)
  )
  return { vote, account }
}

export function banishmentOpinion(
  run: Run,
  guestId: string,
  candidates: readonly string[]
): { suspectId: string; voteOpinion: VoteOpinion } | undefined {
  const eligible = eligibleBanishmentTargets(run, guestId).filter((id) => candidates.includes(id))
  const reserved =
    run.phase !== 'cocktail' && run.votePlans?.day === run.day
      ? run.votePlans.contacts.find(
          ({ speakerId, targetId }) =>
            speakerId === guestId && targetId && eligible.includes(targetId)
        )
      : undefined
  if (reserved?.targetId && reserved.voteOpinion)
    return { suspectId: reserved.targetId, voteOpinion: reserved.voteOpinion }

  const prior = statedOpinion(run, guestId)
  const view = getSocialView(run, guestId)
  const { assertiveness, warmth } = getCastlePersonality(guestId)
  const tone = assertiveness > 0.62 ? 'direct' : warmth > 0.58 ? 'personal' : 'careful'
  const perspective = resolutionPerspective(run, guestId, eligible)
  const ranked = rankedTargets(
    run.lastTable?.blind
      ? { ...perspective, publicTally: {}, revealedBallots: undefined }
      : perspective,
    'case'
  )
  const newBallot =
    prior && prior.day < run.day && run.lastTable?.blind === false
      ? ranked.find((id) => evidenceFor(run, guestId, id, run.social.length).vote)
      : undefined
  const newAccount = prior
    ? ranked.find((id) => evidenceFor(run, guestId, id, prior.index + 1).account)
    : undefined
  let change: OpinionChange | undefined
  let suspectId = reserved?.targetId ?? ranked[0]
  if (!suspectId) return
  if (prior && prior.id !== suspectId) {
    if (prior.id === run.immunityId) change = 'immunity'
    else if (run.seats.some(({ id, exit }) => id === prior.id && exit)) change = 'departure'
    else if (newBallot && newBallot !== prior.id && !reserved) {
      suspectId = newBallot
      change = 'ballot'
    } else if (newAccount && newAccount !== prior.id && !reserved) {
      suspectId = newAccount
      change = 'account'
    } else if (!reserved && eligible.includes(prior.id)) {
      suspectId = prior.id
    }
  }
  if (prior?.id === suspectId && prior.opinion) {
    const { reason, tone, previousId, change } = prior.opinion
    return { suspectId, voteOpinion: { reason, tone, previousId, change } }
  }
  const { vote, account } = evidenceFor(run, guestId, suspectId, 0)
  const reason = vote
    ? 'ballot'
    : account
      ? 'account'
      : relationship(view, guestId, suspectId).reliability < 0
        ? 'distance'
        : 'questions'
  return {
    suspectId,
    voteOpinion: { reason, tone, ...(change && prior ? { previousId: prior.id, change } : {}) },
  }
}

export function opinionVoice(entry: Pick<SocialEntry, 'day' | 'actorId' | 'recipientId'>) {
  return hashId(entry.day + ':' + entry.actorId + ':' + entry.recipientId)
}

export type OpinionTranslator = (template: string) => string

export function opinionChangeCopy(
  change: OpinionChange | undefined,
  variant: number,
  t: OpinionTranslator = (template) => template
) {
  if (change === 'immunity')
    return variant % 2
      ? t('{previous} won Full Immunity. I’m looking at {subject} now.')
      : t('I was leaning toward {previous}. With them safe, I’d put {subject} up for discussion.')
  if (change === 'departure')
    return variant % 2
      ? t('I was looking at {previous}. They’re gone now, and my questions are about {subject}.')
      : t('With {previous} out of the castle, I’d like us to hear from {subject}.')
  if (change === 'ballot')
    return variant % 2
      ? t(
          'Last time I said {previous}. At the Table I wrote {subject}, and I still have the same questions.'
        )
      : t(
          'I was leaning toward {previous}, but I ended up voting for {subject}. I want to follow up on that.'
        )
  if (change === 'account')
    return variant % 2
      ? t(
          'I was looking at {previous}. Something I heard since then makes me want to question {subject}.'
        )
      : t(
          'I’d put {previous} first before I heard a different account. Now I want to talk to {subject}.'
        )
}
