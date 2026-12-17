import { openingContactFollowUp, recordOpeningAnswer } from './firstSeasonOpening.ts'
import { openingLunchFollowUp, welcomeGuests } from './firstSeasonOpeningCopy.ts'
import { hasPersonalAlliance } from './perception.ts'
import { pickVariantText } from '../social/interactionVariantBank.ts'
import type { VariantFamily, VoiceTag } from '../social/interactionVariantBank.ts'
import { SOCIAL_RESOURCE_CALIBRATION as calibration } from '../social/socialResourceCalibration.ts'
import { mulberry32 } from '../store/rng.ts'
import {
  BETRAYER_CONFRONTATION_CHOICES,
  judgeBetrayerReply,
  type BetrayerConfrontation,
  type BetrayerConfrontationChoice,
} from './betrayerConfrontation.ts'
import {
  castleSocialMoment,
  closeCastleMoment,
  completeCastleMomentInLive,
  playCastleChoice,
} from './castleLife.ts'
import { CASTLE_CHOICES } from './castleLifeBank.ts'
import type { CastleChoice } from './castleLifeBank.ts'
import {
  canAskPlayerForNightShield,
  gaveNightShieldToday,
  nightShieldWindowOpen,
  reactionToShieldClaim,
} from './nightShields.ts'
import {
  eligibleBanishmentTargets,
  hashId,
  INCOMING_ANSWERS,
  isCurrentCommand,
  publicNightShieldWinners,
} from './run.ts'
import type {
  CommandToken,
  Contestant,
  IncomingAnswer,
  IncomingResponse,
  Run,
  SocialEntry,
} from './run.ts'
import { respondToShieldFollowUp, shieldFollowUpFor } from './shieldSocial.ts'
import type { ShieldFollowUpAction } from './shieldSocial.ts'
import {
  applySocialMove,
  discussedToday,
  getSocialView,
  hasAlliance,
  hasSocialStrain,
  isKnownConclaveTeammate,
  latestPact,
  rapport,
} from './social.ts'
import { recordSocialWallet } from './socialResources.ts'
import {
  banishmentOpinion,
  opinionChangeCopy,
  opinionVoice,
  type VoteOpinion,
} from './banishmentOpinion.ts'
import { voteOfferId } from './votePlans.ts'
import { publicTableMemory, tableAftermathFor } from './tableConsequences.ts'
import { getCastleVoiceProfile } from './characterPersonality.ts'
import { engagementRead, recordEngagement } from './engagement.ts'
import { applyRoleStrategyReply, recordedRoleStrategy } from './roleCoordination.ts'
import { mediumReturnOpinionCopy, type MediumReturnReason } from './mediumReturnOpinion.ts'
import { roleAdviceCopy } from './roleJudgmentCopy.ts'
import type { RoleAdvice } from './roleJudgment.ts'
import type { RoleStrategyId } from './roleStrategyRules.ts'
import {
  roleStrategyRequest,
  roleStrategyRequestMessage,
  type RoleStrategyRequest,
} from './roleStrategyRules.ts'

type OrdinaryEncounter = 'confidence' | 'alliance' | 'vote-plan'
type EncounterKind =
  | OrdinaryEncounter
  | 'shield-question'
  | 'shield-message'
  | 'shield-gift'
  | 'shield-request'
  | 'castle-moment'
  | 'castle-role-request'
  | 'table-aftermath'
  | 'quiet-castle'
  | 'welcome-breakfast'
export type IncomingAction =
  | IncomingAnswer
  | ShieldFollowUpAction
  | CastleChoice
  | BetrayerConfrontationChoice
  | 'decline'
  | 'acknowledge'
  | 'live-reply'

export type IncomingInteraction = {
  id: string
  kind: EncounterKind
  speaker: Contestant
  target?: Contestant
  text: string
  title?: string
  response?: IncomingResponse
  required?: boolean
  policy?: 'reply-required' | 'acknowledgement-required'
  voteAgreement?: 'current' | 'spent'
  voteOpinion?: VoteOpinion
  coordinatedVote?: boolean
  welcomeBreakfast?: { pact: boolean; explanation: string; wait: string; pactActive: boolean }
  castleMoment?: ReturnType<typeof castleSocialMoment>
  roleRequest?: RoleStrategyRequest
  roleRequestReply?: SocialEntry['roleStrategyReply']
  roleReturnOpinion?: { caseGuest?: Contestant }
  roleRequestAdvice?: {
    lines: string[]
    subject?: Contestant
    previous?: Contestant
    alternative?: Contestant
  }
  shieldFollowUp?: ReturnType<typeof shieldFollowUpFor>
  confrontation?: { reply?: Pick<BetrayerConfrontation, 'choice' | 'outcome'> }
}

export function canDiscussIncomingInLive(interaction: IncomingInteraction) {
  return (
    !interaction.confrontation &&
    interaction.policy !== 'acknowledgement-required' &&
    interaction.kind !== 'welcome-breakfast'
  )
}

export function canFollowUpDiscussedIncoming(interaction: IncomingInteraction) {
  if (interaction.response !== 'discussed-live') return false
  if (interaction.kind === 'vote-plan') return interaction.voteAgreement !== 'spent'
  if (interaction.kind === 'castle-moment') return Boolean(interaction.castleMoment?.options.length)
  return ['alliance', 'castle-role-request', 'shield-question', 'shield-request'].includes(
    interaction.kind
  )
}

export function isCasualLiveIncoming(interaction: IncomingInteraction) {
  return (
    !interaction.required &&
    !interaction.policy &&
    !interaction.confrontation &&
    ['confidence', 'table-aftermath', 'quiet-castle', 'castle-moment'].includes(interaction.kind)
  )
}

function family(
  id: string,
  voiceTags: VoiceTag[],
  texts: string[],
  isFollowUp = false
): VariantFamily {
  return { id, voiceTags, variants: texts.map((text) => ({ text, voiceTags })), isFollowUp }
}

const lines: Record<
  | OrdinaryEncounter
  | 'shield-question'
  | 'visible-night-shield-question'
  | 'vote-change'
  | 'shield-request'
  | 'witnessed-shield-request'
  | 'public-shield-request',
  VariantFamily[]
> = {
  confidence: [
    family(
      'confidence-direct',
      ['direct', 'composed'],
      [
        'Can we take a turn around the gallery? I want to talk away from the rest of the room.',
        'Everyone talks louder when the doors open. I would rather hear what you think one on one.',
      ]
    ),
    family(
      'confidence-warm',
      ['emotional', 'sincere'],
      [
        'I could use a friendly face for a minute. Would you walk with me?',
        'I saw you across the room and figured we could both use a quieter conversation.',
      ]
    ),
    family(
      'confidence-followup',
      ['soft', 'indirect'],
      [
        'I thought about our last conversation. Come sit for a minute?',
        'I meant what I said last time. We should keep talking while we can.',
      ],
      true
    ),
  ],
  alliance: [
    family(
      'alliance-direct',
      ['direct', 'strategic'],
      [
        'I want someone to check my thinking before the next vote. If you can do that for me, I can do it for you.',
        'Let us compare notes before someone else writes our story for us.',
      ]
    ),
    family(
      'alliance-warm',
      ['sincere', 'soft'],
      [
        'It feels easier to talk to you than anyone else here. Would you be willing to look out for each other?',
        'I keep coming back to what you told me. I would like us to work together.',
      ]
    ),
  ],
  'vote-plan': [
    family(
      'vote-direct',
      ['direct', 'strategic'],
      [
        'I am leaning toward {target}. If you see the same thing I do, we can go into the vote together.',
        'I want to vote for {target}. I am telling you first because I could use a second voice.',
      ]
    ),
    family(
      'vote-warm',
      ['emotional', 'indirect'],
      [
        'I could be missing something, but I keep coming back to {target}. Would you put your name beside mine?',
        'I have not told anyone else this yet. I think we should look at {target} together.',
      ]
    ),
    family(
      'vote-followup',
      ['soft', 'indirect'],
      [
        'I kept turning over what we talked about. For me, it still comes down to {target}. Are you with me?',
        'We agreed to keep each other in the loop. The name I keep hearing is {target}. I am considering it.',
      ],
      true
    ),
  ],
  'vote-change': [
    family(
      'vote-change-direct',
      ['direct', 'strategic'],
      [
        '{previous} is safe. We promised each other a vote, so let’s talk about {target}.',
        'Our plan for {previous} is off the table. I’d like to move the vote to {target}.',
      ]
    ),
    family(
      'vote-change-quiet',
      ['soft', 'indirect'],
      [
        'Now that {previous} is protected, what do you think of {target}? I wanted to ask you first.',
      ]
    ),
  ],
  'shield-request': [
    family(
      'shield-request-direct',
      ['direct', 'strategic'],
      [
        'If you picked up a Night Shield, would you trust me with it tonight?',
        'If you came away with a shield and can spare it, I could use it tonight.',
      ]
    ),
    family(
      'shield-request-quiet',
      ['sincere', 'soft'],
      ['If you won a Night Shield, would you consider passing it to me?']
    ),
  ],
  'witnessed-shield-request': [
    family(
      'witnessed-shield-request',
      ['direct', 'strategic'],
      [
        'I saw you take a Night Shield when the others were leaving. I’ll keep it to myself. If you still have it, would you pass it to me?',
        'I caught a glimpse when you picked up your shield. Your secret is safe with me. Any chance you could spare it?',
      ]
    ),
    family(
      'witnessed-shield-request-quiet',
      ['sincere', 'soft'],
      [
        'I was close enough to see you collect a shield. I haven’t told anyone. Would you let me hold it tonight?',
        'I saw the shield go into your hand. I’ll let you decide who else knows. Could I borrow it for tonight?',
      ]
    ),
  ],
  'public-shield-request': [
    family(
      'public-shield-request',
      ['direct', 'strategic'],
      [
        'I saw your name on the Safety results. If you still have the shield, would you give it to me?',
        'We all saw you win a Night Shield. If you’re willing to part with it, I could use it tonight.',
      ]
    ),
  ],
  'shield-question': [
    family(
      'shield-direct',
      ['direct', 'strategic'],
      [
        'Before we vote, do you have a Night Shield?',
        'If things go badly tonight, are you covered? Did you get a Night Shield?',
      ]
    ),
    family(
      'shield-private',
      ['sincere', 'indirect'],
      [
        'Can I ask you something in private? Are you holding one of the Night Shields?',
        'It’s hard to tell who’s safe tonight. Do you have a Night Shield?',
      ]
    ),
  ],
  'visible-night-shield-question': [
    family(
      'visible-night-shield-direct',
      ['direct', 'strategic'],
      [
        'I saw you win a Night Shield. Are you keeping it for tonight?',
        'You won a shield out there. Do you still have it?',
      ]
    ),
    family(
      'visible-night-shield-private',
      ['sincere', 'indirect'],
      [
        'Can I ask you something in private? Did you keep the Night Shield you won?',
        'I saw you win a shield. Between us, are you still covered tonight?',
      ]
    ),
  ],
}

const conclaveTeammateLines: Record<keyof typeof lines, VariantFamily[]> = {
  confidence: [
    family(
      'conclave-check-in',
      ['composed', 'strategic'],
      [
        'The others are starting to compare stories. Walk with me. I want to know what they think they know about us.',
        'We can talk freely here. Have you heard anyone getting close to our names?',
      ]
    ),
  ],
  alliance: [
    family(
      'conclave-alliance',
      ['direct', 'strategic'],
      [
        'We already share a secret. I want us to make a separate pact about how we cover for each other in the daytime.',
        'Let’s make a pact for when we leave the Conclave. We need to know how far we will go to back each other in front of the others.',
      ]
    ),
  ],
  'vote-plan': [
    family(
      'conclave-vote',
      ['composed', 'strategic'],
      [
        'I am leaning toward {target}. If we both vote that way, let’s give separate reasons so no one links us.',
        'I want to vote for {target}. Can you make your own case for it without drawing attention to us?',
      ]
    ),
  ],
  'vote-change': [
    family(
      'conclave-vote-change',
      ['direct', 'strategic'],
      [
        '{previous} is safe. Let’s switch to {target} and make sure no one hears the same reason from both of us.',
      ]
    ),
  ],
  'shield-request': [
    family(
      'conclave-shield-request',
      ['direct', 'strategic'],
      [
        'If you have a Night Shield to spare, I could offer it to someone who might back us at the Table.',
      ]
    ),
  ],
  'witnessed-shield-request': [
    family(
      'conclave-witnessed-shield-request',
      ['direct', 'strategic'],
      [
        'I saw you pick up your shield. I’ll keep that between us. If you can spare it, I could use it to win someone over before the vote.',
        'I was there when you took the shield. I’ll keep quiet. Could you pass it to me so I can offer someone a reason to back us?',
      ]
    ),
  ],
  'public-shield-request': [
    family(
      'conclave-public-shield-request',
      ['direct', 'strategic'],
      [
        'Everyone saw you win. If you still have the shield, could you pass it to me? I could use it to win someone over before the vote.',
      ]
    ),
  ],
  'shield-question': [
    family(
      'conclave-shield-question',
      ['composed', 'strategic'],
      ['Do you have a Night Shield we can use to win someone over? Let’s keep the handoff quiet.']
    ),
  ],
  'visible-night-shield-question': [
    family(
      'conclave-visible-shield-question',
      ['composed', 'strategic'],
      [
        'Everyone saw you win a Night Shield. Do you still have it? It could buy us a little trust if you pass it on.',
      ]
    ),
  ],
}

function linesFor(run: Run, guestId: string, kind: keyof typeof lines) {
  return (isKnownConclaveTeammate(run, guestId) ? conclaveTeammateLines : lines)[kind]
}

function shieldInteractions(run: Run): IncomingInteraction[] {
  if (
    ![
      'shield-deals',
      'round-table',
      'table-reveal',
      'cocktail',
      'night',
      'night-resolved',
    ].includes(run.phase)
  )
    return []
  const guests = new Map(run.seats.map((seat) => [seat.id, seat]))
  const messages: IncomingInteraction[] = []
  for (const entry of run.social) {
    if (entry.day !== run.day || entry.recipientId !== run.humanId) continue
    const seat = guests.get(entry.actorId)
    if (!seat) continue
    let text: string
    switch (entry.kind) {
      case 'shield-gift':
        text = 'I’ve given you one of my Night Shields. It’s yours for tonight.'
        if (entry.reaction === 'uncertain' || entry.reaction === 'backfired') {
          text = 'I know I said I had no Night Shield earlier. Here. Take this one.'
        }
        break
      case 'shield-claim':
        text = 'Between us, I have a Night Shield.'
        break
      case 'shield-deny':
        text = 'I wanted you to know I don’t have a Night Shield.'
        break
      case 'shield-tip': {
        const subject = guests.get(entry.suspectId ?? '')
        if (!subject) continue
        text = `I heard ${subject.name} ${entry.shieldReply === 'has' ? 'might have' : 'might be without'} a Night Shield.`
        break
      }
      default:
        continue
    }
    const id = `${entry.day}:shield-note:${messages.length + 1}`
    messages.push({
      id,
      kind: entry.kind === 'shield-gift' ? 'shield-gift' : 'shield-message',
      ...(entry.kind === 'shield-gift' && run.phase === 'shield-deals' && run.dayFlow?.castleDay
        ? { required: true, policy: 'acknowledgement-required' as const }
        : {}),
      speaker: { id: seat.id, name: seat.name, portrait: seat.portrait },
      text,
      response: run.incomingResponses?.[id],
      ...(entry.kind === 'shield-claim' && { shieldFollowUp: shieldFollowUpFor(run, seat.id) }),
    })
  }

  if (!nightShieldWindowOpen(run)) return messages
  const standings = run.private.safetyStandings
  const requestId = standings?.requestId
  const requester = run.phase === 'shield-deals' && guests.get(requestId ?? '')
  const requestKey = `${run.day}:shield-request`
  const reply = run.incomingResponses?.[requestKey]
  if (
    requester &&
    !requester.exit &&
    (reply ||
      (run.private.nightShieldIds.includes(run.humanId) &&
        canAskPlayerForNightShield(run, requester.id)))
  ) {
    return [
      ...messages,
      {
        id: requestKey,
        kind: 'shield-request',
        required: run.dayFlow?.castleDay,
        speaker: requester,
        text: phaseLine(
          run,
          requester.id,
          standings?.requestSawAward
            ? 'witnessed-shield-request'
            : publicNightShieldWinners(run).includes(run.humanId)
              ? 'public-shield-request'
              : 'shield-request'
        ),
        response: reply,
      },
    ]
  }

  const id = `${run.day}:shield-question`
  const response = run.incomingResponses?.[id]
  if (run.immunityId === run.humanId && !response) return messages

  const random = mulberry32(run.publicSeed ^ Math.imul(run.day, 6733))
  const earlier = run.social.filter(({ day }) => day < run.day)
  const contact = run.seats
    .filter(({ id, exit }) => !exit && id !== run.humanId)
    .map((seat) => ({ seat, initiative: random() + rapport(earlier, seat.id, run.humanId) * 0.55 }))
    .sort((a, b) => b.initiative - a.initiative)[0]?.seat
  if (
    !contact ||
    (!response &&
      (gaveNightShieldToday(run.social, contact.id, run.humanId, run.day) ||
        gaveNightShieldToday(run.social, run.humanId, contact.id, run.day)))
  )
    return messages
  const question = publicNightShieldWinners(run).includes(run.humanId)
    ? 'visible-night-shield-question'
    : 'shield-question'
  const { text } = pickVariantText(
    linesFor(run, contact.id, question),
    getCastleVoiceProfile(contact.id),
    new Set(),
    0,
    random
  )
  return [
    ...messages,
    {
      id,
      kind: 'shield-question',
      speaker: { id: contact.id, name: contact.name, portrait: contact.portrait },
      text,
      response,
    },
  ]
}

function phaseLine(run: Run, id: string, kind: keyof typeof lines) {
  return pickVariantText(
    linesFor(run, id, kind),
    getCastleVoiceProfile(id),
    new Set(),
    0,
    mulberry32(run.publicSeed ^ Math.imul(run.day, 17137) ^ hashId(id))
  ).text
}

function afterImmunityInteractions(run: Run): IncomingInteraction[] {
  const plans = run.votePlans
  if (!plans || plans.day !== run.day) return []
  const eligible = eligibleBanishmentTargets(run, run.humanId)
  const guest = (id?: string) => run.seats.find((seat) => seat.id === id && !seat.exit)
  const previous = guest(plans.previousTargetId)
  return plans.contacts.flatMap(({ speakerId, targetId, voteOpinion }, index) => {
    const speaker = guest(speakerId)
    const target = guest(targetId)
    if (!speaker || (targetId && (!target || !eligible.includes(targetId)))) return []
    const id = voteOfferId(run, index)
    const kind = target ? 'vote-plan' : 'confidence'
    const pact = latestPact(run.social, run.humanId, speakerId, run.day)
    const replacement = plans.kind === 'change' && run.dayFlow?.castleDay && pact?.suspectId
    const savedCounter = Boolean(
      target &&
      pact?.actorId === run.humanId &&
      pact.suspectId &&
      pact.suspectId !== target.id &&
      pact.suspectId !== plans.previousTargetId &&
      eligible.includes(pact.suspectId)
    )
    const explainedChange = opinionChangeCopy(
      voteOpinion?.change,
      opinionVoice({ day: run.day, actorId: speakerId, recipientId: run.humanId })
    )
    const oldTarget =
      guest(voteOpinion?.previousId) ??
      run.seats.find(({ id }) => id === voteOpinion?.previousId) ??
      previous
    const text =
      explainedChange ?? phaseLine(run, speakerId, plans.kind === 'change' ? 'vote-change' : kind)
    return [
      {
        id,
        kind,
        required: Boolean(
          run.dayFlow?.castleDay &&
          plans.kind === 'change' &&
          target &&
          (!replacement || !eligible.includes(replacement))
        ),
        speaker,
        target,
        voteOpinion,
        title:
          plans.kind === 'change'
            ? 'Change of Plan'
            : plans.kind === 'offers'
              ? 'Two Offers'
              : undefined,
        text: text
          .replace('{previous}', () => oldTarget?.name ?? 'Our first pick')
          .replace('{subject}', () => target?.name ?? 'that guest')
          .replace('{target}', () => target?.name ?? 'that guest'),
        response: run.incomingResponses?.[id] ?? (savedCounter ? 'countered' : undefined),
      },
    ]
  })
}

/** Rebuild a day's delivery slots from the same public state after a reload or response. */
function ordinaryIncomingInteractions(run: Run): IncomingInteraction[] {
  if (!run.seats.some(({ id, exit }) => id === run.humanId && !exit)) return []
  if (run.phase === 'after-immunity') return afterImmunityInteractions(run)
  const afternoon = run.phase === 'social' && run.dayFlow?.castleDay
  const offers = run.dayFlow ? afterImmunityInteractions(run) : []
  const messages = [
    ...shieldInteractions(run),
    ...offers.filter(({ response }) => afternoon || response),
  ]
  if (run.phase !== 'social') return messages

  const random = mulberry32(run.publicSeed ^ Math.imul(run.day, 641) ^ 0x86273)
  const earlier = run.social.filter(({ day }) => day < run.day)
  const earlierRun = { ...run, social: earlier }
  const active = run.seats.filter(({ id, exit }) => id !== run.humanId && !exit)
  const aftermath = active.map((speaker) => ({
    speaker,
    reaction: tableAftermathFor(earlierRun, speaker.id),
  }))
  const ballots = run.lastTable?.blind === false ? run.lastTable.revealedBallots : undefined
  const ballotTarget = (id: string) => {
    const targetId = ballots?.find(({ voterId }) => voterId === id)?.targetId
    return run.seats.find(({ id }) => id === targetId)
  }
  const explanation = aftermath
    .map(({ speaker, reaction }) => ({
      speaker,
      reaction,
      teammate: isKnownConclaveTeammate(run, speaker.id),
      ...publicTableMemory(earlier, run.humanId, speaker.id, run.day - 1, run.day - 1),
    }))
    .filter(
      ({ reaction, teammate, spoke, voted }) =>
        reaction === 'explain' || (teammate && spoke && voted)
    )
    .sort((left, right) => right.strain - left.strain)[0]
  if (explanation) {
    const { speaker, teammate, voted } = explanation
    const id = `${run.day}:table-aftermath:${run.seats.indexOf(speaker) + 1}`
    const reply = run.private.betrayerConfrontations?.find(
      (record) => record.day === run.day && record.guestId === speaker.id
    )
    messages.push({
      id,
      kind: 'table-aftermath',
      speaker,
      target: ballotTarget(speaker.id),
      text: teammate
        ? 'Can we talk about yesterday? I want to know if that was the plan or if I need to watch my back with you.'
        : voted
          ? 'You put my name down yesterday. I’m telling you I’m Loyal. Ask me how I came to my vote.'
          : 'I thought about what you said at the Table. There is a side of it you did not hear.',
      response: run.incomingResponses?.[id],
      confrontation: teammate
        ? { reply: reply && { choice: reply.choice, outcome: reply.outcome } }
        : undefined,
    })
  }
  if (!explanation) {
    const followUp = active.find((speaker) => {
      const memory = publicTableMemory(earlier, speaker.id, run.humanId, run.day - 1, run.day - 1)
      return memory.voted && memory.strain > 0.1
    })
    if (followUp) {
      const id = `${run.day}:table-aftermath:${run.seats.indexOf(followUp) + 1}`
      messages.push({
        id,
        kind: 'table-aftermath',
        speaker: followUp,
        target: ballotTarget(followUp.id),
        text: 'I wrote your name down yesterday. If you have a minute, I want to tell you why.',
        response: run.incomingResponses?.[id],
      })
    } else {
      const anObserver = active.find(({ id }) => engagementRead(run, id))
      const read = anObserver && engagementRead(run, anObserver.id)
      if (anObserver && read) {
        const id = `${run.day}:quiet-castle:${run.seats.indexOf(anObserver) + 1}`
        messages.push({
          id,
          kind: 'quiet-castle',
          speaker: anObserver,
          text:
            read.observation === 'forfeited'
              ? 'You sat out of the challenge. Were you saving your strength, or did you feel safe already?'
              : 'We keep missing each other. Do you want some space, or are you keeping your plans close?',
          response: run.incomingResponses?.[id],
        })
      }
    }
  }
  const speakers = aftermath
    .filter(
      ({ speaker, reaction }) =>
        !messages.some(
          (message) =>
            message.speaker.id === speaker.id &&
            (message.kind === 'table-aftermath' || message.kind === 'quiet-castle')
        ) &&
        reaction !== 'distance' &&
        reaction !== 'revenge'
    )
    .map(({ speaker }) => {
      const trust = rapport(earlier, run.humanId, speaker.id)
      return { speaker, trust, initiative: random() + trust * 0.4 }
    })
    .filter(({ trust }) => !afternoon || trust >= 0.12)
    .sort((first, second) => second.initiative - first.initiative)
  const count = afternoon || run.options.realityMode === 'off' ? 1 : 2

  const ordinary = speakers.slice(0, count).map(({ speaker, trust }, index) => {
    const id = `${run.day}:${run.phase}:${index + 1}`
    const prior = getSocialView(earlierRun, speaker.id)
    const hasTalked = prior.some(
      ({ actorId, recipientId }) => actorId === run.humanId || recipientId === run.humanId
    )
    let kind: OrdinaryEncounter = 'confidence'
    if (index === 1) kind = 'vote-plan'
    else if (trust >= 0.12 && !hasAlliance(earlier, run.humanId, speaker.id)) kind = 'alliance'

    const candidates = active.filter(({ id }) => id !== speaker.id)
    const opinion =
      kind === 'vote-plan'
        ? banishmentOpinion(
            earlierRun,
            speaker.id,
            candidates.map(({ id }) => id)
          )
        : undefined
    const target = candidates.find(({ id }) => id === opinion?.suspectId)
    if (kind === 'vote-plan' && !target) kind = 'confidence'
    const voice = getCastleVoiceProfile(speaker.id)
    const { text } = pickVariantText(
      linesFor(run, speaker.id, kind),
      voice,
      new Set(),
      Number(hasTalked),
      random
    )
    const changed = opinionChangeCopy(
      opinion?.voteOpinion.change,
      opinionVoice({ day: run.day, actorId: speaker.id, recipientId: run.humanId })
    )
    const previous = run.seats.find(({ id }) => id === opinion?.voteOpinion.previousId)
    return {
      id,
      kind,
      speaker: { id: speaker.id, name: speaker.name, portrait: speaker.portrait },
      target: target && { id: target.id, name: target.name, portrait: target.portrait },
      voteOpinion: opinion?.voteOpinion,
      text: (changed ?? text)
        .replace('{target}', () => target?.name ?? 'that guest')
        .replace('{subject}', () => target?.name ?? 'that guest')
        .replace('{previous}', () => previous?.name ?? 'Our first pick'),
      response: run.incomingResponses?.[id],
    }
  })
  return [...messages, ...ordinary]
}

function roleRequestId(day: number, guestId: string, strategyId: string) {
  return `${day}:castle-role-request:${guestId}:${strategyId}`
}

function roleRequestGuest({ id, name, portrait }: Contestant): Contestant {
  return { id, name, portrait }
}

function mediumRequestOpinion(run: Run, reason: MediumReturnReason | undefined) {
  if (!reason) return
  const caseGuest =
    reason.kind === 'record' ? run.seats.find(({ id }) => id === reason.caseId) : undefined
  return {
    text: mediumReturnOpinionCopy(reason),
    roleReturnOpinion: { caseGuest: caseGuest ? roleRequestGuest(caseGuest) : undefined },
  }
}

function incomingRoleAdvice(run: Run, id: RoleStrategyId, guestId: string, advice?: RoleAdvice) {
  if (!advice) return
  const subject = run.seats.find(({ id }) => id === advice.subjectId)
  const previous = run.seats.find(({ id }) => id === advice.previousId)
  const alternative = run.seats.find(({ id }) => id === advice.alternativeId)
  return {
    lines: roleAdviceCopy(id, advice, guestId),
    subject: subject ? roleRequestGuest(subject) : undefined,
    previous: previous ? roleRequestGuest(previous) : undefined,
    alternative: alternative ? roleRequestGuest(alternative) : undefined,
  }
}

function incomingRoleRequests(run: Run): IncomingInteraction[] {
  if (
    !run.options.castleRoles ||
    run.presentation?.length ||
    !run.seats.some(({ id, exit }) => id === run.humanId && !exit)
  )
    return []

  const responses = Object.entries(run.incomingResponses ?? {}).filter(([id]) =>
    id.startsWith(`${run.day}:castle-role-request:`)
  )
  const resolved = responses.find(([, response]) => response !== 'discussed-live')
  if (resolved) {
    const [id, response] = resolved
    const receipt = run.social.find(
      (entry) =>
        entry.kind === 'castle-role-strategy' &&
        entry.actorId === run.humanId &&
        entry.roleStrategyId &&
        entry.roleStrategyReply &&
        id === roleRequestId(entry.day, entry.recipientId, entry.roleStrategyId)
    )
    const speaker = run.seats.find(({ id }) => id === receipt?.recipientId)
    if (!speaker || !receipt?.roleStrategyId) return []
    const target = run.seats.find(({ id }) => id === receipt.suspectId)
    return [
      {
        id,
        kind: 'castle-role-request',
        speaker: roleRequestGuest(speaker),
        target: target ? roleRequestGuest(target) : undefined,
        text:
          roleStrategyRequestMessage(receipt.roleStrategyId) ??
          'They approached you privately about your Castle Role.',
        response,
        roleRequestReply: receipt.roleStrategyReply,
        roleRequestAdvice: incomingRoleAdvice(
          run,
          receipt.roleStrategyId,
          speaker.id,
          receipt.roleStrategyJudgment
        ),
        ...mediumRequestOpinion(run, receipt.roleStrategyReturnReason),
      },
    ]
  }

  const discussedId = responses.find(([, response]) => response === 'discussed-live')?.[0]
  const next = run.seats
    .filter(({ id, exit }) => id !== run.humanId && !exit)
    .flatMap((speaker) => {
      const roleRequest = roleStrategyRequest(run, speaker.id)
      return roleRequest &&
        (!discussedId || roleRequestId(run.day, speaker.id, roleRequest.id) === discussedId) &&
        !recordedRoleStrategy(run, speaker.id, roleRequest.id)
        ? [{ speaker, roleRequest, trust: rapport(run.social, speaker.id, run.humanId) }]
        : []
    })
    .sort(
      (a, b) =>
        Number(Boolean(b.roleRequest.priority)) - Number(Boolean(a.roleRequest.priority)) ||
        b.trust - a.trust ||
        a.speaker.id.localeCompare(b.speaker.id)
    )[0]
  if (!next) return []
  const { speaker, roleRequest } = next
  const target = run.seats.find(({ id }) => id === roleRequest.suggestedId)
  const id = roleRequestId(run.day, speaker.id, roleRequest.id)
  return [
    {
      id,
      kind: 'castle-role-request',
      speaker: roleRequestGuest(speaker),
      target: target ? roleRequestGuest(target) : undefined,
      text: roleRequest.message,
      response: run.incomingResponses?.[id],
      roleRequest,
      roleRequestAdvice: incomingRoleAdvice(run, roleRequest.id, speaker.id, roleRequest.advice),
      ...mediumRequestOpinion(run, roleRequest.returnReason),
    },
  ]
}

export function getIncomingInteractions(
  run: Run,
  t?: Parameters<typeof castleSocialMoment>[1]
): IncomingInteraction[] {
  if (run.phase === 'round-table') return []
  const ordinary = ordinaryIncomingInteractions(run).map((interaction): IncomingInteraction => {
    const { kind, target, speaker, response } = interaction
    if (kind !== 'vote-plan' || !target)
      return interaction.required && !interaction.policy
        ? { ...interaction, policy: 'reply-required' }
        : interaction
    const encounter: IncomingInteraction = {
      ...interaction,
      ...(interaction.required ? { policy: 'reply-required' } : {}),
      ...(isKnownConclaveTeammate(run, speaker.id) ? { coordinatedVote: true } : {}),
    }
    if (response && response !== 'discussed-live') return encounter
    const pact = latestPact(run.social, run.humanId, speaker.id, run.day)
    if (pact?.suspectId === target.id) return { ...encounter, voteAgreement: 'current' }
    const blocked = discussedToday(
      run.social,
      { kind, actorId: run.humanId, recipientId: speaker.id },
      run.day,
      true
    )
    return blocked ? { ...encounter, voteAgreement: 'spent' } : encounter
  })
  const welcome = openingContactFollowUp(run)
  const messages = [...ordinary, ...incomingRoleRequests(run)]
  if (welcome) {
    const { speaker, contact, intention, id, required, afterChallenge } = welcome
    const copy = welcomeGuests[contact]
    const response = run.incomingResponses?.[id]
    const alreadyOfferedPact = afterChallenge && run.firstSeasonOpening?.pactGuest !== undefined
    messages.unshift({
      id,
      kind: 'welcome-breakfast',
      speaker,
      response,
      title: afterChallenge ? 'Over lunch' : 'At breakfast',
      text: afterChallenge
        ? alreadyOfferedPact
          ? openingLunchFollowUp.afterPactOffer
          : openingLunchFollowUp[intention]
        : copy.breakfast[intention],
      required,
      policy: required ? 'reply-required' : undefined,
      welcomeBreakfast: {
        pact: intention === 'accept' && !alreadyOfferedPact,
        explanation: copy.explanation,
        wait: copy.wait,
        pactActive: hasPersonalAlliance(run.social, speaker.id, run.humanId),
      },
    })
  }
  const castleMoment = castleSocialMoment(run, t)
  const speaker = castleMoment && run.seats.find(({ id }) => id === castleMoment.guestId)
  if (!castleMoment || !speaker) return messages
  const moment: IncomingInteraction = {
    id: castleMoment.id,
    kind: 'castle-moment',
    title: castleMoment.title,
    speaker,
    text: castleMoment.opening,
    castleMoment,
    required: castleMoment.required,
    policy: castleMoment.required ? 'reply-required' : undefined,
    response:
      castleMoment.response === 'live'
        ? 'discussed-live'
        : castleMoment.response === 'passed'
          ? 'dismiss'
          : castleMoment.response
            ? 'engage'
            : undefined,
  }
  return [moment, ...messages].sort(
    (a, b) =>
      Number(Boolean(b.required && !b.response)) - Number(Boolean(a.required && !a.response))
  )
}

export function resolveIncomingVoteCounter(before: Run, after: Run, interactionId?: string): Run {
  if (before === after || !interactionId) return after
  const encounter = getIncomingInteractions(before).find(({ id }) => id === interactionId)
  if (
    encounter?.kind !== 'vote-plan' ||
    (encounter.response && encounter.response !== 'discussed-live') ||
    !encounter.target
  )
    return after
  const originalTarget = encounter.target.id
  const counter = after.social
    .slice(before.social.length)
    .some(
      ({ kind, actorId, recipientId, suspectId }) =>
        kind === 'vote-plan' &&
        actorId === before.humanId &&
        recipientId === encounter.speaker.id &&
        suspectId &&
        suspectId !== originalTarget
    )
  return counter
    ? { ...after, incomingResponses: { ...after.incomingResponses, [interactionId]: 'countered' } }
    : after
}

export function hasRequiredIncoming(run: Run) {
  return (
    !!run.dayFlow?.castleDay &&
    getIncomingInteractions(run).some(({ required, response }) => required && !response)
  )
}

function isPersonalInvitation(encounter: IncomingInteraction) {
  return (
    (!encounter.required &&
      (encounter.kind === 'confidence' ||
        encounter.kind === 'alliance' ||
        (encounter.kind === 'castle-moment' &&
          encounter.castleMoment?.options.some(({ shortfall }) => !shortfall)) ||
        encounter.kind === 'quiet-castle')) ||
    encounter.kind === 'welcome-breakfast'
  )
}

export function settleOptionalContacts(run: Run) {
  const notes = getIncomingInteractions(run).flatMap((encounter) =>
    !encounter.response && isPersonalInvitation(encounter)
      ? [
          {
            source: encounter.id,
            guestId: encounter.speaker.id,
            day: run.day,
            kind: 'passed' as const,
          },
        ]
      : []
  )
  return recordEngagement(run, notes)
}

function recordContact(run: Run, encounter: IncomingInteraction, passed: boolean) {
  if (!isPersonalInvitation(encounter)) return run
  return recordEngagement(run, [
    {
      source: encounter.id,
      guestId: encounter.speaker.id,
      day: run.day,
      kind: passed ? 'passed' : 'talked',
    },
  ])
}

function responseEntry(
  run: Run,
  encounter: IncomingInteraction,
  answer: IncomingAnswer
): SocialEntry | undefined {
  const { kind, speaker, target } = encounter
  const participants = { day: run.day, actorId: speaker.id, recipientId: run.humanId }
  if (kind === 'shield-question') {
    const entry: SocialEntry = {
      ...participants,
      kind: 'ask-shield',
      shieldReply: answer === 'engage' ? 'has' : answer === 'listen' ? 'none' : 'private',
    }
    const reaction = reactionToShieldClaim(run, entry)
    return reaction ? { ...entry, reaction } : entry
  }
  if (answer === 'dismiss' || kind === 'shield-message' || kind === 'shield-gift') return
  if (kind === 'vote-plan' && target) {
    if (answer !== 'engage') {
      if (encounter.coordinatedVote) return
      return {
        ...participants,
        kind: 'question',
        suspectId: target.id,
        voteOpinion: encounter.voteOpinion,
      }
    }
    if (encounter.voteAgreement === 'current') return
    return {
      ...participants,
      kind: 'vote-plan',
      suspectId: target.id,
      accepted: true,
      voteOpinion: encounter.voteOpinion,
    }
  }
  if (answer === 'listen') return
  if (kind === 'table-aftermath')
    return hasSocialStrain(run.social, speaker.id, run.humanId)
      ? { ...participants, kind: 'mend-fences', reaction: 'repaired' }
      : undefined
  if (kind === 'quiet-castle') return { ...participants, kind: 'rapport' }
  if (kind === 'confidence') return { ...participants, kind: 'rapport' }
  if (!hasAlliance(run.social, speaker.id, run.humanId)) {
    return { ...participants, kind: 'alliance', accepted: true }
  }
}

export function respondToIncomingInteraction(
  run: Run,
  token: CommandToken,
  interactionId: string,
  answer: IncomingAction
): Run {
  if (!isCurrentCommand(run, token)) return run
  const encounter = getIncomingInteractions(run).find(({ id }) => id === interactionId)
  if (!encounter || run.presentation?.length) return run
  if (answer === 'live-reply') {
    if (encounter.response || !canDiscussIncomingInLive(encounter)) return run
    if (encounter.kind === 'castle-moment') {
      const next = completeCastleMomentInLive(run, interactionId)
      return next === run ? run : recordContact(next, encounter, false)
    }
    if (!isCasualLiveIncoming(encounter)) {
      return recordContact(
        {
          ...run,
          revision: run.revision + 1,
          incomingResponses: { ...run.incomingResponses, [interactionId]: 'discussed-live' },
        },
        encounter,
        false
      )
    }
    answer = 'listen'
  }
  if (encounter.policy === 'acknowledgement-required') {
    if (answer !== 'acknowledge' || encounter.response) return run
    return {
      ...run,
      revision: run.revision + 1,
      incomingResponses: { ...run.incomingResponses, [interactionId]: 'engage' },
    }
  }
  if (answer === 'dismiss' && encounter.required) return run
  if (answer === 'decline' && !encounter.required) return run
  if (answer === 'acknowledge') return run
  if (encounter.confrontation) {
    const choice = BETRAYER_CONFRONTATION_CHOICES.find((choice) => choice === answer)
    if (!choice || encounter.response || encounter.confrontation.reply || run.presentation?.length)
      return run
    const { id: guestId } = encounter.speaker
    const reply = judgeBetrayerReply(run, guestId, choice)
    const entry: SocialEntry | undefined =
      reply.outcome === 'pretended'
        ? undefined
        : {
            day: run.day,
            actorId: run.humanId,
            recipientId: guestId,
            kind: 'mend-fences',
            reaction: reply.outcome === 'believed' ? 'repaired' : 'backfired',
          }
    return {
      ...run,
      revision: run.revision + 1,
      private: {
        ...run.private,
        betrayerConfrontations: [...(run.private.betrayerConfrontations ?? []), reply],
      },
      social: entry ? [...run.social, entry] : run.social,
      incomingResponses: { ...run.incomingResponses, [interactionId]: 'engage' },
    }
  }
  if (encounter.kind === 'castle-moment') {
    if (
      encounter.response &&
      (!canFollowUpDiscussedIncoming(encounter) || answer === 'dismiss' || answer === 'decline')
    )
      return run
    if (answer === 'dismiss' || answer === 'decline')
      return recordContact(
        { ...closeCastleMoment(run), revision: run.revision + 1 },
        encounter,
        true
      )
    const choice = CASTLE_CHOICES.find((choice) => choice === answer)
    const next = choice ? playCastleChoice(run, token, choice) : run
    return next === run ? next : recordContact(next, encounter, false)
  }
  if (answer === 'request-shield' || answer === 'ask-shield-plans') {
    if (!encounter.shieldFollowUp || encounter.response === 'dismiss') return run
    const next = respondToShieldFollowUp(run, encounter.speaker.id, answer)
    if (next === run || encounter.response) return next
    return {
      ...next,
      incomingResponses: { ...next.incomingResponses, [interactionId]: 'engage' },
    }
  }
  const reply = INCOMING_ANSWERS.find(
    (reply) => reply === (answer === 'decline' ? 'dismiss' : answer)
  )
  const canFollowUp =
    canFollowUpDiscussedIncoming(encounter) &&
    (encounter.kind !== 'vote-plan' || reply === 'engage')
  if (
    !reply ||
    (encounter.response && !canFollowUp) ||
    (reply === 'engage' && encounter.voteAgreement === 'spent')
  )
    return run
  if (encounter.kind === 'castle-role-request') {
    const request = encounter.roleRequest
    if (!request || (reply === 'listen' && !request.promise)) return run
    const decision =
      reply === 'dismiss'
        ? 'decline'
        : reply === 'engage' && request.promise
          ? 'promise'
          : 'consider'
    const next = applyRoleStrategyReply(run, token, encounter.speaker.id, request, decision)
    return next === run
      ? run
      : { ...next, incomingResponses: { ...next.incomingResponses, [interactionId]: reply } }
  }
  if (encounter.kind === 'shield-request') {
    if (answer === 'listen') return run
    const next =
      answer === 'engage'
        ? applySocialMove(
            run,
            token,
            {
              actorId: run.humanId,
              recipientId: encounter.speaker.id,
              kind: 'shield-gift',
            },
            true
          )
        : run
    if (answer === 'engage' && next === run) return run
    return {
      ...next,
      revision: run.revision + 1,
      incomingResponses: { ...run.incomingResponses, [interactionId]: reply },
    }
  }
  if (encounter.kind === 'welcome-breakfast') {
    const welcome = encounter.welcomeBreakfast
    const expectedPhase =
      run.firstSeasonOpening?.hallMurder === 'revealed' ? 'after-immunity' : 'dawn'
    if (!welcome || run.phase !== expectedPhase || run.day !== 1) return run
    const createsPact = reply === 'engage' && welcome.pact && !welcome.pactActive
    const talks = !welcome.pact && reply === 'engage'
    const entry: SocialEntry | undefined =
      createsPact || talks
        ? {
            day: run.day,
            actorId: encounter.speaker.id,
            recipientId: run.humanId,
            kind: createsPact ? 'alliance' : 'rapport',
            ...(createsPact && { accepted: true }),
          }
        : undefined
    const next = {
      ...run,
      revision: run.revision + 1,
      social: entry ? [...run.social, entry] : run.social,
      socialWallets: createsPact
        ? recordSocialWallet(run, run.humanId, {
            influence: calibration.relationships.allianceInfluence,
          })
        : run.socialWallets,
    }
    return recordContact(
      recordOpeningAnswer(next, interactionId, reply),
      encounter,
      reply === 'dismiss'
    )
  }
  const entry = responseEntry(run, encounter, reply)
  const socialWallets =
    entry?.kind === 'alliance'
      ? recordSocialWallet(run, run.humanId, {
          influence: calibration.relationships.allianceInfluence,
        })
      : entry?.kind === 'question'
        ? recordSocialWallet(run, run.humanId, { info: calibration.incoming.credibleInfo })
        : run.socialWallets
  return recordContact(
    {
      ...run,
      revision: run.revision + 1,
      social: entry ? [...run.social, entry] : run.social,
      socialWallets,
      incomingResponses: { ...run.incomingResponses, [interactionId]: reply },
    },
    encounter,
    reply === 'dismiss'
  )
}
