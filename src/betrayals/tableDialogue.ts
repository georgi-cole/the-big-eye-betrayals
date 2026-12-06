import { pickVariantText } from '../social/interactionVariantBank.ts'
import type { VariantFamily, VoiceTag } from '../social/interactionVariantBank.ts'
import { mulberry32 } from '../store/rng.ts'
import { formatInvestigationMessage } from './investigationRecords.ts'
import { hashId } from './run.ts'
import type { Run, TableArgument } from './run.ts'
import { getCastlePersonality, getCastleVoiceProfile } from './characterPersonality.ts'
import { getSocialView, relationship } from './perception.ts'
import {
  roundTableCases,
  roundTableFollowUps,
  roundTableQuestionReplies,
  type DialogueVoices,
} from './localization/roundTableVoices.ts'
import { tableObservation, type TableObservation } from './tableObservations.ts'

function pool(id: string, direct: string[], measured: string[], personal: string[]) {
  const family = (voice: string, voiceTags: VoiceTag[], lines: string[]): VariantFamily => ({
    id: `table-${id}-${voice}`,
    voiceTags,
    variants: lines.map((text) => ({ text, voiceTags })),
  })
  return [
    family('direct', ['direct', 'blunt'], direct),
    family('measured', ['composed', 'strategic'], measured),
    family('personal', ['sincere', 'soft', 'emotional'], personal),
  ]
}

const dialogue = {
  question: pool(
    'open-question',
    [
      '{target}, who would you put down right now? Give me the reason, too.',
      'What would actually make you write a name tonight, {target}?',
      'I keep hearing what everyone else thinks. {target}, where are you leaning?',
    ],
    [
      'Before we all get attached to one story, I want to hear {target}’s read of the room.',
      '{target}, what are you most sure of? And what could still change your mind?',
      'I haven’t settled my vote. {target}, what’s the strongest reason for yours?',
    ],
    [
      'I could be missing something, {target}. Tell me how you’ve seen today.',
      'I’d rather ask you here, {target}. Is there someone you’ve been worried about?',
      '{target}, you can disagree with me. I’d still like to hear where you’re at.',
    ]
  ),
  heardQuestion: pool(
    'heard-question',
    [
      '{target}’s name came up privately. Can anyone here give me something I can check?',
      'I heard a concern about {target}. Who can give us a reason to write that name?',
      'People are discussing {target} off the record. Which part are they willing to say here?',
    ],
    [
      'One private conversation put {target} on my list. I’d like a second account.',
      'Someone mentioned {target} to me. Is that a separate suspicion, or are we all hearing the same one?',
      'A concern about {target} came up earlier. Does anyone here share it?',
    ],
    [
      'I heard your name away from the table, {target}. I want to hear your side before I decide.',
      'I’m uneasy passing along something I only heard in private about {target}. Who can clear it up?',
      '{target}, I’ve heard a concern about you. What would you want this room to understand?',
    ]
  ),
  defend: pool(
    'defence',
    [
      'I’m not putting {target} down on what we’ve heard so far.',
      'That’s a leap. Give me one solid reason to vote for {target}.',
      'I’m looking elsewhere tonight. Nothing I’ve heard puts {target} at the top for me.',
    ],
    [
      'I can see another explanation. I want to give {target} room to answer.',
      'The case against {target} still has a gap. What would make it stronger?',
      'Before we put {target} on the ballot, what part of this couldn’t fit a Loyal?',
    ],
    [
      'Hold on. I want {target} to be able to answer without everyone talking over them.',
      'I don’t like how quickly this has narrowed to {target}. Let’s hear them out.',
      '{target}, I’m listening. I can wait to make up my mind until you’ve spoken.',
    ]
  ),
}

type Translate = typeof formatInvestigationMessage

type Speech = { speakerId: string; targetId: string; verb: string; argument: string }
type TableTurn = Speech & { reply?: Speech }

const accusations = (argumentsAtTable: readonly TableArgument[], targetId: string) =>
  [...argumentsAtTable].reverse().filter((claim) => claim.targetId === targetId && !claim.stance)

const relationshipTopics = new Set([
  'rapport',
  'debrief',
  'group-chat',
  'mend-fences',
  'alliance',
  'end-pact',
  'found-alliance',
  'alliance-update',
])

function voiceLine(
  run: Run,
  actorId: string,
  counterpartId: string,
  tone: TableArgument['tone'],
  voices: DialogueVoices,
  beat: string
) {
  const traits = getCastlePersonality(actorId)
  // Use established relationships; reacting to a public line must not retroactively change it.
  const connections = getSocialView(run, actorId).filter(({ kind }) => relationshipTopics.has(kind))
  const { bond } = relationship(connections, actorId, counterpartId)
  const chanceOfCandor =
    actorId === run.humanId
      ? 0.5
      : 0.45 +
        traits.assertiveness * 0.24 +
        traits.publicConflictComfort * 0.18 -
        traits.warmth * 0.22 -
        bond * 0.3
  const random = mulberry32(
    run.publicSeed ^
      Math.imul(run.day, 3911) ^
      hashId(`${actorId}:${counterpartId}:${tone}:${beat}`)
  )
  return voices[random() < chanceOfCandor ? 1 : 0][0]
}

function observationParams(
  target: string,
  observation: TableObservation | undefined,
  name: (id: string) => string
): Readonly<Record<string, string | number>> {
  switch (observation?.kind) {
    case 'changed-case':
      return { target, topic: name(observation.topicId), guest: name(observation.voteId) }
    case 'voting-pattern':
      return { target, topic: name(observation.earlierVoteId), guest: name(observation.voteId) }
    case 'stood-up-for':
      return { target, guest: name(observation.guestId) }
    case 'dawn-vote':
      return { target, guest: name(observation.departedId) }
    case 'tally':
      return { target, count: observation.votes }
    default:
      return { target }
  }
}

function caseExchange(
  run: Run,
  claim: TableArgument,
  earlier: readonly TableArgument[],
  name: (id: string) => string,
  t: Translate
) {
  const { speakerId, targetId, tone, basis } = claim
  const observation = tableObservation(run, speakerId, targetId)
  const kind = observation?.kind ?? (basis === 'conversation' ? 'heard' : 'hunch')
  const previouslyRaised = earlier.some(
    (previous) =>
      previous.speakerId === speakerId &&
      previous.targetId === targetId &&
      !previous.stance &&
      !previous.evidence &&
      !previous.investigation
  )
  const voteChange = kind === 'changed-case' || kind === 'voting-pattern'
  const followUp = previouslyRaised
    ? tone === 'forceful'
      ? voteChange
        ? 'pressVote'
        : 'pressAgain'
      : voteChange
        ? 'easeVote'
        : 'easeAgain'
    : undefined
  const bank = followUp ? roundTableFollowUps[followUp] : roundTableCases[kind][tone]
  const params = observationParams(name(targetId), observation, name)
  const beat = followUp ?? kind
  return {
    opening: t(voiceLine(run, speakerId, targetId, tone, bank.opening, `${beat}:opening`), params),
    reply: t(voiceLine(run, targetId, speakerId, tone, bank.reply, `${beat}:reply`), params),
  }
}

function contextualLine(
  run: Run,
  claim: TableArgument,
  earlier: readonly TableArgument[],
  name: (id: string) => string,
  t: Translate
) {
  const { speakerId, targetId, stance, tone, basis } = claim
  const target = name(targetId)
  const againstSpeaker = accusations(earlier, speakerId).find(
    (argument) => argument.speakerId === targetId
  )
  if (stance === 'question' && againstSpeaker) {
    return {
      opening:
        tone === 'forceful'
          ? t('{target}, you put my name out there. Say exactly what you saw.', { target })
          : t('{target}, you raised my name. Which part can we actually check?', { target }),
      reply: answerForCase(run, againstSpeaker, name, t),
      responderId: targetId,
    }
  }

  const caseAgainst = accusations(earlier, targetId).find(
    (argument) => argument.speakerId !== speakerId
  )
  if (stance === 'defend' && caseAgainst) {
    const dealtWithTarget = getSocialView(run, speakerId).some(
      (entry) =>
        entry.day === run.day &&
        ((entry.actorId === speakerId && entry.recipientId === targetId) ||
          (entry.actorId === targetId && entry.recipientId === speakerId)) &&
        (entry.kind === 'rapport' || entry.kind === 'debrief' || entry.kind === 'mend-fences')
    )
    const accuser = name(caseAgainst.speakerId)
    return {
      opening: dealtWithTarget
        ? t('I spoke with {target} today. {accuser}, let’s hear their answer before we pile on.', {
            target,
            accuser,
          })
        : t('{accuser}, you’ve made your case. Give {target} a chance to answer.', {
            target,
            accuser,
          }),
    }
  }

  const observation = stance !== 'defend' ? tableObservation(run, speakerId, targetId) : undefined
  const previousObservation = caseAgainst && tableObservation(run, caseAgainst.speakerId, targetId)
  const addsPersonalVote =
    observation?.kind === 'vote-against-me' || observation?.kind === 'my-vote'
  // A second guest reading the same record is asking for scrutiny, not bringing another source.
  if (
    caseAgainst &&
    stance === 'question' &&
    !addsPersonalVote &&
    (!observation || observation.kind === 'tally' || previousObservation?.kind === observation.kind)
  ) {
    const accuser = name(caseAgainst.speakerId)
    const corroborating = basis === 'conversation'
    const answer = corroborating
      ? caseAgainst.basis === 'conversation'
        ? 'sameStory'
        : 'separateGrounds'
      : previousObservation
        ? 'reconsiderRecord'
        : 'reconsiderImpression'
    return {
      opening: corroborating
        ? t('I’d heard {target}’s name too. {accuser}, are we working from the same story?', {
            target,
            accuser,
          })
        : t('{accuser}, what would change your mind about {target}?', { target, accuser }),
      reply: t(
        voiceLine(
          run,
          caseAgainst.speakerId,
          speakerId,
          tone,
          roundTableQuestionReplies[answer],
          answer
        ),
        { target }
      ),
      responderId: caseAgainst.speakerId,
    }
  }
  if (observation) {
    return { ...caseExchange(run, claim, earlier, name, t), responderId: targetId }
  }
}

function openQuestionReply(
  run: Run,
  question: TableArgument,
  earlier: readonly TableArgument[],
  name: (id: string) => string,
  t: Translate
) {
  const { speakerId, targetId, tone, basis } = question
  const ownCase = [...earlier]
    .reverse()
    .find((claim) => claim.speakerId === targetId && !claim.stance)
  const kind = basis === 'conversation' ? 'heardMyName' : ownCase ? 'statedCase' : 'undecided'
  return t(voiceLine(run, targetId, speakerId, tone, roundTableQuestionReplies[kind], kind), {
    target: name(ownCase?.targetId ?? targetId),
  })
}

export function tableDialogue(
  run: Run,
  argumentsAtTable: readonly TableArgument[],
  t = formatInvestigationMessage
): TableTurn[] {
  const usedFamilies = new Set<string>()
  const usedLines = new Set<string>()
  const names = new Map(run.seats.map(({ id, name }) => [id, name]))
  const name = (id: string) => names.get(id) ?? t('that guest')
  const activeNpcIds = new Set(
    run.seats.filter(({ exit, id }) => !exit && id !== run.humanId).map(({ id }) => id)
  )
  return argumentsAtTable.flatMap((claim, index) => {
    const { speakerId, targetId, stance, tone, basis, evidence, investigation, exchange } = claim
    if (evidence || investigation || exchange) return []
    const earlier = argumentsAtTable.slice(0, index)
    const context = stance
      ? contextualLine(run, claim, earlier, name, t)
      : { ...caseExchange(run, claim, earlier, name, t), responderId: targetId }
    let argument = context?.opening
    if (!argument) {
      const bank =
        stance === 'defend'
          ? dialogue.defend
          : basis === 'conversation'
            ? dialogue.heardQuestion
            : dialogue.question
      const random = mulberry32(
        run.publicSeed ^ Math.imul(run.day, 1741) ^ hashId(`${speakerId}:${targetId}`)
      )
      const line = pickVariantText(
        bank,
        getCastleVoiceProfile(speakerId),
        usedFamilies,
        0,
        random,
        usedLines
      )
      usedFamilies.add(line.familyId)
      usedLines.add(line.variantId)
      argument = t(line.text, { target: name(targetId) })
    }
    const responderId = context?.responderId ?? targetId
    const reply =
      stance !== 'defend' && activeNpcIds.has(speakerId) && activeNpcIds.has(responderId)
        ? {
            speakerId: responderId,
            targetId: speakerId,
            verb: 'replies to',
            argument: context?.reply ?? openQuestionReply(run, claim, earlier, name, t),
          }
        : undefined
    return [
      {
        speakerId,
        targetId: stance === 'question' ? responderId : targetId,
        verb:
          stance === 'defend'
            ? 'defends'
            : stance === 'question'
              ? 'questions'
              : tone === 'forceful'
                ? 'presses the case against'
                : 'names',
        argument,
        reply,
      },
    ]
  })
}

function answerForCase(run: Run, claim: TableArgument, name: (id: string) => string, t: Translate) {
  const target = name(claim.targetId)
  if (claim.evidence || claim.investigation) {
    return t('I’ve shared the account. Which detail do you want to check?')
  }
  const observation = tableObservation(run, claim.speakerId, claim.targetId)
  if (observation?.kind === 'changed-case') {
    return t(
      '{target} made a case against {topic}, then voted for {guest}. I want to know what changed.',
      {
        target,
        topic: name(observation.topicId),
        guest: name(observation.voteId),
      }
    )
  }
  if (observation?.kind === 'voting-pattern') {
    return t(
      '{target} wrote {topic} before, then {guest}. I wanted to hear why the vote changed.',
      {
        target,
        topic: name(observation.earlierVoteId),
        guest: name(observation.voteId),
      }
    )
  }
  if (observation?.kind === 'vote-against-me') {
    return t('{target} voted for me. I’m asking what they based that on.', { target })
  }
  if (observation?.kind === 'dawn-vote') {
    return t(
      '{guest} voted for {target}. That matters to me, even if it doesn’t tell us why they’re gone.',
      {
        guest: name(observation.departedId),
        target,
      }
    )
  }
  if (observation?.kind === 'stood-up-for') {
    return t('{target} defended {guest}. I want to hear what convinced them.', {
      target,
      guest: name(observation.guestId),
    })
  }
  if (observation?.kind === 'my-vote') {
    return t('My vote for {target} is on the record. I raised it so we could hear their side.', {
      target,
    })
  }
  if (observation) return t('The last ballot is where my doubts started. A vote alone isn’t proof.')
  if (claim.basis === 'conversation') {
    return t('I heard it in private. I’d like a second account before I decide.')
  }
  return t('It’s a hunch so far. I’m asking the room to test it.')
}

export function tableExchangeDialogue(
  run: Run,
  claim: TableArgument,
  previous: readonly TableArgument[],
  t = formatInvestigationMessage
): Speech[] {
  const { speakerId, targetId, stance, tone } = claim
  const name = (id: string) => run.seats.find((seat) => seat.id === id)?.name ?? t('that guest')
  const target = name(targetId)
  const recent = [...previous].reverse()
  const accusation = accusations(previous, targetId).find(
    (argument) => argument.speakerId !== speakerId
  )
  const responder = stance === 'question' && accusation ? accusation.speakerId : targetId
  const theirCase = recent.find((argument) => argument.speakerId === targetId && !argument.stance)
  const read = stance && contextualLine(run, claim, previous, name, t)?.opening
  let question: string
  let reply: string
  if (stance === 'question') {
    question = accusation
      ? t('{accuser}, what makes you suspect {target}?', { accuser: name(responder), target })
      : (read ?? t('{target}, what are you weighing before you vote?', { target }))
    reply = accusation
      ? answerForCase(run, accusation, name, t)
      : theirCase
        ? t('I still have questions for {target}. Has anyone seen something I missed?', {
            target: name(theirCase.targetId),
          })
        : t('I’m still listening. I’d like a reason I can check before I vote.')
  } else if (stance === 'defend') {
    question = read ?? t('Hear {target} out before putting their name down.', { target })
    reply = accusation
      ? t('Thanks. Let’s talk about what actually happened. What are you asking me to explain?')
      : t('I appreciate that. I’m still weighing my vote like everyone else.')
  } else {
    const response = caseExchange(run, claim, previous, name, t)
    question = response.opening
    reply = response.reply
  }

  return [
    {
      speakerId,
      targetId: stance === 'question' ? responder : targetId,
      verb:
        stance === 'defend'
          ? 'defends'
          : stance
            ? 'questions'
            : tone === 'forceful'
              ? 'presses the case against'
              : 'names',
      argument: question,
    },
    { speakerId: responder, targetId: speakerId, verb: 'replies to', argument: reply },
  ]
}
