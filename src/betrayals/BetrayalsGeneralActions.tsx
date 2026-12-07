import { useEffect, useRef, useState } from 'react'
import type { Player } from '../types'
import ActionCard from '../components/SocialPanelV2/ActionCard'
import HubmateChoiceChip from '../components/SocialPanelV2/HubmateChoiceChip'
import { ALLIANCE_LIMITS } from '../social/reality/allianceIdentity'
import { BetrayalsAllianceChip } from './BetrayalsAllianceGroup'
import {
  allianceActionCards,
  GROUP_ALLIANCE_CHANGES,
  MEMBER_ALLIANCE_CHANGES,
} from './allianceActionCards'
import { allianceConsultationDescription, allianceVoteWindow } from './allianceConsultation'
import {
  conclaveMeetingHistory,
  conclaveVotePlanOpen,
  isConclaveVoteAgenda,
  SECRET_MEETING_AGENDAS,
  type SecretMeetingAgenda,
} from './dayMeetings'
import {
  activeCastleAlliances,
  canManageCastleAlliance,
  defaultAllianceFounder,
  type CastleAllianceChange,
} from './allianceRecords'
import {
  consultableAlliances,
  isGeneralSocialMove,
  MAX_CHAT_GUESTS,
  MIN_CHAT_GUESTS,
} from './generalSocial'
import type { AllianceMoveDetails, GeneralSocialMove } from './generalSocial'
import { generalActionCards } from './generalSocialCards'
import type { CastleAlliance, Phase, RealityPreset, SocialEntry } from './run'
import { socialMoveCost } from './socialResources'
import { BETRAYALS_RESOURCE_ICONS } from './socialResourcePresentation'
import { canUseBetrayalsAction, isPremiumBetrayalsAction } from './premiumAccess'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

type Props = {
  contacts: readonly Player[]
  energy: number
  realityMode: RealityPreset
  phase: Phase
  day: number
  actorId: string
  notes: readonly SocialEntry[]
  hasRealityMode: boolean
  betrayerContactIds?: readonly string[]
  voteTargetIds?: readonly string[]
  alliance?: CastleAlliance
  member?: Player
  onUpgrade?: () => void
  onMove?: (
    kind: GeneralSocialMove,
    guestIds: readonly string[],
    details?: AllianceMoveDetails
  ) => void
  onAllianceChange?: (id: string, change: CastleAllianceChange, value?: string) => void
}

function secretMeetingCard(agenda: SecretMeetingAgenda, t: (source: string) => string) {
  switch (agenda) {
    case 'banish':
      return {
        title: t('Plan a banishment'),
        description: t('Pick a guest and sound out your teammates before the Round Table.'),
        icon: '🗳️',
      }
    case 'warn':
      return {
        title: t('Share a warning'),
        description: t('Privately warn teammates who are drawing suspicion.'),
        icon: '👁️',
      }
    case 'cover':
      return {
        title: t('Coordinate cover'),
        description: t('Ask teammates whether they can give you cover in public.'),
        icon: '🛡️',
      }
    case 'night':
      return {
        title: t('Compare night options'),
        description: t('Hear who your teammates are considering for tonight.'),
        icon: '🌙',
      }
    case 'cut-loose':
      return {
        title: t('Sound out support against a teammate'),
        description: t('Ask the other teammates about voting against a Betrayer you know.'),
        icon: '🕯️',
      }
  }
}

export function BetrayalsGeneralActions({
  contacts,
  energy,
  realityMode,
  phase,
  day,
  actorId,
  notes,
  hasRealityMode,
  betrayerContactIds = [],
  voteTargetIds,
  alliance,
  member,
  onUpgrade,
  onMove,
  onAllianceChange,
}: Props) {
  const { t } = useBetrayalsLanguage()
  const [selected, setSelected] = useState<
    GeneralSocialMove | CastleAllianceChange | SecretMeetingAgenda
  >()
  const [invited, setInvited] = useState<string[]>([])
  const [consultedId, setConsultedId] = useState<string>()
  const [guestId, setGuestId] = useState<string>()
  const [name, setName] = useState('')
  const [filter, setFilter] = useState('all')
  const section = useRef<HTMLElement>(null)
  const picker = useRef<HTMLDivElement>(null)

  const invitedGuests = contacts.filter(({ id }) => invited.includes(id))
  const multiselect = selected === 'group-chat' || selected === 'found-alliance'
  const minimum =
    selected === 'found-alliance' &&
    betrayerContactIds.length > 0 &&
    invitedGuests.every(({ id }) => betrayerContactIds.includes(id))
      ? 1
      : MIN_CHAT_GUESTS
  const maximum = selected === 'found-alliance' ? ALLIANCE_LIMITS.groupMembers - 1 : MAX_CHAT_GUESTS
  const choosingConsultation = selected === 'consult-alliance'
  const choosingPitch = selected === 'sway-alliance'
  const choosingAlliance = choosingConsultation || choosingPitch
  const changes =
    alliance && onAllianceChange
      ? (member ? MEMBER_ALLIANCE_CHANGES : GROUP_ALLIANCE_CHANGES).filter((change) =>
          canManageCastleAlliance(alliance, actorId, change, member?.id)
        )
      : []
  const selectedChange = changes.find((change) => change === selected)
  const changeCard = selectedChange && allianceActionCards[selectedChange]
  const choosingName = selectedChange === 'rename' || selectedChange === 'suggest-rename'

  function allianceTitle(group: CastleAlliance) {
    const founder = defaultAllianceFounder(group, notes)
    return founder ? t("{name}'s alliance", { name: founder }) : group.name
  }
  const groupName = alliance ? allianceTitle(alliance) : ''
  const activeIds = [actorId, ...contacts.map(({ id }) => id)]
  const groups = consultableAlliances(notes, actorId, activeIds)
  const council = groups.find(
    ({ id }) =>
      id === (alliance?.id ?? consultedId ?? (groups.length === 1 ? groups[0]?.id : undefined))
  )
  const choosingCouncil = choosingAlliance && !alliance && groups.length > 1
  const councilId = council?.id
  const subjects = council
    ? contacts.filter(
        ({ id }) =>
          !council.memberIds.includes(id) && (!voteTargetIds || voteTargetIds.includes(id))
      )
    : []
  const secretMembers = betrayerContactIds.filter(
    (id) => !alliance || alliance.memberIds.includes(id)
  )
  const canCutLoose =
    allianceVoteWindow(phase) &&
    secretMembers.length > 1 &&
    secretMembers.some((id) => !voteTargetIds || voteTargetIds.includes(id))
  const canPlanBanishment =
    alliance?.conclave &&
    allianceVoteWindow(phase) &&
    contacts.some(
      ({ id }) => !betrayerContactIds.includes(id) && (!voteTargetIds || voteTargetIds.includes(id))
    )
  const availableAgendas =
    onMove &&
    !member &&
    secretMembers.length &&
    (alliance ? alliance.conclave : filter === 'all' || filter === 'strategic')
      ? SECRET_MEETING_AGENDAS.filter((agenda) => {
          if (agenda === 'banish') return canPlanBanishment
          return agenda !== 'cut-loose' || canCutLoose
        })
      : []
  const secretAgenda = availableAgendas.find((agenda) => agenda === selected)
  const selectedMove = secretAgenda
    ? 'secret-meeting'
    : selected && isGeneralSocialMove(selected)
      ? selected
      : undefined
  const conclaveHistory = conclaveMeetingHistory(notes, actorId, day)
  const plannedTargets = new Set(conclaveHistory.votePlans.values())
  const eligibleVoteTargets = voteTargetIds ?? activeIds
  function newSecretVoteTargets(agenda: SecretMeetingAgenda) {
    return contacts.filter(
      ({ id }) =>
        (agenda === 'banish' ? !betrayerContactIds.includes(id) : secretMembers.includes(id)) &&
        eligibleVoteTargets.includes(id) &&
        !plannedTargets.has(id)
    )
  }
  const choosingSecretTarget = isConclaveVoteAgenda(secretAgenda)
  const secretTargets = choosingSecretTarget ? newSecretVoteTargets(secretAgenda) : undefined
  const showPicker =
    multiselect ||
    choosingCouncil ||
    choosingPitch ||
    choosingSecretTarget ||
    selectedChange === 'invite' ||
    choosingName
  const invitees = alliance
    ? contacts.filter(
        ({ id }) =>
          !alliance.memberIds.includes(id) &&
          (!alliance.conclave || betrayerContactIds.includes(id)) &&
          !notes.some(
            (note) =>
              note.day === day &&
              note.alliance?.id === alliance.id &&
              note.allianceChange === 'invite' &&
              note.suspectId === id
          )
      )
    : []
  const inviteClosed =
    !invitees.length || (alliance?.memberIds.length ?? 0) >= ALLIANCE_LIMITS.groupMembers
  const guestChoices = multiselect
    ? contacts
    : choosingPitch && council
      ? subjects
      : choosingSecretTarget
        ? secretTargets
        : selectedChange === 'invite'
          ? invitees
          : undefined
  const guestLabel = t(
    choosingPitch || choosingSecretTarget ? 'Choose a vote target' : 'Choose a guest'
  )

  useEffect(() => {
    if (!showPicker) return
    picker.current?.scrollIntoView?.({ block: 'nearest' })
    picker.current?.focus({ preventScroll: true })
  }, [showPicker, selected])

  useEffect(() => {
    if (choosingAlliance && !alliance && filter === 'alliance' && councilId)
      section.current?.scrollIntoView?.({ block: 'nearest' })
  }, [choosingAlliance, alliance, councilId, filter])

  const costFor = (kind: GeneralSocialMove) =>
    socialMoveCost(kind, realityMode, Math.max(MIN_CHAT_GUESTS, invitedGuests.length))
  function unavailable(kind: GeneralSocialMove) {
    if (
      kind !== 'secret-meeting' &&
      notes.some((note) => note.day === day && note.actorId === actorId && note.kind === kind)
    )
      return 'Already used today.'
    if (
      contacts.length < MIN_CHAT_GUESTS &&
      (kind === 'group-chat' || (kind === 'found-alliance' && !betrayerContactIds.length))
    )
      return 'You need at least two guests.'
    if (
      kind === 'found-alliance' &&
      activeCastleAlliances(notes, new Set(activeIds)).filter(({ memberIds }) =>
        memberIds.includes(actorId)
      ).length >= ALLIANCE_LIMITS.groupsPerMember
    )
      return 'You already belong to two alliances.'
    if ((kind === 'consult-alliance' || kind === 'sway-alliance') && !groups.length)
      return 'You need an active alliance or personal pact.'
    if (kind === 'sway-alliance' && alliance && !subjects.length) return 'No guests available.'
    if (energy < costFor(kind).energy)
      return t('Requires {amount} Energy.', { amount: costFor(kind).energy })
  }

  function secretUnavailable(agenda: SecretMeetingAgenda) {
    if (isConclaveVoteAgenda(agenda)) {
      if (!conclaveVotePlanOpen(conclaveHistory, eligibleVoteTargets))
        return t('Today’s vote plan is settled.')
      if (!newSecretVoteTargets(agenda).length) return t('No new targets available.')
    } else if (conclaveHistory.usedAgendas.has(agenda)) return t('Already used today.')
    return unavailable('secret-meeting')
  }

  const readyMove =
    onMove &&
    selectedMove &&
    canUseBetrayalsAction(selectedMove, hasRealityMode) &&
    !(secretAgenda ? secretUnavailable(secretAgenda) : unavailable(selectedMove)) &&
    (!multiselect || invitedGuests.length >= minimum) &&
    (!choosingAlliance || !!council) &&
    (!choosingPitch || subjects.some(({ id }) => id === guestId)) &&
    (!choosingSecretTarget || secretTargets?.some(({ id }) => id === guestId))
  const readyChange =
    alliance &&
    selectedChange &&
    (selectedChange === 'invite'
      ? !inviteClosed && invitees.some(({ id }) => id === guestId)
      : !choosingName ||
        (name.trim().length >= 2 && name.trim() !== groupName && name.trim() !== alliance.name))

  function chooseAction(next?: GeneralSocialMove | CastleAllianceChange | SecretMeetingAgenda) {
    setSelected(next === selected ? undefined : next)
    setInvited([])
    setConsultedId(undefined)
    setGuestId(undefined)
    setName(next === 'rename' ? groupName : '')
  }

  function chooseGuest(id: string) {
    if (!multiselect) {
      setGuestId(guestId === id ? undefined : id)
      return
    }
    setInvited((ids) =>
      ids.includes(id)
        ? ids.filter((entry) => entry !== id)
        : ids.length < maximum
          ? [...ids, id]
          : ids
    )
  }

  function execute() {
    if (readyMove && selectedMove) {
      if (choosingConsultation) onMove?.(selectedMove, [], { allianceId: councilId })
      else if (choosingPitch)
        onMove?.(selectedMove, [], { allianceId: councilId, subjectId: guestId })
      else if (secretAgenda)
        onMove?.(selectedMove, [], {
          agenda: secretAgenda,
          subjectId: guestId,
          ...(alliance?.conclave ? { allianceId: alliance.id } : {}),
        })
      else onMove?.(selectedMove, multiselect ? invitedGuests.map(({ id }) => id) : [])
    } else if (readyChange && alliance && selectedChange) {
      const value = choosingName ? name.trim() : selectedChange === 'invite' ? guestId : member?.id
      onAllianceChange?.(alliance.id, selectedChange, value)
    }
    chooseAction()
  }

  const actions = onMove
    ? generalActionCards.filter((action) => {
        if (action.id === 'sway-alliance' && !allianceVoteWindow(phase)) return false
        if (action.id === 'secret-meeting') return false
        return alliance
          ? !member &&
              !alliance.conclave &&
              (action.id === 'consult-alliance' || action.id === 'sway-alliance')
          : filter === 'all' || filter === action.category
      })
    : []
  const memberName =
    member?.name ?? contacts.find(({ id }) => id === alliance?.coLeaderId)?.name ?? ''
  const headingLabel = t(
    alliance?.conclave
      ? 'Conclave alliance actions'
      : alliance
        ? 'Alliance actions'
        : 'Around the castle'
  )
  const executeLabel = t(
    changeCard
      ? alliance?.conclave && selectedChange === 'invite'
        ? 'Invite teammate'
        : changeCard.execute
      : choosingConsultation
        ? 'Consult'
        : choosingPitch
          ? 'Make the case'
          : secretAgenda
            ? 'Meet in secret'
            : 'Execute'
  )
  const nameLabel = t(
    selectedChange === 'suggest-rename' ? 'Suggested alliance name' : 'New alliance name'
  )

  return (
    <section
      className={`sp2-moves betrayals-general-actions${alliance ? ' betrayals-alliance-actions' : ''}`}
      ref={section}
      aria-label={alliance ? headingLabel : t('General actions')}
    >
      <div className="sp2-moves__top">
        <div className="sp2-moves__heading">
          <span className="sp2-section-heading__title">{headingLabel}</span>
          <button
            className="sp2-execute"
            type="button"
            aria-label={alliance ? executeLabel : t('Execute general action')}
            disabled={!readyMove && !readyChange}
            onClick={execute}
          >
            {executeLabel}
          </button>
        </div>
        {!alliance && (
          <div
            className="sp2-move-filters"
            role="tablist"
            aria-label={t('General action categories')}
          >
            {Object.entries({
              all: 'All',
              friendly: 'Friendly',
              strategic: 'Strategic',
              alliance: 'Alliances',
            }).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                className={filter === id ? 'is-active' : undefined}
                aria-selected={filter === id}
                onClick={() => {
                  setFilter(id)
                  chooseAction()
                }}
              >
                {t(label)}
              </button>
            ))}
          </div>
        )}
        {showPicker && (
          <div
            ref={picker}
            className="sp2-consult-alliance-picker betrayals-action-picker"
            role="group"
            tabIndex={-1}
            aria-label={t(
              multiselect
                ? selected === 'group-chat'
                  ? 'Group Chat guests'
                  : 'Alliance invitees'
                : choosingAlliance
                  ? 'Alliance consultation'
                  : choosingSecretTarget
                    ? 'Secret meeting target'
                    : choosingName
                      ? 'Alliance name'
                      : 'Invite a guest'
            )}
          >
            {choosingCouncil && (
              <div
                className="betrayals-alliance-choice"
                role="group"
                aria-label={t('Choose an alliance')}
              >
                <span className="betrayals-action-picker__label">{t('Choose an alliance')}</span>
                <div className="sp2-consult-alliance-picker__chips">
                  {groups.map((group) => (
                    <BetrayalsAllianceChip
                      key={group.id}
                      name={
                        allianceTitle(group) ||
                        t('Pact with {name}', {
                          name: contacts.find(({ id }) => id === group.memberIds[1])?.name ?? '',
                        })
                      }
                      selected={councilId === group.id}
                      onClick={() => {
                        setConsultedId(councilId === group.id ? undefined : group.id)
                        setGuestId(undefined)
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
            {guestChoices && (
              <div className="betrayals-alliance-choice" role="group" aria-label={guestLabel}>
                <span
                  className="betrayals-action-picker__label"
                  aria-live={multiselect ? 'polite' : undefined}
                >
                  {multiselect
                    ? t('Choose {minimum}-{maximum} guests · {count} selected', {
                        minimum,
                        maximum,
                        count: invitedGuests.length,
                      })
                    : guestLabel}
                </span>
                {guestChoices.length > 0 ? (
                  <div className="sp2-consult-alliance-picker__chips">
                    {guestChoices.map((guest) => (
                      <HubmateChoiceChip
                        key={guest.id}
                        player={guest}
                        selected={multiselect ? invited.includes(guest.id) : guestId === guest.id}
                        onClick={() => chooseGuest(guest.id)}
                      />
                    ))}
                  </div>
                ) : (
                  <span className="sp2-consult-alliance-picker__empty">
                    {t('No guests available.')}
                  </span>
                )}
              </div>
            )}
            {choosingName && (
              <label className="sp2-alliance-name-field">
                <span className="betrayals-action-picker__label">{nameLabel}</span>
                <input
                  value={name}
                  minLength={2}
                  maxLength={32}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
            )}
          </div>
        )}
      </div>
      {member && !changes.length ? (
        <p className="betrayals-alliance-no-actions">
          {t('No management actions for {name}.', { name: member.name })}
        </p>
      ) : (
        <div className="sp2-action-grid">
          {actions.map((action) => {
            const reason = unavailable(action.id)
            const cost = costFor(action.id)
            return (
              <ActionCard
                key={action.id}
                action={{
                  ...action,
                  title: t(action.title),
                  description: t(
                    action.id === 'consult-alliance'
                      ? allianceConsultationDescription(phase)
                      : action.id === 'found-alliance' && betrayerContactIds.length
                        ? 'Invite guests to form an alliance. Known teammates will accept.'
                        : action.description
                  ),
                  baseCost: cost.energy,
                }}
                costs={cost}
                resourceIcons={BETRAYALS_RESOURCE_ICONS}
                selected={selected === action.id}
                premiumLocked={!hasRealityMode && isPremiumBetrayalsAction(action.id)}
                onPremiumLockedClick={onUpgrade}
                disabled={Boolean(reason)}
                disabledMessage={reason && t(reason)}
                onClick={() => chooseAction(action.id)}
              />
            )
          })}
          {availableAgendas.map((agenda) => {
            const reason = secretUnavailable(agenda)
            const cost = costFor('secret-meeting')
            const card = secretMeetingCard(agenda, t)
            const replanning = isConclaveVoteAgenda(agenda) && conclaveHistory.latestVotePlan
            return (
              <ActionCard
                key={agenda}
                action={{
                  ...card,
                  title: replanning && agenda === 'banish' ? t('Replan banishment') : card.title,
                  description: replanning
                    ? t('Choose a different target to replace today’s plan.')
                    : card.description,
                  id: 'secret-meeting:' + agenda,
                  category: 'strategic',
                  baseCost: cost.energy,
                }}
                costs={cost}
                resourceIcons={BETRAYALS_RESOURCE_ICONS}
                selected={secretAgenda === agenda}
                disabled={Boolean(reason)}
                disabledMessage={reason && t(reason)}
                onClick={() => chooseAction(agenda)}
              />
            )
          })}
          {changes.map((change) => {
            const card = allianceActionCards[change]
            const params = { alliance: groupName, name: memberName }
            return (
              <ActionCard
                key={change}
                action={{
                  id: 'alliance:' + change,
                  category: 'alliance',
                  title:
                    alliance?.conclave && change === 'invite'
                      ? t('Invite a teammate')
                      : t(card.title, params),
                  description:
                    alliance?.conclave && change === 'invite'
                      ? t('Invite a known teammate into this private alliance.')
                      : t(card.description, params),
                  icon: card.icon,
                  baseCost: 0,
                }}
                resourceIcons={BETRAYALS_RESOURCE_ICONS}
                selected={selectedChange === change}
                disabled={change === 'invite' && inviteClosed}
                disabledMessage={t('No eligible guests to invite.')}
                onClick={() => chooseAction(change)}
              />
            )
          })}
        </div>
      )}
    </section>
  )
}
