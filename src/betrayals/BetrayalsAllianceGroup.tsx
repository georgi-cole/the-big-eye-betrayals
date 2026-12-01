import PlayerAvatar from '../components/PlayerAvatar/PlayerAvatar'
import HubmateChoiceChip from '../components/SocialPanelV2/HubmateChoiceChip'
import type { Player } from '../types'
import type { CastleAlliance } from './run'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

export function BetrayalsAllianceChip({
  name,
  selected,
  onClick,
}: {
  name: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`sp2-consult-alliance-chip${selected ? ' is-active' : ''}`}
      aria-pressed={selected}
      title={name}
      onClick={onClick}
    >
      <span className="sp2-consult-alliance-chip__name">{name}</span>
    </button>
  )
}

export function BetrayalsAllianceGroup({
  group,
  actor,
  contacts,
  selectedMember,
  onChooseMember,
}: {
  group: CastleAlliance
  actor: Player
  contacts: readonly Player[]
  selectedMember?: string
  onChooseMember: (id: string) => void
}) {
  const { t } = useBetrayalsLanguage()
  const members = contacts.filter(({ id }) => group.memberIds.includes(id))
  const memberName = (id: string | undefined) =>
    id === actor.id ? t('You') : members.find((guest) => guest.id === id)?.name
  const leader = memberName(group.leaderId)
  const deputy = memberName(group.coLeaderId)
  return (
    <section className="sp2-hubmates betrayals-alliance-summary" aria-label={group.name}>
      <div className="betrayals-alliance-summary__heading">
        <h2>{group.name}</h2>
        <span>{t('{count} active', { count: members.length + 1 })}</span>
      </div>
      <div className="betrayals-alliance-roles">
        {leader && <span>{t('Leader · {name}', { name: leader })}</span>}
        {deputy && <span>{t('Co-leader · {name}', { name: deputy })}</span>}
      </div>
      <div
        className="sp2-consult-alliance-picker__chips"
        role="group"
        aria-label={t('Alliance members')}
      >
        <span className="hubmate-choice-chip betrayals-alliance-member">
          <PlayerAvatar player={actor} size="sm" showRelationshipOutline={false} />
          {t('You')}
        </span>
        {members.map((guest) => (
          <HubmateChoiceChip
            key={guest.id}
            player={guest}
            selected={selectedMember === guest.id}
            onClick={() => onChooseMember(guest.id)}
          />
        ))}
      </div>
    </section>
  )
}
