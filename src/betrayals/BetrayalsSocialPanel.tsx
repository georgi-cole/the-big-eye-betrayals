import { describeCastleRoleIntel } from './roleAi'
import { useEffect, useRef, useState } from 'react'
import type { Player } from '../types'
import type { BetrayalsTutorialLesson } from './betrayalsTutorialLessons'
import type { SocialActionDefinition } from '../social/socialActions'
import type { RelationshipsMap } from '../social/types'
import { useHorizontalSwipe } from '../hooks/useHorizontalSwipe'
import PlayerAvatar from '../components/PlayerAvatar/PlayerAvatar'
import ActionCard from '../components/SocialPanelV2/ActionCard'
import HubmateChoiceChip from '../components/SocialPanelV2/HubmateChoiceChip'
import PlayerList from '../components/SocialPanelV2/PlayerList'
import GameBackButton from '../components/ui/GameBackButton/GameBackButton'
import { BetrayalsEnergyRecharge, type EnergyRechargeOffer } from './BetrayalsEnergyRecharge'
import { BetrayalsGeneralActions } from './BetrayalsGeneralActions'
import { generalActionCards } from './generalSocialCards'
import { generalSocialOpen } from './generalSocial'
import type { AllianceMoveDetails, GeneralSocialMove } from './generalSocial'
import {
  activeCastleAlliances,
  castleAllianceTitle,
  defaultAllianceFounder,
  socialEntryVisibleTo,
  type CastleAllianceChange,
} from './allianceRecords'
import { allianceActionCards } from './allianceActionCards'
import {
  allianceCompromiseCopy,
  allianceConsultationReply,
  allianceOpinionCopy,
} from './allianceConsultation'
import { secretMeetingReply } from './dayMeetings'
import { hasPersonalAlliance, relationship } from './perception'
import { publicTableMemory } from './tableConsequences'
import { BetrayalsAllianceChip, BetrayalsAllianceGroup } from './BetrayalsAllianceGroup'
import { BetrayalsGuestProfile } from './BetrayalsGuestProfile'
import { CASTLE_ROLE_CATALOG } from './castleRoles'
import {
  BetrayalsInvestigationOptions,
  BetrayalsInvestigationResult,
} from './BetrayalsInvestigationOptions'
import {
  BETRAYALS_RESOURCE_ICONS as socialResourceIcons,
  BETRAYALS_RESOURCE_NAMES as socialResourceNames,
} from './socialResourcePresentation'
import {
  accountsForMove,
  investigationCommand,
  investigationCost,
  investigationMoveIds,
  investigationMoves,
  isInvestigationMove,
} from './socialInvestigation'
import type {
  InvestigationControls,
  InvestigationInput,
  InvestigationMove,
} from './socialInvestigation'
import { canUseBetrayalsAction, isPremiumBetrayalsAction } from './premiumAccess'
import type { CastleAlliance, Contestant, Phase, RealityPreset, SocialEntry } from './run'
import type { daySocialContext } from './dayFlowView'
import type { SocialMove } from './social'
import {
  firsthandShieldReports,
  isNightShieldMove,
  shieldTalkBlockedAfterGift,
} from './nightShields'
import {
  choosesSocialSubject,
  discussedToday,
  revisableSocialTopic,
  hasSocialStrain,
  latestPact,
  socialMoveKinds,
  teammateSocialMoves,
} from './social'
import {
  CASTLE_EXPLORATION_INFO,
  EAVESDROP_INFO,
  SOCIAL_RECHARGE_ENERGY,
  missingSocialResource,
  socialMoveCost,
} from './socialResources'
import type { SocialResources } from './socialResources'
import '../components/SocialPanelV2/SocialPanelV2.css'
import '../components/SocialPanelV2/RecentActivity.css'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import {
  isRoleFollowUpAction,
  roleFollowUpCards,
  roleReadingChoices,
  roleReplyChoices,
} from './roleFollowUpCards'
import type { RoleActionId } from './roleFollowUpCards'
import type { RoleCoordinationMove, roleFollowUpFor } from './roleCoordination'
import { roleAdviceCopy } from './roleJudgmentCopy'
import type { RoleStrategyId } from './roleStrategyRules'
import { mediumReturnOpinionCopy } from './mediumReturnOpinion'
import { roleStrategyTitle } from './roleStrategyRules'
import './betrayals-social.css'

function roleQuestionAction(t: (key: string) => string) {
  return {
    id: 'ask-special-role',
    title: t('Ask about their special role'),
    category: 'strategic',
    description: t('Ask once, in private. Their word is the only evidence.'),
    icon: '✧',
  } as const
}

const actions = [
  {
    id: 'reveal-castle-role',
    title: 'Reveal role',
    category: 'strategic',
    description: 'Tell this guest your Castle Role in private. They may pass it on.',
    icon: '✧',
  },
  {
    id: 'rapport',
    title: 'Build trust',
    category: 'friendly',
    description: 'Get to know this guest. Repeat visits today build less trust and Influence.',
    icon: '🤝',
  },
  {
    id: 'ask-about',
    title: 'Ask about a player',
    category: 'strategic',
    description: 'Pick a guest and ask what your contact makes of them.',
    icon: '🔎',
  },
  {
    id: 'share-suspicion',
    title: 'Share a suspicion',
    category: 'strategic',
    description: 'Put a name in someone’s mind. Accusing their ally can turn them against you.',
    icon: '🗣️',
  },
  {
    id: 'question',
    title: 'Hear a suspicion',
    category: 'strategic',
    description: 'Find out whom this guest suspects.',
    icon: '💬',
  },
  {
    id: 'defend-guest',
    title: 'Defend a player',
    category: 'strategic',
    description: 'Ask your contact to give someone a second look. Your credibility matters.',
    icon: '🛡️',
  },
  {
    id: 'mend-fences',
    title: 'Mend fences',
    category: 'friendly',
    description: 'Try to rebuild trust after a conversation or a clash at the Round Table.',
    icon: '🤝',
  },
  {
    id: 'debrief',
    title: 'Debrief the vote',
    category: 'strategic',
    description: 'Get a private reaction to the last public banishment.',
    icon: '🕯️',
  },
  {
    id: 'ask-end',
    title: 'Ask about ending the game',
    category: 'strategic',
    description: 'Find out if they want to end the game or banish again.',
    icon: '🔥',
  },
  {
    id: 'alliance',
    title: 'Propose Personal Pact',
    category: 'alliance',
    description: 'Ask this guest to work with you.',
    icon: '🛡️',
  },
  {
    id: 'end-pact',
    title: 'End Personal Pact',
    category: 'alliance',
    description: 'End your agreement with this guest. Any shared group membership continues.',
    icon: '🤝',
  },
  {
    id: 'vote-plan',
    title: 'Plan a vote',
    category: 'strategic',
    description: 'Propose voting together at the Round Table.',
    icon: '🗳️',
  },
  {
    id: 'plan-diversion',
    title: 'Plan a diversion',
    category: 'strategic',
    description: 'Ask your fellow Betrayer to raise doubts about another guest at the Round Table.',
    icon: '↪',
  },
  {
    id: 'arrange-cover',
    title: 'Arrange public cover',
    category: 'strategic',
    description: 'Ask your fellow Betrayer to step in if you come under fire at the Round Table.',
    icon: '🛡️',
  },
  {
    id: 'keep-distance',
    title: 'Keep our distance',
    category: 'strategic',
    description: 'Agree to handle any accusations against you without their public defense today.',
    icon: '↔',
  },
  {
    id: 'shield-gift',
    title: 'Gift a Night Shield',
    category: 'strategic',
    description: 'Privately give this guest one of your shields. They can pass it on.',
    icon: '🛡️',
  },
  {
    id: 'shield-claim',
    title: 'Say you have a shield',
    category: 'strategic',
    description: 'Confide in this guest or bluff to make them think you’re protected.',
    icon: '🛡️',
  },
  {
    id: 'shield-deny',
    title: 'Say you have no shield',
    category: 'strategic',
    description: 'You can say you have no Night Shield even while holding one.',
    icon: '🎭',
  },
  {
    id: 'ask-shield',
    title: 'Ask about their shield',
    category: 'strategic',
    description: 'Ask whether this guest has a Night Shield. They decide what to tell you.',
    icon: '💬',
  },
  {
    id: 'shield-tip',
    title: 'Pass on a shield tip',
    category: 'strategic',
    description: 'Tell this guest what someone said or what you saw during a handoff.',
    icon: '👂',
  },
  {
    id: 'promise-shield',
    title: 'Promise a Night Shield',
    category: 'strategic',
    description: 'Promise to pass your shield to this guest if you win Safety.',
    icon: '🛡',
  },
  {
    id: 'ask-to-cover',
    title: 'Ask for cover',
    category: 'strategic',
    description: 'Ask this guest to give you their shield if they win Safety.',
    icon: '🛡',
  },
  {
    id: 'broker-shield',
    title: 'Broker a shield transfer',
    category: 'strategic',
    description:
      'Ask this guest to pass their shield to someone. They can refuse, or their claim may be a bluff.',
    icon: '🛡',
  },
  {
    id: 'arrange-breakfast',
    title: 'Arrange a breakfast meeting',
    category: 'friendly',
    description: 'Agree to meet at breakfast if you both return.',
    icon: '☕',
  },
  {
    id: 'leave-account',
    title: 'Leave a sealed account',
    category: 'strategic',
    description: 'Leave this guest an account to read if you are removed tonight.',
    icon: '✉',
  },
] satisfies (Omit<SocialActionDefinition, 'baseCost'> & { id: SocialEntry['kind'] })[]

const teammateCopy: Partial<Record<SocialEntry['kind'], { title: string; description: string }>> = {
  'vote-plan': {
    title: 'Coordinate a daytime ballot',
    description: 'Agree on a name for the public vote. Each of you will need your own reason.',
  },
  debrief: {
    title: 'Review the last public vote',
    description: 'Talk through what your ballot and their ballot showed the castle.',
  },
  alliance: {
    title: 'Make a daytime pact',
    description: 'Agree to back each other in castle dealings outside the Conclave.',
  },
}

const filters = [
  { id: 'all', label: 'All' },
  { id: 'friendly', label: 'Friendly' },
  { id: 'strategic', label: 'Strategic' },
  { id: 'alliance', label: 'Alliances' },
  { id: 'shields', label: 'Shields' },
  { id: 'intel', label: 'Intel' },
] as const
type Filter = (typeof filters)[number]['id']
type MoveId = SocialEntry['kind'] | InvestigationMove | RoleActionId
const seasonEndedHint = 'The season has ended. You can still browse your relationships.'
const shieldActions: readonly SocialEntry['kind'][] = [
  'promise-shield',
  'ask-to-cover',
  'broker-shield',
]
const checkInCopy: Partial<Record<Phase, { title: string; description: string }>> = {
  'role-reveal': {
    title: 'Introduce yourself',
    description: 'Break the ice with a guest as you arrive at the castle.',
  },
  dawn: {
    title: 'Check in at dawn',
    description: 'Ask how a guest is holding up after the night.',
  },
  immunity: {
    title: 'Talk about the challenge',
    description: 'Share how you feel about the Immunity Challenge.',
  },
  safety: {
    title: 'Talk about the challenge',
    description: 'Share how you feel about the Safety Challenge.',
  },
  'round-table': {
    title: 'Speak one-on-one',
    description: 'Give a guest a moment away from the pressure of the table.',
  },
  'table-reveal': {
    title: 'Check in after the vote',
    description: 'Give a guest a moment to catch their breath.',
  },
  cocktail: {
    title: 'Share a drink',
    description: 'Take a moment together after the vote and build trust.',
  },
  night: {
    title: 'Talk after dark',
    description: 'Catch a guest for a quiet word before the castle turns in.',
  },
  'night-resolved': {
    title: 'Leave a note',
    description: 'Leave a private message for a guest before morning.',
  },
  'final-challenge': {
    title: 'Talk about the final challenge',
    description: 'Share a quiet moment as the finalists prepare.',
  },
  'final-banishment': {
    title: 'Clear the air',
    description: 'Speak honestly with a guest under the pressure of the final vote.',
  },
  'end-vote': {
    title: 'Clear the air',
    description: 'Speak honestly with a guest about how far you have come.',
  },
}

type Props = {
  actorId: string
  prospects: readonly Contestant[]
  cast?: readonly Contestant[]
  resources: SocialResources
  realityMode?: RealityPreset
  day?: number
  phase?: Phase
  initialContact?: string
  openingPactContact?: string
  renderGuide?: (...lessons: (BetrayalsTutorialLesson | undefined)[]) => React.ReactNode
  renderLiveChat?: (
    guestId: string,
    selectAction: (kind: 'alliance' | 'vote-plan', targetId?: string) => void
  ) => React.ReactNode
  renderAllianceLiveChat?: (allianceId: string) => React.ReactNode
  initialAllianceId?: string
  initialAction?: SocialEntry['kind']
  dayContext?: ReturnType<typeof daySocialContext>
  nightShieldCount?: number
  publicNightShieldWinnerIds?: readonly string[]
  roleQuestionGuests?: readonly string[]
  roleFollowUp?: (guestId: string) => ReturnType<typeof roleFollowUpFor>
  onRoleFollowUp?: (guestId: string, move: RoleCoordinationMove) => void
  moveKinds?: readonly SocialEntry['kind'][]
  betrayerContactIds?: readonly string[]
  voteTargetIds?: readonly string[]
  canAct?: boolean
  conversation?: readonly SocialEntry[]
  recent?: SocialEntry
  intel?: React.ReactNode
  investigation?: InvestigationControls
  hasRealityMode?: boolean
  hasDramaMode?: boolean
  hasMyPulse?: boolean
  onUpgrade?: (product: 'realityMode' | 'myPulse') => void
  energyRecharge?: EnergyRechargeOffer
  recruitmentClaim?: {
    allies: readonly string[]
    sharedWith?: string
    onShare: (id: string) => void
  }
  onClose: () => void
  onMove: (
    kind: SocialEntry['kind'],
    suspectId: string | undefined,
    contactId: string,
    options?: Pick<SocialMove, 'witnessReportId' | 'offerVoteFor'>
  ) => void
  onGeneralMove?: (
    kind: GeneralSocialMove,
    guestIds: readonly string[],
    details?: AllianceMoveDetails
  ) => void
  onAllianceChange?: (id: string, change: CastleAllianceChange, value?: string) => void
}

type NameLookup = (id: string | undefined) => string

function exchangeText(
  entry: SocialEntry,
  actorId: string,
  label: NameLookup,
  t: ReturnType<typeof useBetrayalsLanguage>['t'],
  allianceTitle: (alliance: CastleAlliance) => string
) {
  const outgoing = entry.actorId === actorId
  const person = label(outgoing ? entry.recipientId : entry.actorId)
  const subject = label(entry.suspectId)
  function advisorReply(id: RoleStrategyId) {
    const advice = entry.roleStrategyJudgment
    if (!advice) return
    const reply = roleAdviceCopy(id, advice, entry.recipientId)
      .map((line) =>
        t(line, {
          subject: advice.subjectId ? label(advice.subjectId) : '',
          previous: advice.previousId ? label(advice.previousId) : '',
          alternative: advice.alternativeId ? label(advice.alternativeId) : '',
        })
      )
      .join(' ')
    return t('{person} says, "{reply}"', { person, reply })
  }
  switch (entry.kind) {
    case 'live-conversation':
      return t(
        entry.liveConnection?.outcome === 'warmer'
          ? 'Your conversation brought you closer to {person}.'
          : 'Your conversation strained things with {person}.',
        { person }
      )
    case 'live-table': {
      const reaction = entry.liveTable?.reaction
      if (reaction === 'supportive' && entry.liveTable?.directed)
        return t('You backed {person} at the Round Table.', { person })
      if (reaction === 'challenging')
        return t('You made a case against {person} at the Round Table.', { person })
      if (reaction === 'reconciling') return t('You tried to clear the air at the Round Table.')
      if (reaction === 'hostile' || reaction === 'disruptive')
        return t('Things got tense at the Round Table.')
      return t('You spoke up at the Round Table.')
    }
    case 'table-pressure':
      return t(
        entry.tablePressure === 'ballot'
          ? 'You voted against {person} at the Round Table.'
          : entry.tablePressure === 'question'
            ? 'You questioned {person} at the Round Table.'
            : 'Your words at the Round Table strained things with {person}.',
        { person }
      )
    case 'plan-diversion':
      return t(
        entry.accepted
          ? '{person} will bring up {subject} if the discussion gives them an opening.'
          : '{person} thinks bringing up {subject} would draw too much attention.',
        { person, subject }
      )
    case 'arrange-cover':
      return t(
        entry.accepted
          ? '{person} will step in if a case against you gives them room to help.'
          : '{person} is unwilling to risk speaking up for you in public.',
        { person }
      )
    case 'keep-distance':
      return t(
        entry.accepted
          ? '{person} agreed to let you answer any accusations yourself today.'
          : '{person} wants to make their own call about when to speak up.',
        { person }
      )
    case 'ask-special-role': {
      const claim = entry.roleClaim
      if (claim === 'loyal')
        return t('{person} says, “Loyal. You can hold me to that.”', { person })
      if (!claim || claim === 'withheld' || CASTLE_ROLE_CATALOG[claim]?.faction !== 'loyal')
        return t('{person} lowers their voice. “Some things stay with me.”', { person })
      return t('{person} whispers, “Between us? I’m the {role}.” (Unverified claim)', {
        person,
        role: t(CASTLE_ROLE_CATALOG[claim].title),
      })
    }
    case 'castle-role-intel':
      return entry.roleIntel ? describeCastleRoleIntel(entry.roleIntel, person, label, t) : ''
    case 'share-extrasense-reading':
    case 'answer-extrasense-question':
      if (entry.roleReadingNight)
        return t('You shared your Night {day} reading on {subject} with {person}. {result}.', {
          day: entry.roleReadingNight,
          subject,
          person,
          result: t(entry.roleReadingHasRole ? 'Has a Castle Role' : 'No Castle Role detected'),
        })
      if (entry.roleQuestionReply === 'unchecked')
        return t("You told {person} you haven't checked {subject}.", { person, subject })
      if (entry.roleQuestionReply === 'consider')
        return t('You told {person} you would consider checking {subject}.', { person, subject })
      return t('You kept your reading private with {person}.', { person })
    case 'request-doctor-ward':
      return (
        advisorReply('doctor-ward') ??
        t('You asked {contact} to protect {guest} tonight.', {
          contact: person,
          guest: subject,
        })
      )
    case 'castle-role-strategy': {
      const lines: string[] = []
      const advice = entry.roleStrategyJudgment
      if (entry.roleStrategySurveyBetrayer !== undefined)
        lines.push(
          t(
            entry.roleStrategySurveyBetrayer
              ? 'You told {person} that your survey found at least one Betrayer.'
              : 'You told {person} that your survey found no Betrayers.',
            { person }
          )
        )
      const reply = entry.roleStrategyId && advisorReply(entry.roleStrategyId)
      if (reply) lines.push(reply)
      const reason = entry.roleStrategyReturnReason
      if (reason)
        lines.push(
          t('{person} says, "{reply}"', {
            person,
            reply: t(mediumReturnOpinionCopy(reason), {
              subject,
              target: reason.kind === 'record' ? label(reason.caseId) : '',
            }),
          })
        )
      if (entry.roleStrategyReply === 'promise') {
        lines.push(
          entry.suspectId && entry.suspectId !== entry.recipientId
            ? t('Pledge to {person} about {subject}.', { person, subject })
            : t('Pledge made to {person}.', { person })
        )
      } else if (
        entry.roleStrategyReply === 'decline' &&
        !(entry.roleStrategyId === 'introvert-arrange' && advice?.reaction === 'hold')
      ) {
        lines.push(t('You declined the plan suggested by {person}.', { person }))
      } else if (!reason && !advice && entry.roleStrategySurveyBetrayer === undefined) {
        lines.push(
          entry.roleStrategyId === 'introvert-arrange' && entry.suspectId === undefined
            ? t('You asked {person} to check in through the Inbox.', { person })
            : entry.suspectId && entry.suspectId !== entry.recipientId
              ? t('You and {person} discussed {subject}.', { person, subject })
              : t('Discussed with {person}.', { person })
        )
      }
      if (entry.roleStrategyFulfilledDay !== undefined)
        lines.push(t('Pledge kept on Day {day}.', { day: entry.roleStrategyFulfilledDay }))
      return lines.join(' ')
    }
    case 'reveal-castle-role': {
      const role = entry.disclosedRole ? t(CASTLE_ROLE_CATALOG[entry.disclosedRole].title) : ''
      return outgoing
        ? t('You told {person} your Castle Role is {role}.', { person, role })
        : t('{person} revealed their Castle Role.', { person })
    }
    case 'end-pact':
      return outgoing
        ? t('You ended your pact with {person}.', { person })
        : t('{person} ended their pact with you.', { person })
    case 'eavesdrop':
      return entry.suspectId
        ? t("You caught part of a private conversation. {subject}'s name came up. +{info} Info.", {
            subject,
            info: EAVESDROP_INFO,
          })
        : t('You heard fragments, but no clear lead. +{info} Info.', {
            info: CASTLE_EXPLORATION_INFO,
          })
    case 'found-alliance': {
      const guests = entry.declinedIds?.map(label).join(', ')
      if (!entry.accepted)
        return t('{guests} declined. The alliance did not form.', {
          guests: guests || t('An invitee'),
        })
      const alliance = entry.alliance ? allianceTitle(entry.alliance) : t('the alliance')
      return guests
        ? t('{alliance} formed. {guests} declined the invitation.', { alliance, guests })
        : t('The group agreed to form {alliance}.', { alliance })
    }
    case 'consult-alliance': {
      const reply = allianceOpinionCopy(entry, (template) =>
        t(template, { subject, previous: label(entry.voteOpinion?.previousId) })
      )
      if (!reply)
        return t(allianceConsultationReply(entry), { person: label(entry.recipientId), subject })
      const compromise = entry.voteOpinion?.compromiseId ?? entry.voteOpinion?.opposedId
      const followUp = compromise
        ? allianceCompromiseCopy(entry, (template) =>
            t(template, { compromise: label(compromise) })
          )
        : undefined
      return t('{person} says, “{reply}”', {
        person: label(entry.recipientId),
        reply: followUp ? reply + ' ' + followUp : reply,
      })
    }
    case 'sway-alliance':
      return t(
        entry.reaction === 'landed'
          ? '{person} will consider voting for {subject}.'
          : entry.reaction === 'backfired'
            ? '{person} pushes back on the case against {subject}.'
            : '{person} is holding to their own read of {subject}.',
        { person: label(entry.recipientId), subject }
      )
    case 'secret-meeting':
      return t(secretMeetingReply(entry), { person: label(entry.recipientId), subject })
    case 'alliance-update': {
      const name = entry.alliance ? allianceTitle(entry.alliance) : t('the alliance')
      switch (entry.allianceChange) {
        case 'invite':
          return entry.accepted
            ? t('{subject} joined {name}.', { subject, name })
            : entry.allianceVotePassed === false
              ? t('{name} voted against inviting {subject}.', { subject, name })
              : entry.allianceVotePassed
                ? t('{subject} declined the invitation to {name}.', { subject, name })
                : t("{subject}'s invitation to {name} fell through.", { subject, name })
        case 'leave':
          return outgoing
            ? t('You left {name}.', { name })
            : t('{person} left {name}.', { person: label(entry.actorId), name })
        case 'remove':
          return t('{person} was removed from {name}.', { person: label(entry.recipientId), name })
        case 'suggest-remove':
          return entry.accepted
            ? t('The officers agreed to remove {subject} from {name}.', { subject, name })
            : t('The officers decided to keep {subject} in {name}.', { subject, name })
        case 'rename':
          return t('The alliance is now called {name}.', { name })
        case 'suggest-rename':
          return entry.accepted
            ? t('The leader accepted the name {name}.', { name })
            : t('The leader kept the name {name}.', { name })
        case 'appoint':
          return entry.accepted
            ? t('{subject} accepted co-leadership of {name}.', { subject, name })
            : t('{subject} declined co-leadership of {name}.', { subject, name })
        case 'transfer':
          return entry.accepted
            ? t('{subject} is now the leader of {name}.', { subject, name })
            : t('{subject} declined leadership of {name}.', { subject, name })
        case 'clear-coleader':
          return t('{subject} returned to regular member status in {name}.', { subject, name })
        case 'dissolve':
          return t('{name} was dissolved.', { name })
        default:
          return t('The membership of {name} changed.', { name })
      }
    }
    case 'group-chat':
      return outgoing
        ? t('You caught up with {person} in a group chat.', { person })
        : t('{person} included you in a group chat.', { person })
    case 'lay-low':
      return t('You kept to yourself and saved your Energy.')
    case 'explore-castle':
      return entry.suspectId
        ? t(
            'You overheard guests still talking about {subject} after the last vote. +{info} Info.',
            { subject, info: CASTLE_EXPLORATION_INFO }
          )
        : t('You listened around the castle. +{info} Info.', { info: CASTLE_EXPLORATION_INFO })
    case 'rapport':
      return t('You built trust with {person}.', { person })
    case 'question': {
      const reply = allianceOpinionCopy(entry, (template) =>
        t(template, { subject, previous: label(entry.voteOpinion?.previousId) })
      )
      return reply
        ? t('{person} says, “{reply}”', { person, reply })
        : t('{person} wanted to compare notes about {subject}.', { person, subject })
    }
    case 'alliance':
      if (entry.accepted) return t('You formed an alliance with {person}.', { person })
      return outgoing
        ? t('{person} needs more trust to form an alliance.', { person })
        : t('You declined an alliance with {person}.', { person })
    case 'vote-plan':
      if (entry.pledgeResult === 'void')
        return t('The pact with {person} no longer applied.', { person })
      if (entry.pledgeResult) {
        const { actor, recipient } = entry.pledgeResult
        const yourVote = outgoing ? actor : recipient
        const theirVote = outgoing ? recipient : actor
        if (yourVote && theirVote)
          return t('You and {person} kept your pact to vote for {subject}.', { person, subject })
        if (!yourVote && !theirVote)
          return t('You and {person} both broke your pact to vote for {subject}.', {
            person,
            subject,
          })
        return yourVote
          ? t('{person} broke the pact to vote for {subject}.', { person, subject })
          : t('You broke your pact with {person} to vote for {subject}.', { person, subject })
      }
      if (entry.accepted)
        return t(
          entry.witnessReportId
            ? 'You and {person} pledged to vote for {subject} if the witness speaks.'
            : 'You and {person} pledged to vote for {subject}.',
          { person, subject }
        )
      if (outgoing && entry.reaction === 'backfired')
        return t('{person} took your change of plan personally.', { person })
      if (outgoing && entry.reaction === 'held-back')
        return t('{person} turned down the new plan.', { person })
      return outgoing
        ? t('{person} declined your plan. Build trust to make a pact.', { person })
        : t('You declined a vote plan from {person}.', { person })
    case 'ask-about':
      if (entry.reaction === 'trusts')
        return t('{person} says they trust {subject}.', { person, subject })
      if (entry.reaction === 'wary')
        return t("{person} admits they're wary of {subject}.", { person, subject })
      if (entry.reaction === 'held-back')
        return t('{person} kept their opinion of {subject} private.', { person, subject })
      return t("{person} says they haven't made up their mind about {subject}.", {
        person,
        subject,
      })
    case 'share-suspicion':
      if (entry.reaction === 'landed')
        return t('{person} will take a closer look at {subject}.', { person, subject })
      if (entry.reaction === 'backfired')
        return t(
          '{person} pushed back on your theory about {subject}. The conversation strained your rapport.',
          { person, subject }
        )
      return t('{person} heard you out and kept their doubts about {subject} to themselves.', {
        person,
        subject,
      })
    case 'defend-guest':
      if (entry.reaction === 'landed')
        return t('{person} is reconsidering their doubts about {subject}.', { person, subject })
      if (entry.reaction === 'backfired')
        return t(
          '{person} thought you were covering for {subject}. They questioned your motives.',
          { person, subject }
        )
      return t('{person} still has the same read on {subject}.', { person, subject })
    case 'mend-fences':
      return entry.reaction === 'repaired'
        ? t('You cleared the air with {person} and earned back some trust.', { person })
        : t("{person} needs more time before they're ready to clear the air.", { person })
    case 'debrief':
      if (entry.reaction === 'held-back')
        return t('{person} kept their thoughts on the vote private.', { person })
      if (entry.reaction === 'wary')
        return t('{person} says the tie showed how divided the castle is.', { person })
      if (entry.suspectId)
        return t(
          '{person} talked through their vote for {subject} and what they might do differently tomorrow.',
          { person, subject }
        )
      return t('{person} opened up about how the banishment changed the mood in the castle.', {
        person,
      })
    case 'ask-end':
      if (entry.reaction === 'end')
        return t("{person} says they're leaning toward ending the game.", { person })
      if (entry.reaction === 'banish')
        return t('{person} says they want another banishment.', { person })
      return t('{person} kept their plans for the final vote to themselves.', { person })
    case 'shield-gift':
      if (entry.reaction === 'uncertain' || entry.reaction === 'backfired') {
        if (!outgoing)
          return t("{person} gave you a Night Shield after saying they didn't have one.", {
            person,
          })
        const reaction =
          entry.reaction === 'uncertain'
            ? t('"Wait, I thought you didn\'t have one. Did something change?"')
            : t('"I\'ll take it. But why did you tell me you didn\'t have one?"')
        return t('You gave {person} a Night Shield. {reaction}', { person, reaction })
      }
      return outgoing
        ? t('You gave {person} a Night Shield.', { person })
        : t('{person} gave you a Night Shield.', { person })
    case 'shield-claim':
    case 'shield-deny': {
      if (!outgoing)
        return t(
          entry.kind === 'shield-claim'
            ? '{person} told you they have a Night Shield.'
            : '{person} told you they have no Night Shield.',
          { person }
        )
      const said = t(
        entry.kind === 'shield-claim'
          ? 'You told {person} you have a Night Shield.'
          : 'You told {person} you have no Night Shield.',
        { person }
      )
      return entry.reaction === 'backfired'
        ? t('{said} They questioned why your story changed.', { said })
        : said
    }
    case 'ask-shield':
      if (entry.shieldReply === 'private') {
        return t(
          outgoing
            ? '{person} kept their shield status private.'
            : 'You kept your shield status private with {person}.',
          { person }
        )
      }
      return t(
        outgoing
          ? entry.shieldReply === 'has'
            ? '{person} told you they have a Night Shield.'
            : '{person} told you they have no Night Shield.'
          : entry.shieldReply === 'has'
            ? 'You told {person} you have a Night Shield.'
            : 'You told {person} you have no Night Shield.',
        { person }
      )
    case 'shield-request':
      return entry.accepted
        ? t('{person} accepted your request and gave you a Night Shield.', { person })
        : t('{person} declined your request for a Night Shield.', { person })
    case 'shield-plans':
      if (entry.shieldPlan === 'keep')
        return t('{person} plans to keep the Night Shield.', { person })
      if (entry.shieldPlan === 'open-to-gift')
        return t('{person} might give the Night Shield away.', { person })
      return t('{person} kept their shield plans private.', { person })
    case 'promise-shield':
      if (entry.reaction === 'backfired')
        return t('You kept the Night Shield you had promised to {person}.', { person })
      if (entry.reaction === 'repaired')
        return t('You kept your promise and gave {person} a Night Shield.', { person })
      return t('You promised {person} your shield if you win Safety.', { person })
    case 'ask-to-cover':
      return entry.accepted
        ? t('{person} agreed to cover you if they win Safety.', { person })
        : t('{person} did not agree to give away their shield.', { person })
    case 'broker-shield':
      return entry.accepted
        ? t(
            entry.suspectId === actorId
              ? '{person} passed a Night Shield to you.'
              : '{person} passed a Night Shield to {subject}.',
            { person, subject }
          )
        : t('{person} did not agree to the transfer.', { person })
    case 'arrange-breakfast':
      return t('You arranged to see {person} at breakfast.', { person })
    case 'leave-account':
      return t('You left {person} a sealed account.', { person })
    case 'shield-tip':
      return t(
        outgoing
          ? entry.shieldReply === 'has'
            ? 'You told {person} that {subject} might have a Night Shield.'
            : 'You told {person} that {subject} might be without a Night Shield.'
          : entry.shieldReply === 'has'
            ? '{person} told you that {subject} might have a Night Shield.'
            : '{person} told you that {subject} might be without a Night Shield.',
        { person, subject }
      )
  }
}

export function CastleWireEntry({
  leading,
  title,
  children,
  trailing,
}: {
  leading: React.ReactNode
  title: React.ReactNode
  children: React.ReactNode
  trailing?: React.ReactNode
}) {
  return (
    <li className="ra-entry">
      {leading}
      <span className="ra-entry__body">
        <span className="ra-entry__action-tag">{title}</span>
        <span className="ra-entry__narrative">{children}</span>
      </span>
      {trailing}
    </li>
  )
}

function CastleWire({
  notes,
  latest,
  actorId,
  label,
}: {
  notes: readonly SocialEntry[]
  latest?: SocialEntry
  actorId: string
  label: NameLookup
}) {
  const { t } = useBetrayalsLanguage()
  const [showHistory, setShowHistory] = useState(false)
  const [dismissedResult, setDismissedResult] = useState<string>()
  const resultKey =
    latest &&
    [
      notes.length,
      latest.day,
      latest.actorId,
      latest.recipientId,
      latest.kind,
      latest.suspectId,
      latest.accepted,
      latest.roleStrategyFulfilledDay,
    ].join(':')
  const repliesByMeeting = new Map<string, SocialEntry[]>()
  for (const note of notes) {
    if (!note.meeting) continue
    const replies = repliesByMeeting.get(note.meeting.id)
    if (replies) replies.push(note)
    else repliesByMeeting.set(note.meeting.id, [note])
  }
  const conversations = notes.filter(
    (note) => !note.meeting || repliesByMeeting.get(note.meeting.id)?.at(-1) === note
  )
  const entries = showHistory
    ? conversations.slice().reverse()
    : latest && resultKey !== dismissedResult
      ? [latest]
      : []

  return (
    <section
      className={'ra-container' + (showHistory ? ' ra-container--expanded' : '')}
      aria-label={t('Private notes')}
    >
      <div className="ra-header">
        <span className="ra-title">{t('Castle wire')}</span>
        <span className="ra-header__actions">
          {conversations.length > 0 && (
            <button
              type="button"
              className="ra-history-btn"
              aria-label={
                showHistory
                  ? t('Show latest activity')
                  : t('History · {count}', { count: conversations.length })
              }
              aria-expanded={showHistory}
              onClick={() => setShowHistory(!showHistory)}
            >
              {showHistory ? (
                t('Latest')
              ) : (
                <>
                  <span>{t('History')}</span>
                  <span className="ra-history-btn__count" aria-hidden="true">
                    {conversations.length}
                  </span>
                </>
              )}
            </button>
          )}
        </span>
      </div>
      <div className="ra-content" role={showHistory ? undefined : 'status'}>
        {entries.length > 0 ? (
          <ul className="ra-list">
            {entries.map((entry, index) => {
              const action = [roleQuestionAction(t), ...actions, ...generalActionCards].find(
                ({ id }) => id === entry.kind
              )
              const allianceAction =
                entry.allianceChange && allianceActionCards[entry.allianceChange]
              const roleAction =
                entry.kind === 'castle-role-intel'
                  ? 'Castle Role'
                  : entry.kind === 'castle-role-strategy' && entry.roleStrategyId
                    ? roleStrategyTitle(entry.roleStrategyId)
                    : entry.kind === 'request-doctor-ward'
                      ? 'Ask for protection'
                      : entry.kind === 'share-extrasense-reading' ||
                          entry.kind === 'answer-extrasense-question'
                        ? 'Extrasense readings'
                        : undefined
              const group =
                !showHistory && entry.kind === 'group-chat' && entry.actorId === actorId
                  ? notes
                      .filter(
                        (note) =>
                          note.kind === 'group-chat' &&
                          note.actorId === actorId &&
                          note.day === entry.day
                      )
                      .map((note) => label(note.recipientId))
                  : []
              const meetingReplies = entry.meeting
                ? repliesByMeeting.get(entry.meeting.id)
                : undefined
              return (
                <CastleWireEntry
                  key={entry.meeting?.id ?? entries.length - index}
                  leading={
                    <span
                      className={
                        'ra-entry__icon ' +
                        (entry.accepted === false
                          ? 'ra-entry__icon--negative'
                          : 'ra-entry__icon--positive')
                      }
                      aria-hidden="true"
                    >
                      {action?.icon ?? allianceAction?.icon ?? (roleAction && '✧')}
                    </span>
                  }
                  title={
                    action
                      ? t(action.title)
                      : roleAction
                        ? t(roleAction)
                        : entry.kind === 'table-pressure'
                          ? t('Round Table')
                          : allianceAction && t(allianceAction.execute)
                  }
                  trailing={
                    <>
                      <span className="ra-entry__time">{t('Day {day}', { day: entry.day })}</span>
                      {!showHistory && (
                        <button
                          className="ra-entry__dismiss"
                          type="button"
                          aria-label={t('Dismiss current result')}
                          onClick={() => setDismissedResult(resultKey)}
                        >
                          ×
                        </button>
                      )}
                    </>
                  }
                >
                  {meetingReplies?.length
                    ? meetingReplies.map((reply) => (
                        <span className="betrayals-meeting-reply" key={reply.recipientId}>
                          {exchangeText(reply, actorId, label, t, () => '')}
                        </span>
                      ))
                    : group.length
                      ? t('You hosted a group chat with {guests}.', {
                          guests: group.join(', '),
                        })
                      : exchangeText(entry, actorId, label, t, (alliance) => {
                          const position = notes.indexOf(entry)
                          const relevant = position >= 0 ? notes.slice(0, position + 1) : notes
                          return castleAllianceTitle(
                            alliance,
                            defaultAllianceFounder(alliance, relevant),
                            t
                          )
                        })}
                </CastleWireEntry>
              )
            })}
          </ul>
        ) : (
          <span className="ra-empty">
            {t(notes.length ? 'No current result.' : 'No private conversations yet.')}
          </span>
        )}
      </div>
    </section>
  )
}

export function BetrayalsSocialPanel({
  actorId,
  prospects,
  cast = prospects,
  resources,
  realityMode = 'off',
  day = 1,
  phase = 'social',
  initialContact,
  openingPactContact,
  renderGuide,
  renderLiveChat,
  renderAllianceLiveChat,
  initialAllianceId,
  initialAction,
  dayContext,
  nightShieldCount = 0,
  publicNightShieldWinnerIds = [],
  roleQuestionGuests = [],
  roleFollowUp,
  onRoleFollowUp,
  moveKinds = socialMoveKinds({ phase }),
  betrayerContactIds = [],
  voteTargetIds,
  canAct = moveKinds.length > 0,
  conversation = [],
  recent,
  intel,
  investigation,
  hasRealityMode = false,
  hasDramaMode = false,
  hasMyPulse = false,
  onUpgrade,
  energyRecharge,
  recruitmentClaim,
  onClose,
  onMove,
  onGeneralMove,
  onAllianceChange,
}: Props) {
  const { t } = useBetrayalsLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const actionHeading = useRef<HTMLDivElement>(null)
  const actionOptions = useRef<HTMLDivElement>(null)
  const [contactId, setContactId] = useState(initialContact)
  const [allianceChoice, setAllianceChoice] = useState<
    { id: string; memberId?: string } | undefined
  >(() => (initialAllianceId ? { id: initialAllianceId } : undefined))
  const [selectedAction, setSelectedAction] = useState<MoveId | undefined>(initialAction)
  const [investigationInput, setInvestigationInput] = useState<InvestigationInput>({})
  const [target, setTarget] = useState<string>()
  const [pickedRoleOption, setPickedRoleOption] = useState<string>()
  const [offerCondition, setOfferCondition] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const contacts: Player[] = prospects
    .filter(({ id }) => id !== actorId)
    .map(({ id, name, portrait }) => ({
      id,
      name,
      avatar: portrait ?? '',
      status: 'active',
    }))
  const peer = contacts.find(({ id }) => id === contactId)
  const peerFollowUp = peer && hasDramaMode && onRoleFollowUp && roleFollowUp?.(peer.id)
  const eligible = contacts.filter(({ id }) => id !== peer?.id)
  const profile = peer && investigation?.profile(peer.id)
  const donor = dayContext?.donors.find(({ id }) => id === peer?.id)
  const witness = dayContext?.witnesses.find(({ suspectId }) => suspectId === target)
  const needsCover = !!peer && dayContext?.waitingForShield.includes(peer.id)
  const account = dayContext?.account
  const isPrivate = (entry: SocialEntry) => socialEntryVisibleTo(entry, actorId)
  const notes = conversation.filter(isPrivate)
  const shieldReports = firsthandShieldReports(notes, actorId, day)
  const peerShieldReport = peer && shieldReports.get(peer.id)
  const latest = recent && isPrivate(recent) ? recent : notes.at(-1)
  const pact = peer && latestPact(notes, actorId, peer.id, day)
  const names = new Map(cast.map(({ id, name }) => [id, name]))
  const label: NameLookup = (id) => (id ? names.get(id) : undefined) ?? t('another contestant')
  const groups = activeCastleAlliances(
    notes,
    new Set([actorId, ...contacts.map(({ id }) => id)])
  ).filter(({ memberIds }) => memberIds.includes(actorId))
  function allianceTitle(alliance: CastleAlliance) {
    return castleAllianceTitle(alliance, defaultAllianceFounder(alliance, notes), t)
  }
  const sharesGroup = (id: string) => groups.some(({ memberIds }) => memberIds.includes(id))
  const relationships: RelationshipsMap = {
    [actorId]: Object.fromEntries(
      contacts.map(({ id }) => {
        const { bond, reliability } = relationship(notes, actorId, id)
        const trust = Math.round(Math.max(-30, Math.min(84, (bond + reliability) * 100)))
        return [id, { affinity: trust, tags: sharesGroup(id) ? ['alliance'] : [] }]
      })
    ),
  }
  const affinity = peer && relationships[actorId][peer.id].affinity
  const strained =
    peer &&
    ((affinity ?? 0) < 0 ||
      (hasSocialStrain(notes, actorId, peer.id) &&
        publicTableMemory(notes, actorId, peer.id).strain >= 0.13))
  const allied = peer && sharesGroup(peer.id)
  const personalPact = peer && hasPersonalAlliance(notes, actorId, peer.id)
  const alliance = groups.find(({ id }) => id === allianceChoice?.id)
  const member = contacts.find(
    ({ id }) => id === allianceChoice?.memberId && alliance?.memberIds.includes(id)
  )
  const planningOpen = generalSocialOpen({ phase }) && moveKinds.includes('alliance')
  const manageAlliance = planningOpen && hasRealityMode ? onAllianceChange : undefined
  const knownTeammate = peer !== undefined && betrayerContactIds.includes(peer.id)
  const contactMoves = (knownTeammate ? teammateSocialMoves(moveKinds) : moveKinds).filter(
    (kind) =>
      kind !== 'ask-special-role' || (hasDramaMode && peer && roleQuestionGuests.includes(peer.id))
  )
  const ordinaryActions = [roleQuestionAction(t), ...actions]
    .filter(({ id }) => contactMoves.includes(id))
    .filter(({ id }) => id !== 'reveal-castle-role' || hasDramaMode)
    .filter(({ id }) => id !== 'end-pact' || personalPact)
    .filter(({ id }) => id !== 'broker-shield' || donor)
    .filter(
      ({ id }) =>
        id !== 'leave-account' ||
        (account && peer?.id !== account.guestId && peer?.id !== account.speakerId)
    )
    .map((action) => ({
      ...action,
      ...(action.id === 'rapport' ? checkInCopy[phase] : undefined),
      ...(knownTeammate ? teammateCopy[action.id] : undefined),
    }))
  const intelActions = profile
    ? investigationMoveIds
        .filter((id) =>
          id === 'review'
            ? profile.accounts.length > 0
            : investigation?.open &&
              (id === 'observe' ||
                ((id === 'ask' || id === 'watch') && eligible.length > 0) ||
                (id !== 'ask' && accountsForMove(id, profile.accounts, day).length > 0))
        )
        .map((id) => ({ id, ...investigationMoves[id], category: 'strategic' as const }))
    : []
  const roleCards = peer && peerFollowUp ? roleFollowUpCards(peerFollowUp, peer.name, label, t) : []
  const phaseActions = [...roleCards, ...ordinaryActions, ...intelActions]
  const inFilter = (action: (typeof phaseActions)[number], category: Filter) =>
    category === 'all' ||
    (isInvestigationMove(action.id)
      ? category === 'intel'
      : isRoleFollowUpAction(action.id)
        ? category === 'strategic'
        : isNightShieldMove(action.id) || shieldActions.includes(action.id)
          ? category === 'shields'
          : action.category === category)
  const phaseFilters = filters.filter(({ id }) =>
    id === 'all' ? phaseActions.length > 1 : phaseActions.some((action) => inFilter(action, id))
  )
  const activeFilter = phaseFilters.some(({ id }) => id === filter) ? filter : 'all'

  function chooseContact(id: string | undefined) {
    setContactId(id)
    setAllianceChoice(undefined)
    chooseAction()
  }

  function chooseAction(id?: MoveId) {
    setSelectedAction(id)
    setInvestigationInput({})
    setTarget(undefined)
    setPickedRoleOption(undefined)
    setOfferCondition(false)
  }

  function browse(direction: -1 | 1) {
    const index = contacts.findIndex(({ id }) => id === peer?.id)
    const next = contacts[index + direction]
    if (next) chooseContact(next.id)
  }
  const swipe = useHorizontalSwipe(browse)

  useEffect(() => {
    const element = dialog.current
    if (!element || element.open) return
    if (typeof element.showModal === 'function') {
      element.showModal()
      return () => element.close()
    }
    element.setAttribute('open', '')
    return () => element.removeAttribute('open')
  }, [])

  function discussed(kind: SocialEntry['kind'], suspectId?: string) {
    return (
      peer && discussedToday(notes, { actorId, recipientId: peer.id, kind, suspectId }, day, true)
    )
  }

  function subjectsFor(kind: SocialEntry['kind']) {
    if (kind === 'broker-shield') {
      const recipients = eligible.filter(({ id }) => id !== dayContext?.immunityId)
      const you = prospects.find(({ id }) => id === actorId)
      return you && you.id !== dayContext?.immunityId
        ? [
            { id: you.id, name: t('You'), avatar: you.portrait ?? '', status: 'active' as const },
            ...recipients,
          ]
        : recipients
    }
    return eligible.filter(({ id }) => {
      if (kind === 'plan-diversion')
        return (
          !betrayerContactIds.includes(id) &&
          (!voteTargetIds || voteTargetIds.includes(id)) &&
          !discussed(kind, id)
        )
      if (kind === 'vote-plan')
        return !discussed(kind, id) && (!voteTargetIds || voteTargetIds.includes(id))
      if (kind === 'shield-tip' && !shieldReports.has(id)) return false
      return !discussed(kind, id)
    })
  }

  function unavailable(kind: SocialEntry['kind']) {
    if (!peer) return 'Choose a guest first.'
    if (kind === 'reveal-castle-role') {
      if (
        notes.some(
          (entry) =>
            entry.kind === kind && entry.actorId === actorId && entry.recipientId === peer.id
        )
      )
        return 'You already told this guest your role.'
      return
    }
    if (
      (kind === 'promise-shield' || kind === 'ask-to-cover') &&
      peer.id === dayContext?.immunityId
    )
      return 'This guest already has Full Immunity and sits out Safety.'
    if (shieldTalkBlockedAfterGift(notes, { actorId, recipientId: peer.id, kind }, day))
      return 'You already gave this guest a Night Shield today.'
    if (kind === 'shield-gift' && !nightShieldCount) return 'You have no Night Shield to give.'
    if (kind === 'shield-tip' && subjectsFor(kind).length === 0)
      return 'No new shield reports to share.'
    if (kind === 'alliance' && personalPact) return 'You already have a personal pact.'
    if (kind === 'mend-fences' && !hasSocialStrain(notes, actorId, peer.id))
      return 'There’s no tension to resolve.'
    if (!choosesSocialSubject(kind) && discussed(kind)) return 'You’ve already asked today.'
    if (kind === 'question' && eligible.length === 0) return 'There is nobody else to discuss.'
    if (revisableSocialTopic(kind) && discussed(kind))
      return 'You have already reconsidered this with them today.'
    if (choosesSocialSubject(kind) && subjectsFor(kind).length === 0)
      return 'No new guests to discuss.'
    const cost = socialMoveCost(kind, realityMode)
    const missing = missingSocialResource(resources, cost)
    if (missing)
      return t('Requires {amount} {resource}.', {
        amount: cost[missing],
        resource: t(socialResourceNames[missing]),
      })
  }

  const intelMove =
    selectedAction && isInvestigationMove(selectedAction) ? selectedAction : undefined
  const roleCard = roleCards.find(({ id }) => id === selectedAction)
  const socialMove =
    selectedAction && !isInvestigationMove(selectedAction) && !isRoleFollowUpAction(selectedAction)
      ? selectedAction
      : undefined
  const accountChoices =
    intelMove && profile ? accountsForMove(intelMove, profile.accounts, day) : []
  const selectedAccount =
    accountChoices.find(({ id }) => id === investigationInput.referenceId) ??
    (intelMove === 'ask' ? undefined : accountChoices[0])
  const intelCommand =
    intelMove &&
    peer &&
    investigationCommand(intelMove, peer.id, investigationInput, selectedAccount)
  const intelReason = intelCommand && investigation?.reason(intelCommand)
  const targetKind = socialMove && choosesSocialSubject(socialMove) ? socialMove : undefined
  const strategy = roleCard?.strategy
  const strategyTargetIds = strategy?.targetIds
  const sharingReading = roleCard?.id === 'share-extrasense-reading'
  const requestingWard = roleCard?.id === 'request-doctor-ward'
  const readingGuestIds = new Set(
    peerFollowUp ? peerFollowUp.readings.map(({ targetId }) => targetId) : []
  )
  const roleTargets =
    requestingWard && peerFollowUp
      ? peerFollowUp.wardTargets
      : sharingReading
        ? cast.filter(({ id }) => readingGuestIds.has(id))
        : cast.filter(({ id }) => strategyTargetIds?.includes(id))
  const availableTargets: Player[] = targetKind
    ? subjectsFor(targetKind)
    : roleTargets.map(({ id, name, portrait }) => ({
        id,
        name: id === actorId ? t('You') : name,
        avatar: portrait ?? '',
        status: 'active',
      }))
  const suggestedTarget = strategyTargetIds ? strategy?.suggestedId : undefined
  const pickedTarget =
    target ??
    (availableTargets.some(({ id }) => id === suggestedTarget) ? suggestedTarget : undefined)
  const targetPrompt = t(
    strategy?.targetPrompt ??
      (requestingWard
        ? 'Protection target'
        : targetKind === 'vote-plan'
          ? 'Vote target'
          : targetKind === 'shield-tip'
            ? 'Whose shield to discuss'
            : targetKind === 'broker-shield'
              ? 'Shield recipient'
              : 'Guest to discuss')
  )
  const surveySummary =
    strategy?.surveyBetrayer !== undefined
      ? t(
          strategy.surveyBetrayer
            ? 'Your survey found at least one Betrayer in the group.'
            : 'Your survey found no Betrayers in the group.'
        )
      : undefined
  const roleOptions =
    sharingReading && peerFollowUp
      ? roleReadingChoices(peerFollowUp.readings, target)
      : roleCard?.id === 'answer-extrasense-question' && peerFollowUp && peerFollowUp.question
        ? roleReplyChoices(peerFollowUp.question)
        : []
  const roleOption =
    roleOptions.find(({ label }) => label === pickedRoleOption) ??
    (sharingReading ? roleOptions[0] : undefined)
  const roleMove: RoleCoordinationMove | undefined =
    strategy && (!strategyTargetIds || availableTargets.some(({ id }) => id === pickedTarget))
      ? {
          kind: 'role-strategy',
          id: strategy.id,
          ...(pickedTarget !== undefined ? { targetId: pickedTarget } : {}),
        }
      : requestingWard && target && availableTargets.some(({ id }) => id === target)
        ? { kind: 'request-ward', targetId: target }
        : roleOption?.move

  useEffect(() => {
    if (!canAct || !selectedAction) return
    actionHeading.current?.scrollIntoView?.({ block: 'nearest' })
    actionOptions.current?.focus({ preventScroll: true })
  }, [canAct, selectedAction])

  const canExecute =
    canAct &&
    (intelMove
      ? Boolean(hasRealityMode && intelCommand && !intelReason)
      : Boolean(
          peer &&
          (roleMove ||
            (socialMove &&
              canUseBetrayalsAction(socialMove, hasRealityMode, hasDramaMode) &&
              contactMoves.includes(socialMove) &&
              !unavailable(socialMove) &&
              (!targetKind || availableTargets.some(({ id }) => id === target))))
        ))

  function execute() {
    if (!canExecute || !peer) return
    if (intelCommand && investigation) {
      investigation.act(intelCommand)
      chooseAction()
      return
    }
    if (roleMove && onRoleFollowUp) {
      onRoleFollowUp(peer.id, roleMove)
      chooseAction()
      return
    }
    if (!socialMove) return
    const witnessReportId =
      selectedAction === 'vote-plan' && offerCondition ? witness?.reportId : undefined
    const offerVoteFor =
      selectedAction === 'broker-shield' && offerCondition ? donor?.voteTargetId : undefined
    if (witnessReportId || offerVoteFor)
      onMove(socialMove, targetKind ? target : undefined, peer.id, {
        witnessReportId,
        offerVoteFor,
      })
    else onMove(socialMove, targetKind ? target : undefined, peer.id)
    chooseAction()
  }

  const condition =
    selectedAction === 'vote-plan' && witness
      ? t('Only if {name} testifies', { name: label(witness.witness) })
      : selectedAction === 'broker-shield' && donor?.voteTargetId && target
        ? t('Offer to vote for {name} in return', { name: label(donor.voteTargetId) })
        : undefined

  const focusedGuestCard = peer && (
    <>
      <button
        className="sp2-focus__clear"
        type="button"
        aria-label={t('Deselect {name} and show roster', { name: peer.name })}
        title={t('Close guest profile')}
        onClick={() => chooseContact(undefined)}
      >
        ×
      </button>
      <div
        className="sp2-focus__portrait"
        {...swipe}
        style={{ touchAction: 'pan-y' }}
        tabIndex={0}
        role="group"
        aria-label={t('Browse guests with left and right arrows')}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          browse(event.key === 'ArrowLeft' ? -1 : 1)
        }}
      >
        <PlayerAvatar player={peer} size="lg" affinity={affinity} relationshipScale="signed" />
      </div>
      <div className="sp2-focus__copy sp2-focus__copy--clearable" data-social-tour="profile">
        <span className="sp2-focus__eyebrow">{t('Your read on')}</span>
        <h2>{peer.name}</h2>
        <div className="sp2-focus__status-line">
          {allied && <span className="sp2-focus__relationship">{t('Alliance')}</span>}
          {personalPact && (
            <span className="sp2-focus__relationship" data-social-pact="true">
              {t('Personal pact')}
            </span>
          )}
          {strained && <span className="sp2-focus__relationship">{t('Strained')}</span>}
          {!allied && !personalPact && !strained && (
            <span className="sp2-focus__relationship">
              {t((affinity ?? 0) > 0 ? 'Trust earned' : 'Uncertain')}
            </span>
          )}
          <span className="sp2-focus__status">{t('In the castle')}</span>
        </div>
        {pact && (
          <div className="sp2-focus__commitments" aria-label={t('Shared commitments')}>
            <span>
              {t(
                pact.witnessReportId
                  ? 'Vote pact · {name} if the witness speaks'
                  : 'Vote pact · {name}',
                {
                  name: label(pact.suspectId),
                }
              )}
            </span>
          </div>
        )}
        {needsCover && (
          <div className="sp2-focus__commitments" aria-label={t('Witness condition')}>
            <span>{t('Will testify if protected at Night.')}</span>
          </div>
        )}
        {moveKinds.includes('ask-shield') && publicNightShieldWinnerIds.includes(peer.id) && (
          <div className="sp2-focus__commitments" aria-label={t('Public Night Shield win')}>
            <span>{t('Won a Night Shield. They may have passed it on.')}</span>
          </div>
        )}
        {peerShieldReport && moveKinds.includes('ask-shield') && (
          <div className="sp2-focus__commitments" aria-label={t('Night Shield report')}>
            <span>
              {t(
                peerShieldReport.changedStory
                  ? 'Mixed messages about their shield'
                  : peerShieldReport.witnessedGift
                    ? 'You gave them a Night Shield'
                    : peerShieldReport.claim === 'has'
                      ? 'Says they have a Night Shield'
                      : 'Says they have no Night Shield'
              )}
            </span>
          </div>
        )}
        <div
          className="sp2-focus__meter"
          aria-label={t('Trust')}
          role="meter"
          aria-valuemin={-30}
          aria-valuemax={100}
          aria-valuenow={affinity ?? 0}
          data-negative={(affinity ?? 0) < 0 || undefined}
        >
          <span style={{ width: `${Math.max(6, Math.abs(affinity ?? 0))}%` }} />
        </div>
        {!canAct && <p>{t(seasonEndedHint)}</p>}
      </div>
      {profile && (
        <BetrayalsGuestProfile
          key={peer.id}
          profile={profile}
          locked={!hasRealityMode}
          onUnlock={!hasRealityMode ? () => onUpgrade?.('realityMode') : undefined}
        />
      )}
    </>
  )

  return (
    <dialog
      ref={dialog}
      className="sp2-backdrop betrayals-social-dialog"
      aria-label={t('Social')}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <a className="sp2-skip-link" href="#betrayals-social-body">
        {t(canAct ? 'Skip to actions' : 'Skip to relationships')}
      </a>
      <div className="sp2-modal sp2-modal--normal">
        <header className="sp2-header">
          <span className="sp2-header__identity">
            <span className="sp2-header__title">{t('Social')}</span>
            <span className="sp2-header__subtitle">{t('Castle relationships')}</span>
          </span>
          <div
            className="sp2-header__resources sp2-header__resources--normal"
            data-social-tour={canAct ? 'resources' : undefined}
          >
            {canAct && (
              <>
                <span
                  className="sp2-energy-chip"
                  aria-live="polite"
                  aria-label={t('Energy: {amount}', { amount: resources.energy })}
                  title={t('Energy')}
                >
                  {socialResourceIcons.energy} {resources.energy}
                </span>
                <span
                  className="sp2-resource-chip sp2-resource-chip--influence"
                  aria-live="polite"
                  aria-label={t('Influence: {amount}', { amount: resources.influence })}
                  title={t('Influence')}
                >
                  {socialResourceIcons.influence} {resources.influence}
                </span>
                <span
                  className="sp2-resource-chip sp2-resource-chip--info"
                  aria-live="polite"
                  aria-label={t('Info: {amount}', { amount: resources.info })}
                  title={t('Info')}
                >
                  {socialResourceIcons.info} {resources.info}
                </span>
              </>
            )}
          </div>
          <GameBackButton
            className="sp2-header__close"
            label={t('Close social panel')}
            onClick={onClose}
          />
        </header>
        {canAct && resources.energy === 0 && energyRecharge && (
          <BetrayalsEnergyRecharge offer={energyRecharge} amount={SOCIAL_RECHARGE_ENERGY} />
        )}

        <div
          id="betrayals-social-body"
          className={'sp2-body' + (peer && canAct ? ' sp2-body--focused-target' : '')}
        >
          {!peer && !alliance && contacts.length > 0 && (
            <section
              className="sp2-hubmates"
              data-social-tour="roster"
              aria-label={t('Player roster')}
            >
              <div className="sp2-section-heading">
                <span className="sp2-section-heading__title">{t('Choose a guest')}</span>
              </div>
              <PlayerList
                players={contacts}
                humanPlayerId={actorId}
                relationships={relationships}
                selectedIds={new Set()}
                playerLimitedRead
                currentDay={day}
                onSelectionChange={(_, { primaryTargetId }) =>
                  chooseContact(primaryTargetId ?? undefined)
                }
              />
            </section>
          )}
          {!peer && groups.length > 0 && (
            <section className="sp2-hubmates" aria-label={t('Your alliances')}>
              <div className="sp2-section-heading">
                <span className="sp2-section-heading__title">{t('Your alliances')}</span>
              </div>
              <div className="sp2-consult-alliance-picker__chips">
                {groups.map((group) => (
                  <BetrayalsAllianceChip
                    key={group.id}
                    name={allianceTitle(group)}
                    selected={alliance?.id === group.id}
                    onClick={() =>
                      setAllianceChoice(alliance?.id === group.id ? undefined : { id: group.id })
                    }
                  />
                ))}
              </div>
            </section>
          )}
          {alliance && (
            <BetrayalsAllianceGroup
              group={{ ...alliance, name: allianceTitle(alliance) }}
              actor={{
                id: actorId,
                name: t('You'),
                avatar: cast.find(({ id }) => id === actorId)?.portrait ?? '',
                status: 'active',
              }}
              contacts={contacts}
              selectedMember={member?.id}
              onChooseMember={(id) => {
                if (!manageAlliance || alliance.conclave) {
                  chooseContact(id)
                  return
                }
                setAllianceChoice({ id: alliance.id, memberId: member?.id === id ? undefined : id })
              }}
            />
          )}
          <section className={'sp2-focus' + (peer ? ' sp2-focus--active' : '')} hidden={!!alliance}>
            {peer ? (
              focusedGuestCard
            ) : (
              <>
                <span className="sp2-focus__empty-mark" aria-hidden="true" />
                <div className="sp2-focus__copy">
                  <span className="sp2-focus__eyebrow">{t('The castle is listening')}</span>
                  <h2>
                    {t(
                      canAct && contacts.length
                        ? 'Who do you want to approach?'
                        : 'Private conversations'
                    )}
                  </h2>
                  <p>
                    {t(
                      !canAct
                        ? seasonEndedHint
                        : contacts.length
                          ? 'Choose a guest to see your relationship and make a move.'
                          : 'No guests are available to speak.'
                    )}
                  </p>
                </div>
              </>
            )}
          </section>
          {peer &&
            canAct &&
            !alliance &&
            !openingPactContact &&
            renderLiveChat?.(peer.id, (kind, targetId) => {
              if (!phaseActions.some(({ id }) => id === kind)) return
              setFilter('all')
              chooseAction(kind)
              if (kind === 'vote-plan' && targetId && voteTargetIds?.includes(targetId))
                setTarget(targetId)
            })}
          {alliance && canAct && planningOpen && renderAllianceLiveChat?.(alliance.id)}

          {!peer && !alliance && investigation && (
            <button
              className="house-pulse__summary betrayals-social-pulse"
              type="button"
              aria-label={t(hasMyPulse ? 'Open My Pulse' : 'Open season log')}
              aria-haspopup="dialog"
              onClick={() => investigation.openPulse()}
            >
              <span className="house-pulse__mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M2.5 12s3.7-6 9.5-6 9.5 6 9.5 6-3.7 6-9.5 6-9.5-6-9.5-6Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </span>
              <span>
                <strong>{t(hasMyPulse ? 'My Pulse' : 'Season log')}</strong>
                <small>{t('Day {day}', { day })}</small>
              </span>
              <em>
                {t(
                  hasMyPulse
                    ? 'Track your story, gathered intel and commitments.'
                    : 'Review events from this season.'
                )}
              </em>
              <b>{t('Open')}</b>
            </button>
          )}
          {!peer && !alliance && intel}
          {!peer && canAct && planningOpen && (onGeneralMove || (alliance && manageAlliance)) && (
            <BetrayalsGeneralActions
              key={alliance ? alliance.id + ':' + (member?.id ?? '') : 'castle'}
              contacts={contacts}
              energy={resources.energy}
              realityMode={realityMode}
              phase={phase}
              day={day}
              actorId={actorId}
              notes={notes}
              hasRealityMode={hasRealityMode}
              betrayerContactIds={betrayerContactIds}
              voteTargetIds={voteTargetIds}
              alliance={alliance}
              member={member}
              onUpgrade={() => onUpgrade?.('realityMode')}
              onMove={onGeneralMove}
              onAllianceChange={manageAlliance}
            />
          )}

          {canAct && peer && (
            <section className="sp2-moves" aria-label={t('Social actions')}>
              <div className="sp2-moves__top" ref={actionHeading}>
                <div className="sp2-moves__heading">
                  <div>
                    <span className="sp2-section-heading__eyebrow">{t('Your move')}</span>
                    <span className="sp2-section-heading__title">{t('Set the tone')}</span>
                  </div>
                  <button
                    className="sp2-execute sp2-moves__execute"
                    type="button"
                    disabled={!canExecute}
                    onClick={execute}
                  >
                    {t(
                      selectedAction === 'shield-gift'
                        ? 'Give shield'
                        : selectedAction === 'reveal-castle-role'
                          ? 'Tell guest'
                          : 'Execute'
                    )}
                  </button>
                </div>
                {recruitmentClaim?.sharedWith === peer.id ? (
                  <p>You told this guest about the anonymous invitation.</p>
                ) : recruitmentClaim &&
                  !recruitmentClaim.sharedWith &&
                  recruitmentClaim.allies.includes(peer.id) ? (
                  <button
                    type="button"
                    className="betrayals-inline-action"
                    onClick={() => recruitmentClaim.onShare(peer.id)}
                  >
                    Tell this ally about the anonymous invitation
                  </button>
                ) : null}
                {nightShieldCount > 0 && moveKinds.includes('shield-gift') && (
                  <p className="betrayals-shield-count">
                    {t(
                      nightShieldCount === 1
                        ? 'You hold 1 Night Shield. You can give a shield away before voting.'
                        : 'You hold 2 Night Shields. You can give a shield away before voting.'
                    )}
                  </p>
                )}
                {phaseFilters.length > 1 && (
                  <div
                    className="sp2-move-filters"
                    role="tablist"
                    aria-label={t('Action categories')}
                  >
                    {phaseFilters.map(({ id, label: title }) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={id === activeFilter}
                        className={id === activeFilter ? 'is-active' : ''}
                        onClick={() => {
                          setFilter(id)
                          chooseAction()
                        }}
                      >
                        {t(title)}
                      </button>
                    ))}
                  </div>
                )}
                {surveySummary && (
                  <div
                    ref={actionOptions}
                    className="sp2-consult-alliance-picker betrayals-action-picker"
                    tabIndex={-1}
                  >
                    <span className="betrayals-action-picker__label">{surveySummary}</span>
                  </div>
                )}
                {(targetKind || sharingReading || requestingWard || strategyTargetIds) && (
                  <div
                    ref={actionOptions}
                    className="sp2-consult-alliance-picker betrayals-action-picker"
                    role="group"
                    aria-label={targetPrompt}
                    tabIndex={-1}
                  >
                    <span className="betrayals-action-picker__label">{targetPrompt}</span>
                    <div className="sp2-consult-alliance-picker__chips">
                      {availableTargets.map((player) => (
                        <HubmateChoiceChip
                          key={player.id}
                          player={player}
                          selected={player.id === pickedTarget}
                          onClick={() => {
                            setTarget(player.id)
                            setPickedRoleOption(undefined)
                            setOfferCondition(false)
                          }}
                        />
                      ))}
                    </div>
                    {sharingReading && roleOptions.length === 1 && roleOption && (
                      <span className="betrayals-action-picker__label">{t(roleOption.label)}</span>
                    )}
                  </div>
                )}
                {roleOptions.length > 1 && (
                  <div
                    ref={sharingReading ? undefined : actionOptions}
                    className="sp2-consult-alliance-picker betrayals-action-picker"
                    role="group"
                    aria-label={t(sharingReading ? 'Reading to share' : 'Reply')}
                    tabIndex={-1}
                  >
                    <span className="betrayals-action-picker__label">
                      {t(sharingReading ? 'Reading to share' : 'Reply')}
                    </span>
                    <div className="sp2-consult-alliance-picker__chips">
                      {roleOptions.map(({ label }) => (
                        <button
                          key={label}
                          type="button"
                          className="hubmate-choice-chip"
                          aria-pressed={label === roleOption?.label}
                          onClick={() => setPickedRoleOption(label)}
                        >
                          {t(label)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {condition && (
                  <button
                    type="button"
                    className="hubmate-choice-chip"
                    aria-pressed={offerCondition}
                    onClick={() => setOfferCondition(!offerCondition)}
                  >
                    {condition}
                  </button>
                )}
                {selectedAction === 'leave-account' && account && (
                  <p className="betrayals-shield-count">
                    {t('{guest} would receive your account about {subject}.', {
                      guest: label(peer.id),
                      subject: label(account.guestId),
                    })}
                  </p>
                )}
                {intelMove && investigation && (
                  <div
                    ref={actionOptions}
                    className="betrayals-investigation-pickers"
                    role="group"
                    aria-label={t('Investigation choices')}
                    tabIndex={-1}
                  >
                    <BetrayalsInvestigationOptions
                      move={intelMove}
                      choices={accountChoices}
                      account={selectedAccount}
                      contacts={eligible}
                      remaining={investigation.remaining}
                      input={investigationInput}
                      onChange={setInvestigationInput}
                      name={label}
                    />
                  </div>
                )}
                {intelReason && <p className="betrayals-shield-count">{t(intelReason)}</p>}
              </div>
              {hasRealityMode && profile && investigation && (
                <BetrayalsInvestigationResult
                  profile={profile}
                  account={selectedAccount ?? profile.accounts[0]}
                  investigation={investigation}
                  name={label}
                  day={day}
                />
              )}
              <div className="sp2-action-grid" role="tabpanel" aria-label={t('Available actions')}>
                {phaseActions
                  .filter((action) => inFilter(action, activeFilter))
                  .map((action) => {
                    const id = action.id
                    const intel = isInvestigationMove(id)
                    const cost =
                      id === 'review' || isRoleFollowUpAction(id)
                        ? { energy: 0, influence: 0, info: 0 }
                        : intel
                          ? investigationCost
                          : socialMoveCost(id, realityMode)
                    const reason = intel
                      ? hasRealityMode && id !== 'review'
                        ? id === 'observe'
                          ? investigation?.reason({ kind: id, guestId: peer.id, focus: 'actions' })
                          : resources.energy < investigationCost.energy
                            ? t('Requires {amount} Energy.', { amount: investigationCost.energy })
                            : undefined
                        : undefined
                      : isRoleFollowUpAction(id)
                        ? undefined
                        : unavailable(id)
                    return (
                      <ActionCard
                        key={id}
                        resourceIcons={socialResourceIcons}
                        action={{
                          ...action,
                          title: t(action.title),
                          description: t(action.description),
                          baseCost: cost.energy,
                        }}
                        costs={cost}
                        selected={id === selectedAction}
                        premiumLocked={
                          !hasRealityMode &&
                          (intel ||
                            (id !== 'ask-special-role' &&
                              id !== 'reveal-castle-role' &&
                              !isRoleFollowUpAction(id) &&
                              isPremiumBetrayalsAction(id)))
                        }
                        onPremiumLockedClick={() => onUpgrade?.('realityMode')}
                        disabled={Boolean(reason)}
                        disabledMessage={reason && t(reason)}
                        onClick={() => chooseAction(id === selectedAction ? undefined : id)}
                      />
                    )
                  })}
              </div>
            </section>
          )}
        </div>

        <footer className="sp2-footer sp2-footer--unified">
          <div className="sp2-recent sp2-recent--unified">
            <CastleWire notes={notes} latest={latest} actorId={actorId} label={label} />
          </div>
        </footer>
      </div>
      {peer
        ? renderGuide?.(
            personalPact && peer.id === openingPactContact ? 'social-pact' : undefined,
            'social-profile',
            canAct ? 'social-resources' : undefined,
            canAct ? 'social-actions' : undefined
          )
        : !alliance && contacts.length > 0
          ? renderGuide?.('social-roster')
          : null}
    </dialog>
  )
}
