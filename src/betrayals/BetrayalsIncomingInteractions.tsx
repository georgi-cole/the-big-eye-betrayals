import { welcomeCopy } from './firstSeasonOpeningCopy'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import {
  IncomingInboxCardHeader,
  IncomingInboxHeader,
  IncomingInboxReply,
} from '../components/IncomingInteractionsInbox/IncomingInboxChrome'
import type { IncomingInteractionIconName } from '../components/IncomingInteractionsInbox/IncomingInteractionIcon'
import PlayerAvatar from '../components/PlayerAvatar/PlayerAvatar'
import StoreProductIcon from '../components/StoreProductModal/StoreProductIcon'
import { BetrayalsEnergyRecharge, type EnergyRechargeOffer } from './BetrayalsEnergyRecharge'
import { BetrayalsResourceCosts } from './BetrayalsResourceCosts'
import { confrontationDialogue } from './confrontationDialogue'
import {
  canDiscussIncomingInLive,
  canFollowUpDiscussedIncoming,
  type IncomingAction,
  type IncomingInteraction,
} from './incoming'
import { isPremiumCastleChoice } from './premiumAccess'
import type { IncomingAnswer, LiveConnectionOutcome } from './run'
import { BetrayalsLiveChat } from './BetrayalsLiveChat'
import {
  getBetrayalsLiveStatus,
  hasBetrayalsLiveIncomingReply,
  rememberBetrayalsLiveOpener,
  type BetrayalsLiveRoom,
} from './betrayalsLiveClient'
import {
  BETRAYALS_RESOURCE_HELP,
  BETRAYALS_RESOURCE_ICONS,
  BETRAYALS_RESOURCE_NAMES,
} from './socialResourcePresentation'
import { INBOX_RECHARGE_ENERGY, type SocialResources } from './socialResources'
import '../components/SocialPanelV2/ActionCard.css'
import './betrayals-incoming.css'
import './ceremonyActions.css'

type Props = {
  interactions: readonly IncomingInteraction[]
  resources?: SocialResources
  energyRecharge?: EnergyRechargeOffer
  onRespond: (id: string, answer: IncomingAction) => void
  onClose: () => void
  hasRealityMode?: boolean
  hasMyPulse?: boolean
  readIds?: ReadonlySet<string>
  onRead?: (id: string) => void
  onDiscussVote?: (speakerId: string, interactionId: string) => void
  onOpenIntel?: (guestId: string) => void
  initialLiveInteraction?: string
  liveRoomFor?: (interaction: IncomingInteraction) => BetrayalsLiveRoom | null
  onLiveReply?: (
    interaction: IncomingInteraction,
    requestId: string,
    outcome?: LiveConnectionOutcome
  ) => void
}

type BlockedReply = { resource: keyof SocialResources; cost: number }

function InboxReplyDialog({
  block,
  availableEnergy,
  energyRecharge,
  closeLabel = 'Back to Inbox',
  onClose,
}: {
  block: BlockedReply
  availableEnergy?: number
  energyRecharge?: EnergyRechargeOffer
  closeLabel?: string
  onClose: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const ref = useRef<HTMLDialogElement>(null)
  const resource = BETRAYALS_RESOURCE_NAMES[block.resource]
  const help = BETRAYALS_RESOURCE_HELP[block.resource]
  const title =
    resource === 'Energy' && availableEnergy === 0
      ? t('Out of Energy')
      : t('Not enough {resource}', { resource: t(resource) })

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const trigger = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="betrayals-utility-dialog betrayals-inbox__reply-dialog"
      aria-labelledby="betrayals-inbox-reply-title"
      aria-describedby="betrayals-inbox-reply-description betrayals-inbox-reply-help"
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="betrayals-utility-dialog__inner">
        <header className="betrayals-utility-dialog__header">
          <h2 id="betrayals-inbox-reply-title">{title}</h2>
        </header>
        <p id="betrayals-inbox-reply-description">
          {t('This reply costs {cost} {resource}.', { cost: block.cost, resource: t(resource) })}
        </p>
        <p id="betrayals-inbox-reply-help">{t(help)}</p>
        {resource === 'Energy' && energyRecharge && (
          <BetrayalsEnergyRecharge
            amount={INBOX_RECHARGE_ENERGY}
            showHeading={false}
            offer={{
              ...energyRecharge,
              watch: async () => {
                const earned = await energyRecharge.watch()
                if (earned) onClose()
                return earned
              },
            }}
          />
        )}
        <button type="button" className="betrayals-inline-action" onClick={onClose}>
          {t(closeLabel)}
        </button>
      </div>
    </dialog>
  )
}

type ConversationCard = {
  icon: IncomingInteractionIconName
  label: string
  priority: 'low' | 'medium'
  choices: Partial<Record<IncomingAnswer, string>> & Record<'dismiss', string>
}

const cards: Record<IncomingInteraction['kind'], ConversationCard> = {
  'castle-role-request': {
    icon: 'deal_offer',
    label: 'Castle Role request',
    priority: 'medium',
    choices: { engage: "I'll keep it in mind", dismiss: 'Decline request' },
  },
  'castle-moment': {
    icon: 'check_in',
    label: 'Castle conversation',
    priority: 'low',
    choices: { dismiss: 'Pass' },
  },
  'welcome-breakfast': {
    icon: 'check_in',
    label: 'At breakfast',
    choices: welcomeCopy.talkAnswers,
    priority: 'medium',
  },
  'quiet-castle': {
    icon: 'check_in',
    label: 'Checking in',
    priority: 'low',
    choices: { engage: 'Talk it through', dismiss: 'Pass' },
  },
  'table-aftermath': {
    icon: 'check_in',
    label: 'After the Round Table',
    priority: 'medium',
    choices: { engage: 'Hear their side', dismiss: 'Pass' },
  },
  confidence: {
    icon: 'check_in',
    label: 'Private check-in',
    priority: 'low',
    choices: { engage: 'Take a walk', dismiss: 'Pass' },
  },
  alliance: {
    icon: 'alliance_proposal',
    label: 'Alliance proposal',
    priority: 'medium',
    choices: { engage: 'Work together', listen: 'Stay friendly', dismiss: 'Pass' },
  },
  'vote-plan': {
    icon: 'deal_offer',
    label: 'Vote plan',
    priority: 'medium',
    choices: { engage: 'Agree to the plan', listen: 'Hear them out', dismiss: 'Pass' },
  },
  'shield-question': {
    icon: 'other',
    label: 'Night Shield question',
    priority: 'medium',
    choices: { engage: 'Say I have one', listen: 'Say I have none', dismiss: 'Keep it private' },
  },
  'shield-message': {
    icon: 'gossip',
    label: 'Night Shield talk',
    priority: 'low',
    choices: { engage: 'Acknowledge', dismiss: 'Pass' },
  },
  'shield-gift': {
    icon: 'other',
    label: 'Night Shield received',
    priority: 'medium',
    choices: { engage: 'Acknowledge', dismiss: 'Dismiss message' },
  },
  'shield-request': {
    icon: 'deal_offer',
    label: 'An ally needs a shield',
    priority: 'medium',
    choices: { engage: 'Give a Night Shield', dismiss: 'Keep my shield' },
  },
}

const answerStyles = { engage: 'positive', listen: 'neutral', dismiss: 'dismiss' } as const
const shieldPlanReplies = {
  keep: "I'm holding on to it for tonight.",
  'open-to-gift': 'I might pass it on if someone I trust needs it.',
  private: "I'm keeping my plans to myself.",
}

function hasOpenFollowUp({ response, shieldFollowUp }: IncomingInteraction) {
  return response !== 'dismiss' && (shieldFollowUp?.canRequest || shieldFollowUp?.canAskPlans)
}

function InboxVipEye({ feature }: { feature: 'Reality Mode' | 'My Pulse' }) {
  return (
    <span className="ac-card__premium-badge" aria-hidden="true" title={`Unlock ${feature}`}>
      <StoreProductIcon name="vip" />
    </span>
  )
}

function IncomingReplies({
  interaction,
  onRespond,
  onBlockedReply,
  onDiscussVote,
  onOpenLive,
  hasRealityMode,
}: {
  interaction: IncomingInteraction
  onRespond: (answer: IncomingAction) => void
  onBlockedReply: (block: BlockedReply) => void
  onDiscussVote?: () => void
  onOpenLive?: () => void
  hasRealityMode: boolean
}) {
  const { t } = useBetrayalsLanguage()
  const { kind, response, shieldFollowUp, castleMoment, confrontation, roleRequest } = interaction
  const canFollowUp = canFollowUpDiscussedIncoming(interaction)
  const canAnswer = !response || canFollowUp
  const mixed = Boolean(onOpenLive && !response)
  if (!canAnswer && !hasOpenFollowUp(interaction)) return null

  const choices = interaction.welcomeBreakfast?.pact ? welcomeCopy.pactAnswers : cards[kind].choices
  const answers: readonly IncomingAnswer[] =
    confrontation || (castleMoment && canFollowUp)
      ? []
      : (canFollowUp && kind === 'vote-plan') || interaction.policy === 'acknowledgement-required'
        ? ['engage']
        : castleMoment
          ? ['dismiss']
          : ['engage', 'listen', 'dismiss']
  const directReplies = (canAnswer ? answers : []).flatMap((answer) => {
    if (answer === 'engage' && interaction.voteAgreement === 'spent') return []
    let label = choices[answer]
    if (answer === 'dismiss' && interaction.required && choices.dismiss === 'Pass')
      label = 'Decline'
    if (answer === 'listen' && interaction.coordinatedVote) label = 'Hear the plan'
    if (answer === 'listen' && roleRequest?.promise) label = "I'll keep it in mind"
    if (answer === 'engage' && roleRequest?.promise) label = 'Make the promise'
    if (answer === 'engage' && interaction.voteAgreement === 'current') label = 'Keep our plan'
    if (!label) return []

    const action =
      interaction.policy === 'acknowledgement-required'
        ? 'acknowledge'
        : interaction.required && answer === 'dismiss'
          ? 'decline'
          : answer
    return [
      {
        answer,
        button: (
          <IncomingInboxReply
            key={answer}
            tone={answerStyles[answer]}
            onClick={() => onRespond(action)}
          >
            {t(label)}
          </IncomingInboxReply>
        ),
      },
    ]
  })

  const extraReplies = []
  if (confrontation && !response) {
    for (const choice of Object.keys(
      confrontationDialogue
    ) as (keyof typeof confrontationDialogue)[]) {
      extraReplies.push(
        <IncomingInboxReply key={choice} tone="neutral" onClick={() => onRespond(choice)}>
          {t(confrontationDialogue[choice].label)}
        </IncomingInboxReply>
      )
    }
  }
  if (response !== 'dismiss' && shieldFollowUp?.canRequest) {
    extraReplies.push(
      <IncomingInboxReply
        key="request-shield"
        tone="positive"
        onClick={() => onRespond('request-shield')}
      >
        {t('Request the shield')}
      </IncomingInboxReply>
    )
  }
  if (response !== 'dismiss' && shieldFollowUp?.canAskPlans) {
    extraReplies.push(
      <IncomingInboxReply
        key="ask-shield-plans"
        tone="neutral"
        onClick={() => onRespond('ask-shield-plans')}
      >
        {t('Ask about shield plans')}
      </IncomingInboxReply>
    )
  }
  if (canAnswer && castleMoment) {
    const available = ({ action, shortfall }: (typeof castleMoment.options)[number]) =>
      !shortfall && (hasRealityMode || !isPremiumCastleChoice(action))
    const options = mixed
      ? [...castleMoment.options].sort((a, b) => Number(available(b)) - Number(available(a)))
      : castleMoment.options
    for (const { action, label, cost, shortfall } of options) {
      const locked = !hasRealityMode && isPremiumCastleChoice(action)
      extraReplies.push(
        <button
          key={action}
          type="button"
          className="inbox-action inbox-action--neutral betrayals-inbox__reply"
          aria-description={locked ? t('Reality Mode feature') : undefined}
          onClick={(event) => {
            if (!shortfall) return onRespond(action)
            event.currentTarget.focus()
            onBlockedReply({ resource: shortfall, cost: cost[shortfall] })
          }}
        >
          <span>{t(label)}</span>
          <span className="betrayals-inbox__reply-price">
            <BetrayalsResourceCosts cost={cost} />
            {locked && <InboxVipEye feature="Reality Mode" />}
          </span>
        </button>
      )
    }
  }
  const counter = canAnswer &&
    kind === 'vote-plan' &&
    interaction.voteAgreement !== 'spent' &&
    onDiscussVote && (
      <IncomingInboxReply tone="neutral" onClick={onDiscussVote}>
        {t('Counter in Social')}
      </IncomingInboxReply>
    )
  const skip = directReplies.find(({ answer }) => answer === 'dismiss')?.button
  const quickReplies = [
    ...extraReplies,
    ...directReplies.filter(({ answer }) => answer !== 'dismiss').map(({ button }) => button),
  ]
  return (
    <div
      className={[
        'inbox-item__actions',
        mixed && 'betrayals-inbox__mixed-replies',
        castleMoment && !mixed && 'betrayals-inbox__castle-actions',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {mixed && (
        <button
          type="button"
          className="inbox-action betrayals-inbox__open-live"
          onClick={onOpenLive}
        >
          {t('Open conversation')}
        </button>
      )}
      {mixed ? quickReplies.slice(0, skip ? 2 : 3) : quickReplies}
      {skip}
      {!mixed && counter}
    </div>
  )
}

function outcome(
  {
    response,
    kind,
    speaker,
    target,
    castleMoment,
    coordinatedVote,
    roleRequestReply,
    welcomeBreakfast,
  }: IncomingInteraction,
  t: ReturnType<typeof useBetrayalsLanguage>['t']
) {
  const name = speaker.name
  if (response === 'countered') return t('You countered this vote plan in Social.')
  if (response === 'discussed-live') return t('You finished the conversation.')
  if (castleMoment?.response) {
    return t(
      {
        shared: 'You finished the conversation.',
        live: 'You finished the conversation.',
        guarded: 'They held back. There may be another side to hear.',
        firsthand: 'Their firsthand account is in Intel.',
        hearsay: 'Their secondhand account is in Intel.',
        observed: 'Your sighting is in Intel.',
        passed: 'You let the moment pass.',
      }[castleMoment.response]
    )
  }
  if (welcomeBreakfast) {
    if (response === 'dismiss') return t(welcomeBreakfast.wait)
    if (welcomeBreakfast.pact && response === 'listen') return t(welcomeBreakfast.explanation)
    if (welcomeBreakfast.pact && response === 'engage' && welcomeBreakfast.pactActive)
      return t(welcomeCopy.pactConfirmed)
    return t(welcomeCopy.replySaved)
  }
  if (kind === 'castle-role-request') {
    if (response === 'dismiss') return t("You declined {name}'s request.", { name })
    if (roleRequestReply === 'promise')
      return t('You made a conditional promise to {name}.', { name })
    return t('You told {name} you would consider their request.', { name })
  }
  if (kind === 'shield-request')
    return response === 'engage'
      ? t('You passed a Night Shield to {name} in private.', { name })
      : t('You kept your Night Shield.')
  if (kind === 'shield-question') {
    if (response === 'engage') return t('You told {name} you have a Night Shield.', { name })
    if (response === 'listen') return t('You told {name} you have no Night Shield.', { name })
    return t('You kept your Night Shield status private with {name}.', { name })
  }
  if (kind === 'shield-gift')
    return t('The handoff from {name} was recorded in your private notes.', { name })
  if (kind === 'shield-message') return t('You heard what {name} had to say.', { name })
  if (kind === 'table-aftermath' && response === 'engage')
    return target
      ? t('{name} went over their ballot for {target} with you.', { name, target: target.name })
      : t('{name} heard you out and asked to start fresh before the next vote.', { name })
  if (response === 'dismiss') return t('You let {name} go.', { name })
  if (response === 'listen' && target && coordinatedVote)
    return t('You heard {name}’s plan for shifting the vote toward {target}.', {
      name,
      target: target.name,
    })
  if (response === 'listen')
    return target
      ? t('{name} shared their suspicion of {target}.', { name, target: target.name })
      : t('You heard {name} out and left the offer open.', { name })
  if (target)
    return t('You and {name} agreed to back a vote for {target}.', { name, target: target.name })
  return kind === 'alliance'
    ? t('You and {name} agreed to look out for each other.', { name })
    : t('Your quiet conversation with {name} earned some trust.', { name })
}

function hasIncomingFeedback({ response, shieldFollowUp }: IncomingInteraction) {
  return Boolean(response || shieldFollowUp?.requestAccepted !== undefined || shieldFollowUp?.plan)
}

function IncomingFeedback({
  interaction,
  children,
}: {
  interaction: IncomingInteraction
  children?: ReactNode
}) {
  const { t, castName } = useBetrayalsLanguage()
  const { castleMoment: moment, confrontation, shieldFollowUp, speaker } = interaction
  const confrontationReply = confrontation?.reply
  const replies = []
  if (shieldFollowUp?.requestAccepted !== undefined) {
    replies.push(
      shieldFollowUp.requestAccepted
        ? "Here. Take it. You're covered tonight."
        : "I'm not handing it over."
    )
  }
  if (shieldFollowUp?.plan) replies.push(shieldPlanReplies[shieldFollowUp.plan])
  return (
    <div className="inbox-item__feedback betrayals-inbox__result">
      <div className="betrayals-inbox__response" aria-label={t('Response')} aria-live="polite">
        {confrontationReply ? (
          <>
            <p className="betrayals-inbox__player-line">
              <strong>{t('You')}</strong> {t(confrontationDialogue[confrontationReply.choice].line)}
            </p>
            <p className="inbox-item__outcome">
              <strong>{castName(speaker.id, speaker.name)}</strong>{' '}
              {t(
                confrontationDialogue[confrontationReply.choice].replies[confrontationReply.outcome]
              )}
            </p>
          </>
        ) : replies.length > 0 ? (
          replies.map((reply) => (
            <p className="inbox-item__outcome" key={reply}>
              {t(reply)}
            </p>
          ))
        ) : (
          <p className="inbox-item__outcome">
            {moment?.personalDetail
              ? t(moment.personalDetail)
              : (moment?.reportText ?? moment?.reply ?? outcome(interaction, t))}
          </p>
        )}
      </div>
      {children}
    </div>
  )
}

function InboxMessage({
  interaction,
  read,
  onRead,
  onRespond,
  onBlockedReply,
  onDiscussVote,
  onOpenIntel,
  onOpenLive,
  hasRealityMode,
  hasMyPulse,
}: {
  interaction: IncomingInteraction
  read: boolean
  onRead: (id: string) => void
  onRespond: Props['onRespond']
  onBlockedReply: (block: BlockedReply) => void
  onDiscussVote?: Props['onDiscussVote']
  onOpenIntel?: Props['onOpenIntel']
  onOpenLive?: () => void
  hasRealityMode: boolean
  hasMyPulse: boolean
}) {
  const { t, castName } = useBetrayalsLanguage()
  const cardRef = useRef<HTMLDivElement>(null)
  const { id, kind, speaker, response, text, roleRequest, target } = interaction
  const moment = interaction.castleMoment
  const { icon, label, priority } = cards[kind]
  const unread = !read && !response
  const showFeedback = hasIncomingFeedback(interaction)
  const caseGuest = interaction.roleReturnOpinion?.caseGuest
  const advice = interaction.roleRequestAdvice
  const reportGuest = moment?.reportGuestId
  const callbackGuest = moment?.callbackGuestId
  function intelLink(guestId: string, label: string) {
    return (
      <button
        type="button"
        className="betrayals-ceremony-action--secondary betrayals-inbox__intel"
        aria-description={hasMyPulse ? undefined : t('My Pulse feature')}
        onClick={() => onOpenIntel?.(guestId)}
      >
        {t(label)}
        {!hasMyPulse && <InboxVipEye feature="My Pulse" />}
      </button>
    )
  }
  const intelLinks = onOpenIntel && (reportGuest || callbackGuest) && (
    <div className="betrayals-inbox__intel-links">
      {reportGuest && intelLink(reportGuest, 'Open in Intel')}
      {callbackGuest &&
        callbackGuest !== reportGuest &&
        intelLink(callbackGuest, 'Continue in Intel')}
    </div>
  )

  useEffect(() => {
    const element = cardRef.current
    if (!unread || !element) return
    if (typeof IntersectionObserver === 'undefined') {
      onRead(id)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.55)) {
          onRead(id)
          observer.disconnect()
        }
      },
      { threshold: 0.55 }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [id, onRead, unread])

  return (
    <div
      ref={cardRef}
      className={[
        'inbox-item',
        `inbox-item--priority-${priority}`,
        'inbox-item--policy-required',
        kind === 'alliance' && 'inbox-item--alliance',
        unread && 'inbox-item--unread',
        response && 'inbox-item--resolved',
      ]
        .filter(Boolean)
        .join(' ')}
      role="listitem"
    >
      <div className="betrayals-inbox__card-heading">
        <IncomingInboxCardHeader
          avatar={
            <PlayerAvatar
              size="sm"
              player={{
                id: speaker.id,
                name: speaker.name,
                avatar: speaker.portrait ?? '',
                status: 'active',
              }}
              showRelationshipOutline={false}
              showEvictedStyle={false}
            />
          }
          sender={castName(speaker.id, speaker.name)}
          icon={icon}
          typeLabel={t(interaction.title ?? label)}
          status={
            !response
              ? interaction.required
                ? t(
                    interaction.policy === 'acknowledgement-required'
                      ? 'Acknowledgment required'
                      : 'Reply required'
                  )
                : unread
                  ? t('New')
                  : null
              : null
          }
          unread={unread}
        />
        {onOpenIntel && !showFeedback && callbackGuest && intelLink(callbackGuest, 'Open Intel')}
      </div>
      {moment?.callback && <p className="inbox-item__outcome">{t(moment.callback)}</p>}
      <p className="inbox-item__text">
        {interaction.roleReturnOpinion
          ? t(text, {
              subject: target ? castName(target.id, target.name) : '',
              target: caseGuest ? castName(caseGuest.id, caseGuest.name) : '',
            })
          : roleRequest && target
            ? t(text, { target: castName(target.id, target.name) })
            : t(text)}
      </p>
      {advice && (
        <p className="inbox-item__outcome">
          {advice.lines
            .map((line) =>
              t(line, {
                subject: advice.subject ? castName(advice.subject.id, advice.subject.name) : '',
                previous: advice.previous ? castName(advice.previous.id, advice.previous.name) : '',
                alternative: advice.alternative
                  ? castName(advice.alternative.id, advice.alternative.name)
                  : '',
              })
            )
            .join(' ')}
        </p>
      )}
      {kind === 'castle-role-request' &&
        !advice &&
        !interaction.roleReturnOpinion &&
        target &&
        target.id !== speaker.id && (
          <p className="inbox-item__outcome">
            {t('They suggest considering {target}.', { target: castName(target.id, target.name) })}
          </p>
        )}
      {!response && roleRequest && !advice && !interaction.roleReturnOpinion && (
        <p className="inbox-item__outcome">{t(roleRequest.description)}</p>
      )}
      {!response && interaction.voteAgreement === 'spent' && (
        <p className="inbox-item__outcome">
          {t('You have already reconsidered this with them today.')}
        </p>
      )}
      {showFeedback && <IncomingFeedback interaction={interaction}>{intelLinks}</IncomingFeedback>}
      <IncomingReplies
        interaction={interaction}
        onRespond={(answer) => onRespond(id, answer)}
        onBlockedReply={onBlockedReply}
        onDiscussVote={onDiscussVote && (() => onDiscussVote(speaker.id, id))}
        onOpenLive={onOpenLive}
        hasRealityMode={hasRealityMode}
      />
    </div>
  )
}

export function BetrayalsIncomingInteractions({
  interactions,
  resources,
  energyRecharge,
  onRespond,
  onClose,
  readIds,
  onRead,
  onDiscussVote,
  onOpenIntel,
  initialLiveInteraction,
  liveRoomFor,
  onLiveReply,
  hasRealityMode = false,
  hasMyPulse = false,
}: Props) {
  const { t } = useBetrayalsLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [blockedReply, setBlockedReply] = useState<BlockedReply>()
  const [selectedId, setSelectedId] = useState(initialLiveInteraction)
  const [showScripted, setShowScripted] = useState(false)
  const [localReadIds, setLocalReadIds] = useState<ReadonlySet<string>>(() => new Set())
  const [recentIds, setRecentIds] = useState<ReadonlySet<string>>(() => new Set())
  const markRead = useCallback(
    (id: string) => {
      if (onRead) onRead(id)
      else setLocalReadIds((current) => (current.has(id) ? current : new Set([...current, id])))
    },
    [onRead]
  )

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (typeof dialog.showModal === 'function') {
      dialog.showModal()
      return () => dialog.close()
    }
    dialog.setAttribute('open', '')
    return () => dialog.removeAttribute('open')
  }, [])

  // Recover conversations completed before these invitations had a Live reply receipt.
  useEffect(() => {
    const answered = interactions.find((interaction) => {
      if (interaction.response || !canDiscussIncomingInLive(interaction)) return false
      const room = liveRoomFor?.(interaction)
      return (
        room && hasBetrayalsLiveIncomingReply(room, interaction.speaker.id, t(interaction.text))
      )
    })
    if (answered) onRespond(answered.id, 'live-reply')
  }, [interactions, liveRoomFor, onRespond, t])

  function respond(id: string, answer: IncomingAction) {
    setRecentIds((current) => new Set([...current, id]))
    onRespond(id, answer)
  }

  const pendingCount = interactions.filter(({ response }) => !response).length
  const current = interactions.filter(
    (entry) =>
      !entry.response ||
      recentIds.has(entry.id) ||
      (entry.response !== 'discussed-live' && hasOpenFollowUp(entry))
  )
  const alliances = current.filter(({ kind }) => kind === 'alliance')
  const messages = current.filter(({ kind }) => kind !== 'alliance')
  const history = interactions.filter((entry) => !current.includes(entry))
  const selected = interactions.find(({ id }) => id === selectedId)
  const selectedRoom = selected && liveRoomFor?.(selected)

  function openConversation(interaction: IncomingInteraction, room: BetrayalsLiveRoom) {
    rememberBetrayalsLiveOpener(room, interaction.speaker.id, t(interaction.text))
    markRead(interaction.id)
    setShowScripted(false)
    setSelectedId(interaction.id)
  }

  const renderMessage = (interaction: IncomingInteraction, allowLive = true) => {
    const room =
      allowLive &&
      !interaction.response &&
      canDiscussIncomingInLive(interaction) &&
      liveRoomFor?.(interaction)
    return (
      <InboxMessage
        key={interaction.id}
        interaction={interaction}
        read={(readIds ?? localReadIds).has(interaction.id)}
        onRead={markRead}
        onRespond={respond}
        onBlockedReply={setBlockedReply}
        onDiscussVote={onDiscussVote}
        onOpenIntel={onOpenIntel}
        onOpenLive={room ? () => openConversation(interaction, room) : undefined}
        hasRealityMode={hasRealityMode}
        hasMyPulse={hasMyPulse}
      />
    )
  }

  return (
    <dialog
      ref={dialogRef}
      className="inbox-backdrop betrayals-incoming-dialog"
      aria-label={t('Incoming interactions')}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="inbox-panel">
        <IncomingInboxHeader
          heading={
            selected && selectedRoom ? selectedRoom.speakers[0].name : t('Incoming Interactions')
          }
          closeLabel={t(selected && selectedRoom ? 'Back to inbox' : 'Close inbox')}
          summary={
            selected && selectedRoom
              ? t(showScripted ? 'Castle conversation' : 'Live conversation')
              : pendingCount
                ? t('{count} to answer', { count: pendingCount })
                : t('All caught up')
          }
          headerAction={
            selected &&
            selectedRoom &&
            showScripted && (
              <button
                type="button"
                className="betrayals-inbox__retry-live"
                onClick={() => setShowScripted(false)}
              >
                {t('Try Live chat')}
              </button>
            )
          }
          onClose={selected && selectedRoom ? () => setSelectedId(undefined) : onClose}
        />
        {selected && selectedRoom ? (
          <div className="betrayals-inbox__live">
            {!showScripted && (
              <BetrayalsLiveChat
                room={selectedRoom}
                fallback={{ label: t('Reply with a choice'), onOpen: () => setShowScripted(true) }}
                onReply={(requestId, outcome) => onLiveReply?.(selected, requestId, outcome)}
              />
            )}
            {showScripted ? (
              <div className="betrayals-inbox__live-decisions" role="list">
                {renderMessage(selected, false)}
              </div>
            ) : canFollowUpDiscussedIncoming(selected) ||
              hasOpenFollowUp(selected) ||
              !selected.response ? (
              <details className="betrayals-inbox__live-decisions">
                <summary>{t('Reply to the request')}</summary>
                <div role="list">{renderMessage(selected, false)}</div>
              </details>
            ) : null}
          </div>
        ) : (
          <div className="inbox-list">
            {resources && (
              <div
                className="betrayals-inbox__wallet"
                role="group"
                aria-label={t('Social resources')}
              >
                {(Object.keys(BETRAYALS_RESOURCE_NAMES) as (keyof SocialResources)[]).map((key) => (
                  <span key={key}>
                    <span aria-hidden="true">{BETRAYALS_RESOURCE_ICONS[key]}</span>{' '}
                    {t(BETRAYALS_RESOURCE_NAMES[key])}: {resources[key]}
                  </span>
                ))}
              </div>
            )}
            {interactions.length ? (
              <div className="inbox-sections">
                {alliances.length > 0 && (
                  <section
                    className="inbox-section"
                    aria-label={t('Alliance proposals and decisions')}
                  >
                    <h3 className="inbox-section__title">
                      {t('Alliance proposals and votes')} · {alliances.length}
                    </h3>
                    <div className="inbox-section__list" role="list">
                      {alliances.map((entry) => renderMessage(entry))}
                    </div>
                  </section>
                )}
                {messages.length > 0 && (
                  <section className="inbox-section" aria-label={t('Messages')}>
                    <h3 className="inbox-section__title">{t('Messages')}</h3>
                    <div className="inbox-section__list" role="list">
                      {messages.map((entry) => renderMessage(entry))}
                    </div>
                  </section>
                )}
                {history.length > 0 && (
                  <details className="inbox-section inbox-section--history">
                    <summary className="inbox-section__title inbox-section__title--resolved">
                      {t('History')} · {history.length}
                    </summary>
                    <div className="inbox-section__list" role="list">
                      {history.map((entry) => renderMessage(entry))}
                    </div>
                  </details>
                )}
              </div>
            ) : (
              <p className="inbox-empty">{t('No incoming interactions.')}</p>
            )}
          </div>
        )}
      </div>
      {blockedReply && (
        <InboxReplyDialog
          block={blockedReply}
          availableEnergy={resources?.energy}
          energyRecharge={energyRecharge}
          onClose={() =>
            setBlockedReply((current) => (current === blockedReply ? undefined : current))
          }
        />
      )}
    </dialog>
  )
}

export function BetrayalsLiveIncomingNotice({
  interaction,
  room,
  hasRealityMode,
  availableEnergy,
  energyRecharge,
  onOpenLive,
  onRespond,
  onLater,
}: {
  interaction: IncomingInteraction
  room: BetrayalsLiveRoom
  hasRealityMode: boolean
  availableEnergy?: number
  energyRecharge?: EnergyRechargeOffer
  onOpenLive: () => void
  onRespond: (answer: IncomingAction) => void
  onLater: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const [available, setAvailable] = useState(false)
  const [blockedReply, setBlockedReply] = useState<BlockedReply>()
  const continueButton = useRef<HTMLButtonElement>(null)
  const { seasonId, day, afterVote } = room
  const { response, speaker } = interaction

  useEffect(() => {
    const controller = new AbortController()
    void getBetrayalsLiveStatus(
      { seasonId, day, room: 'private', afterVote },
      controller.signal
    ).then(({ connection, usage }) => {
      if (!controller.signal.aborted) setAvailable(connection === 'ready' && !usage?.reason)
    })
    return () => controller.abort()
  }, [seasonId, day, afterVote])

  useEffect(() => {
    if (response) continueButton.current?.focus({ preventScroll: true })
  }, [available, response])

  if (!available) return null
  return (
    <section
      className="betrayals-inbox-card-theme betrayals-live-incoming-notice"
      aria-label={t('Incoming message')}
    >
      <div className="inbox-item">
        <div className="betrayals-inbox__card-heading">
          <IncomingInboxCardHeader
            avatar={
              <PlayerAvatar
                size="sm"
                player={{
                  id: speaker.id,
                  name: room.speakers[0].name,
                  avatar: speaker.portrait ?? '',
                  status: 'active',
                }}
                showRelationshipOutline={false}
                showEvictedStyle={false}
              />
            }
            sender={room.speakers[0].name}
            typeLabel={t(interaction.title ?? cards[interaction.kind].label)}
            status={interaction.required && !response ? t('Reply required') : undefined}
            icon={cards[interaction.kind].icon}
          />
          <button
            type="button"
            className="inbox-action inbox-action--dismiss betrayals-live-incoming-notice__later"
            aria-label={t(response ? 'Close' : 'Later')}
            onClick={onLater}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {response ? (
          <>
            <IncomingFeedback interaction={interaction} />
            <div className="inbox-item__actions">
              <button
                ref={continueButton}
                type="button"
                className="inbox-action inbox-action--positive"
                onClick={onLater}
              >
                {t('Continue')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="inbox-item__text">{t(interaction.text)}</p>
            <IncomingReplies
              interaction={interaction}
              hasRealityMode={hasRealityMode}
              onOpenLive={onOpenLive}
              onRespond={onRespond}
              onBlockedReply={setBlockedReply}
            />
          </>
        )}
      </div>
      {blockedReply && (
        <InboxReplyDialog
          block={blockedReply}
          availableEnergy={availableEnergy}
          energyRecharge={energyRecharge}
          closeLabel="Back"
          onClose={() => setBlockedReply(undefined)}
        />
      )}
    </section>
  )
}
