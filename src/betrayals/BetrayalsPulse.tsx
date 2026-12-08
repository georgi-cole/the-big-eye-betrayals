import { useEffect, useRef, useState } from 'react'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import HubmateChoiceChip from '../components/SocialPanelV2/HubmateChoiceChip'
import GameBackButton from '../components/ui/GameBackButton/GameBackButton'
import '../components/HousePulse/HousePulse.css'
import { compareReportAccounts } from './investigationEvidence'
import type { InvestigationAction } from './investigation'
import type { GameLogEntry } from './gameLog'
import { InvestigationAccountCard } from './InvestigationAccountCard'
import { BetrayalsIntelConnections } from './BetrayalsIntelConnections'
import { InvestigationButton } from './BetrayalsInvestigationOptions'
import type { InvestigationControls } from './socialInvestigation'
import { isVoteClaim, witnessReply } from './investigationRecords'
import type { pulseView } from './pulseView'
import { CASTLE_ROLE_CATALOG } from './castleRoles'
import type { privateRoleIntel } from './roleCoordination'
import type { Contestant } from './run'
import './betrayals-pulse.css'

const tabs = ['Today', 'Intel', 'Commitments'] as const
export type PulseLocation = { tab: (typeof tabs)[number]; guestId?: string }
type View = ReturnType<typeof pulseView>

function Timelines({ entries, day }: { entries: readonly GameLogEntry[]; day: number }) {
  const { t } = useBetrayalsLanguage()
  const byDay = new Map<number, GameLogEntry[]>()
  for (const entry of entries) {
    const events = byDay.get(entry.day) ?? []
    events.push(entry)
    byDay.set(entry.day, events)
  }
  return (
    <div className="pulse-timeline">
      {Array.from(byDay.entries())
        .sort(([first], [second]) => second - first)
        .map(([entryDay, events]) => (
          <details key={entryDay} open={entryDay === day || undefined}>
            <summary>
              {t('Day')} {entryDay}
              <span>
                {t(events.length === 1 ? '{count} event' : '{count} events', {
                  count: events.length,
                })}
              </span>
            </summary>
            <ol>
              {events.map(({ text, kind }, index) => (
                <li key={index} data-kind={kind}>
                  {t(text)}
                </li>
              ))}
            </ol>
          </details>
        ))}
      {!byDay.size && <p className="pulse-empty">{t('Your season journal is ready.')}</p>}
    </div>
  )
}

function Commitments({
  view,
  day,
  humanId,
  name,
}: {
  view: View
  day: number
  humanId: string
  name: (id: string) => string
}) {
  const { t } = useBetrayalsLanguage()
  const { alliances, commitments, watches, witnesses, accounts } = view
  return (
    <ul className="pulse-commitments">
      {alliances.map(({ id, name, memberIds, defaultFounder, conclave }) => (
        <li key={id}>
          <strong>
            {defaultFounder
              ? t(conclave ? "{name}'s Conclave alliance" : "{name}'s alliance", {
                  name: defaultFounder,
                })
              : name}
          </strong>
          <span>
            {memberIds
              .map((member) =>
                member === humanId
                  ? t('You')
                  : (view.guests.find(({ id }) => id === member)?.name ?? t('Guest'))
              )
              .join(', ')}
          </span>
        </li>
      ))}
      {witnesses.map((request) => {
        const { reportId, day: askedDay } = request
        const account = accounts.find(({ id }) => id === reportId)
        if (!account?.speakerId) return null
        return (
          <li key={`${askedDay}:${reportId}`}>
            <strong>{t('{name} · witness', { name: name(account.speakerId) })}</strong>
            <span>
              {t('Day {day}', { day: askedDay })} · {t(witnessReply(request))}
            </span>
          </li>
        )
      })}
      {watches.map(({ guestId, watcherId, day: askedDay, status }) => (
        <li key={askedDay}>
          <strong>
            {t('{name} · watch {guest}', { name: name(watcherId), guest: name(guestId) })}
          </strong>
          <span>
            {t('Day')} {askedDay} ·{' '}
            {t(
              {
                waiting: 'Waiting for the next Social phase',
                declined: 'Declined',
                reported: 'Account added to Intel',
                missed: 'Could not see enough',
              }[status]
            )}
          </span>
        </li>
      ))}
      {commitments.map(({ actorId, recipientId, suspectId, day: agreed, pledgeResult }, index) => {
        const own = actorId === humanId
        const guestId = own ? recipientId : actorId
        const status =
          pledgeResult === 'void'
            ? 'No longer applicable'
            : pledgeResult
              ? (own ? pledgeResult.recipient : pledgeResult.actor)
                ? 'They kept the agreement'
                : 'They changed their vote'
              : agreed === day
                ? 'Awaiting the vote'
                : 'Outcome unclear'
        return (
          <li key={`${agreed}:${guestId}:${index}`}>
            <strong>
              {suspectId
                ? t('{name} · vote for {guest}', { name: name(guestId), guest: name(suspectId) })
                : t('{name} · vote agreement', { name: name(guestId) })}
            </strong>
            <span>
              {t('Day {day}', { day: agreed })} · {t(status)}
            </span>
          </li>
        )
      })}
      {!alliances.length && !commitments.length && !watches.length && !witnesses.length && (
        <li className="pulse-empty">
          {t('Your alliances, vote agreements and witness arrangements will appear here.')}
        </li>
      )}
    </ul>
  )
}

export function BetrayalsPulse({
  day,
  humanId,
  entries,
  view,
  roleIntel,
  roleIntelGuests,
  initial,
  onClose,
  onUnlock,
  onAction,
  investigation,
}: {
  day: number
  humanId: string
  entries: readonly GameLogEntry[]
  view?: View
  roleIntel?: ReturnType<typeof privateRoleIntel>
  roleIntelGuests?: readonly Contestant[]
  initial: PulseLocation
  onClose: () => void
  onUnlock: () => void
  onAction: (action: InvestigationAction) => void
  investigation?: InvestigationControls
}) {
  const { t } = useBetrayalsLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const [tab, setTab] = useState(initial.tab)
  const [guestId, setGuestId] = useState(initial.guestId ?? '')
  const [savedOnly, setSavedOnly] = useState(false)
  const [compareIds, setCompareIds] = useState<string[]>([])
  const activeTab = view ? tab : 'Today'
  const name = (id: string) =>
    id === humanId
      ? t('You')
      : ((view?.guests ?? roleIntelGuests)?.find((guest) => guest.id === id)?.name ?? t('Guest'))
  const readings = roleIntel?.readings.filter(({ targetId }) => !guestId || guestId === targetId)
  const claims = roleIntel?.claims.filter(({ guestId: speaker }) => !guestId || guestId === speaker)
  const roleRecords = Boolean(readings?.length || claims?.length) && (
    <details className="pulse-ballots" open>
      <summary>{t('Private Castle Role records')}</summary>
      <ul>
        {readings?.map(({ day, targetId, hasRole }) => (
          <li key={'reading:' + day}>
            {t(
              hasRole
                ? 'Night {day}. {target} held a Castle Role.'
                : 'Night {day}. {target} held no Castle Role.',
              { day, target: name(targetId) }
            )}
          </li>
        ))}
        {claims?.map(({ day, guestId: speaker, claim }) => (
          <li key={'claim:' + day + ':' + speaker}>
            {t('Day {day} · {guest} claimed {role}. (Unverified)', {
              day,
              guest: name(speaker),
              role: t(claim === 'loyal' ? 'Loyal' : CASTLE_ROLE_CATALOG[claim].title),
            })}
          </li>
        ))}
      </ul>
    </details>
  )
  const accounts =
    view?.accounts.filter(
      (account) =>
        (!guestId || account.guestId === guestId) && (!savedOnly || view.saved.includes(account.id))
    ) ?? []
  const selected = compareIds.flatMap((id) => {
    const account = view?.accounts.find((item) => item.id === id)
    return account ? [account] : []
  })
  const recent = view?.accounts.filter((report) => report.day === day && report.claim).slice(0, 2)
  const notes = Object.entries(view?.notes ?? {}).filter(
    ([id, note]) => (!guestId || id === guestId) && note.text
  )

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      element.showModal()
      return () => element.close()
    }
    element.setAttribute('open', '')
    return () => element.removeAttribute('open')
  }, [])

  function chooseForComparison(id: string) {
    setCompareIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current.slice(-1), id]
    )
  }

  return (
    <dialog
      ref={dialog}
      className="betrayals-pulse"
      aria-labelledby="betrayals-pulse-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <header className="betrayals-pulse__header">
        <div>
          <span className="betrayals-pulse__day">{t('Day {day}', { day })}</span>
          <h2 id="betrayals-pulse-title">{t(view ? 'My Pulse' : 'Season log')}</h2>
        </div>
        <GameBackButton className="betrayals-pulse__back" label={t('Go back')} onClick={onClose} />
      </header>
      {view && (
        <nav className="betrayals-pulse__tabs" aria-label={t('My Pulse sections')}>
          {tabs.map((item) => (
            <button
              type="button"
              key={item}
              aria-pressed={activeTab === item}
              onClick={() => setTab(item)}
            >
              {t(item)}
            </button>
          ))}
        </nav>
      )}
      <div className="betrayals-pulse__content" key={activeTab}>
        {activeTab === 'Today' && (
          <>
            {!view && roleRecords}
            {recent && recent.length > 0 && (
              <section className="pulse-new" aria-label={t('New intel today')}>
                <header>
                  <h3>{t('New intel')}</h3>
                  <button type="button" onClick={() => setTab('Intel')}>
                    {t('Open Intel')}
                  </button>
                </header>
                {recent.map((account) => (
                  <InvestigationAccountCard
                    key={account.id}
                    account={account}
                    name={name}
                    inPulse
                  />
                ))}
              </section>
            )}
            <Timelines
              entries={view ? entries : entries.filter(({ kind }) => kind !== 'conversation')}
              day={day}
            />
            {!view && (
              <section className="betrayals-pulse__unlock">
                <p>{t('Keep your intel, agreements and private notes together in My Pulse.')}</p>
                <button type="button" onClick={onUnlock}>
                  {t('Unlock My Pulse')}
                </button>
              </section>
            )}
          </>
        )}
        {view && activeTab === 'Intel' && (
          <>
            <div className="pulse-tools">
              <div className="pulse-tools__top">
                <span>{guestId ? name(guestId) : t('All guests')}</span>
                <button
                  type="button"
                  className="house-pulse__link"
                  aria-pressed={savedOnly}
                  onClick={() => setSavedOnly(!savedOnly)}
                >
                  {t('Saved only')}
                </button>
              </div>
              <div
                className="investigation-choices investigation-choices--scroll"
                role="group"
                aria-label={t('Filter intel by guest')}
              >
                <button
                  type="button"
                  className="hubmate-choice-chip"
                  aria-pressed={!guestId}
                  onClick={() => setGuestId('')}
                >
                  {t('All guests')}
                </button>
                {view.guests.map(({ id, name, portrait }) => (
                  <HubmateChoiceChip
                    key={id}
                    player={{ id, name, avatar: portrait ?? '', status: 'active' }}
                    label={name}
                    selected={guestId === id}
                    onClick={() => setGuestId(id)}
                  />
                ))}
              </div>
            </div>
            {!savedOnly && roleRecords}
            {!savedOnly && (
              <BetrayalsIntelConnections
                connections={view.connections.filter(
                  ({ guestIds }) => !guestId || guestIds.includes(guestId)
                )}
                coverFocus={view.coverFocus}
                accounts={view.accounts}
                name={name}
                investigation={investigation}
              />
            )}
            {selected.length > 0 && (
              <section className="pulse-comparison" aria-label={t('Compare accounts')}>
                <header>
                  <h3>{t('Compare accounts')}</h3>
                  <button type="button" onClick={() => setCompareIds([])}>
                    {t('Clear')}
                  </button>
                </header>
                <div>
                  {selected.map((account) => (
                    <InvestigationAccountCard
                      key={account.id}
                      account={account}
                      name={name}
                      inPulse
                    />
                  ))}
                </div>
                <p role="status">
                  {selected.length === 2
                    ? t(compareReportAccounts(selected[0], selected[1]))
                    : t('Choose another account.')}
                </p>
              </section>
            )}
            {notes.length > 0 && (
              <details className="pulse-ballots">
                <summary>{t('Private notes')}</summary>
                <ul>
                  {notes.map(([id, note]) => (
                    <li key={id}>
                      <strong>{name(id)}</strong> {'\u00b7'} {note.text}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {view.votes.length > 0 && (
              <details className="pulse-ballots">
                <summary>{t('Round Table ballots')}</summary>
                {view.votes.map(({ day, ballots }) => (
                  <section key={day}>
                    <h3>
                      {t('Day')} {day}
                    </h3>
                    <ul>
                      {ballots
                        .filter(
                          ({ voterId, targetId }) =>
                            !guestId || guestId === voterId || guestId === targetId
                        )
                        .map(({ voterId, targetId }) => (
                          <li key={voterId}>
                            {name(voterId)} {t('voted for')} {name(targetId)}.
                          </li>
                        ))}
                    </ul>
                  </section>
                ))}
              </details>
            )}
            <div className="pulse-accounts">
              {accounts.map((account) => {
                const request = view.witnesses.find(
                  ({ day: askedDay, reportId }) => askedDay === day && reportId === account.id
                )
                const witness =
                  account.access === 'firsthand' &&
                  account.speakerId &&
                  isVoteClaim(account.claim) &&
                  !account.claim.denies
                return (
                  <InvestigationAccountCard key={account.id} account={account} name={name} inPulse>
                    <button
                      type="button"
                      aria-pressed={view.saved.includes(account.id)}
                      onClick={() => onAction({ kind: 'save', reportId: account.id })}
                    >
                      {t(view.saved.includes(account.id) ? 'Saved' : 'Save')}
                    </button>
                    {account.claim && (
                      <button
                        type="button"
                        aria-pressed={compareIds.includes(account.id)}
                        onClick={() => chooseForComparison(account.id)}
                      >
                        {t('Compare')}
                      </button>
                    )}
                    {witness &&
                      (request ? (
                        <small>{t(witnessReply(request))}</small>
                      ) : (
                        investigation?.open && (
                          <InvestigationButton
                            investigation={investigation}
                            action={{ kind: 'witness', reportId: account.id }}
                          >
                            {t('Ask to testify')}
                          </InvestigationButton>
                        )
                      ))}
                  </InvestigationAccountCard>
                )
              })}
              {!accounts.length && (
                <p className="pulse-empty">
                  {t(
                    savedOnly
                      ? 'No saved accounts match this guest.'
                      : 'Observe a guest or ask what someone saw to start a case.'
                  )}
                </p>
              )}
            </div>
          </>
        )}
        {view && activeTab === 'Commitments' && (
          <Commitments view={view} day={day} humanId={humanId} name={name} />
        )}
      </div>
    </dialog>
  )
}
