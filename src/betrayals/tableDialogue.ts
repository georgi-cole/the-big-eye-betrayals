import { getVoiceProfile, pickVariantText } from '../social/interactionVariantBank.ts'
import type { VariantFamily, VoiceTag } from '../social/interactionVariantBank.ts'
import { mulberry32 } from '../store/rng.ts'
import { formatInvestigationMessage } from './investigationRecords.ts'
import { hashId } from './run.ts'
import type { Run, TableArgument } from './run.ts'
import { getSocialView } from './perception.ts'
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
  hunch: pool(
    'hunch',
    [
      'My first name is {target}. I’m putting it out there while there’s still time to talk.',
      'I’m leaning toward {target}. I’d rather say it here and let them answer.',
      '{target} is the name I keep coming back to. I’m willing to hear another one.',
    ],
    [
      'If I had to vote this minute, it would be {target}. I’m still looking for a clearer reason.',
      'I want us to look at {target} before we settle on a name. It’s a read, not proof.',
      'Of the people I’m unsure about, {target} is where I’d start.',
    ],
    [
      'I’ve tried to shake this feeling about {target}. I’d rather be honest about where I’m leaning.',
      'This might be unfair, {target}, but I’ve got doubts I want to talk through.',
      'I’m uneasy about {target}. I don’t want that to turn into a vote without a conversation.',
    ]
  ),
  heardCase: pool(
    'heard-case',
    [
      'Someone raised {target} in private. I think it belongs in this conversation now.',
      'I heard a concern about {target} earlier. I’m putting the name on the table myself.',
      'The talk about {target} is happening anyway. I’d rather have it here.',
    ],
    [
      'A private conversation changed where I rank {target}. I’d like an answer I can weigh here.',
      'I’ve heard concern about {target} outside this room. I won’t count a rumor as evidence.',
      'There’s enough talk about {target} for me to raise it, and I want the room to test the case.',
    ],
    [
      '{target}, I’ve heard a concern in private. I didn’t want you to find out on the ballot.',
      'I was going to keep this to myself, but I’ve heard your name, {target}. Can we talk about it?',
      'Someone I’ve spoken to is uneasy about {target}. I’m uneasy enough to ask about it here.',
    ]
  ),
}

type Translate = typeof formatInvestigationMessage

type Speech = { speakerId: string; targetId: string; verb: string; argument: string }

const accusations = (argumentsAtTable: readonly TableArgument[], targetId: string) =>
  [...argumentsAtTable].reverse().filter((claim) => claim.targetId === targetId && !claim.stance)

function quotedObservation(
  observation: TableObservation,
  target: string,
  name: (id: string) => string,
  t: Translate
) {
  switch (observation.kind) {
    case 'vote-against-me':
      return t('{target}, you wrote my name. Was that your read, or did someone sway you?', {
        target,
      })
    case 'changed-case':
      return t('{target}, you made a case against {topic}, then voted for {guest}. What changed?', {
        target,
        topic: name(observation.topicId),
        guest: name(observation.voteId),
      })
    case 'dawn-vote':
      return t(
        '{guest} voted for {target}, then was gone at dawn. Did anyone hear why they voted that way?',
        {
          guest: name(observation.departedId),
          target,
        }
      )
    case 'my-vote':
      return t('{target}, I voted for you last time. Tell me what you think I missed.', { target })
    case 'voting-pattern':
      return t(
        '{target}, you voted for {topic} earlier and {guest} last time. What tipped you toward the second name?',
        {
          target,
          topic: name(observation.earlierVoteId),
          guest: name(observation.voteId),
        }
      )
    case 'stood-up-for':
      return t('{target}, you stood up for {guest} last time. What made you take their side?', {
        target,
        guest: name(observation.guestId),
      })
    case 'tally':
      return t('{target}, you drew {count} votes last time. Which reason still holds up?', {
        target,
        count: observation.votes,
      })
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
    return tone === 'forceful'
      ? t('{target}, you put my name out there. Say exactly what you saw.', { target })
      : t('{target}, you raised my name. Which part can we actually check?', { target })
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
    return dealtWithTarget
      ? t('I spoke with {target} today. {accuser}, let’s hear their answer before we pile on.', {
          target,
          accuser,
        })
      : t('{accuser}, you’ve made your case. Give {target} a chance to answer.', {
          target,
          accuser,
        })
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
    return basis === 'conversation'
      ? t('I’d heard {target}’s name too. {accuser}, are we working from the same story?', {
          target,
          accuser,
        })
      : t('{accuser}, what would change your mind about {target}?', { target, accuser })
  }
  if (observation) return quotedObservation(observation, target, name, t)
  if (!stance && tone === 'forceful' && basis !== 'conversation') {
    return t('{target}, I have doubts. Give me a reason to look elsewhere.', { target })
  }
}

export function tableDialogue(
  run: Run,
  argumentsAtTable: readonly TableArgument[],
  t = formatInvestigationMessage
): Speech[] {
  const usedFamilies = new Set<string>()
  const usedLines = new Set<string>()
  const names = new Map(run.seats.map(({ id, name }) => [id, name]))
  const name = (id: string) => names.get(id) ?? t('that guest')
  return argumentsAtTable.flatMap((claim, index) => {
    const { speakerId, targetId, stance, tone, basis, evidence, investigation, exchange } = claim
    if (evidence || investigation || exchange) return []
    const context = contextualLine(run, claim, argumentsAtTable.slice(0, index), name, t)
    let argument = context
    if (!argument) {
      const bank =
        stance === 'defend'
          ? dialogue.defend
          : stance === 'question'
            ? basis === 'conversation'
              ? dialogue.heardQuestion
              : dialogue.question
            : basis === 'conversation'
              ? dialogue.heardCase
              : dialogue.hunch
      const random = mulberry32(
        run.publicSeed ^ Math.imul(run.day, 1741) ^ hashId(`${speakerId}:${targetId}`)
      )
      const line = pickVariantText(
        bank,
        getVoiceProfile(speakerId),
        usedFamilies,
        0,
        random,
        usedLines
      )
      usedFamilies.add(line.familyId)
      usedLines.add(line.variantId)
      argument = t(line.text, { target: name(targetId) })
    }
    return [
      {
        speakerId,
        targetId,
        verb:
          stance === 'defend'
            ? 'defends'
            : stance === 'question'
              ? 'questions'
              : tone === 'forceful'
                ? 'presses the case against'
                : 'names',
        argument,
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
  const { speakerId, targetId, stance, tone, basis } = claim
  const name = (id: string) => run.seats.find((seat) => seat.id === id)?.name ?? t('that guest')
  const target = name(targetId)
  const recent = [...previous].reverse()
  const accusation = accusations(previous, targetId).find(
    (argument) => argument.speakerId !== speakerId
  )
  const responder = stance === 'question' && accusation ? accusation.speakerId : targetId
  const theirCase = recent.find((argument) => argument.speakerId === targetId && !argument.stance)
  const read = contextualLine(run, claim, previous, name, t)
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
    question = read ?? t('{target}, I have some doubts. I’d like to hear your side.', { target })
    const observation = tableObservation(run, speakerId, targetId)
    if (observation?.kind === 'changed-case' || observation?.kind === 'voting-pattern') {
      reply = t(
        'I can change my mind when I hear a better case. Which part of the vote bothers you?'
      )
    } else if (observation?.kind === 'dawn-vote') {
      reply = t('I know where they voted. That doesn’t tell us who wanted them gone.')
    } else if (observation?.kind === 'stood-up-for') {
      reply = t(
        'I challenged the case against {guest}. I didn’t promise to back them all season.',
        {
          guest: name(observation.guestId),
        }
      )
    } else if (observation) {
      reply = t('Ask me about a vote and I’ll answer. I don’t want numbers deciding this for us.')
    } else if (basis === 'conversation') {
      reply = t('Tell me what you heard. I can’t answer a rumor you haven’t repeated.')
    } else {
      reply =
        tone === 'forceful'
          ? t('I’ll answer a charge if you make one. Pressing me harder isn’t evidence.')
          : t('What have you actually seen me do? Let’s start there.')
    }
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
