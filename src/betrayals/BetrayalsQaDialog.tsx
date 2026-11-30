import { useLayoutEffect, useRef, useState } from 'react'
import { CASTLE_ROLE_CATALOG, castleRoleFor } from './castleRoles'
import { QA_DESTINATIONS, qaDestinationReached, type QaAdvance } from './castleQa'
import type { ChallengeGame } from './challengeRotation'
import { requiredRecruiterId } from './recruitment'
import type { Run } from './run'
import { phaseLabel } from './seasonPhases'
import { socialWalletFor } from './socialResources'
import './ceremonyActions.css'
import './BetrayalsQaDialog.css'

type QaCommand = QaAdvance | 'replay-ending'

const quickActions = [
  ['phase', 'Simulate next phase'],
  ['day', 'Simulate full day'],
  ['season', 'Simulate to season result'],
] as const

export function BetrayalsQaDialog({
  run,
  onClose,
  onSimulate,
  challenge,
}: {
  run: Run
  onClose: () => void
  onSimulate: (advance: QaCommand) => Promise<string>
  challenge?: {
    games: Pick<ChallengeGame, 'key' | 'title'>[]
    currentGame?: string
    overrideKey?: string
    onChange: (key: string) => void
  }
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [destination, setDestination] = useState<(typeof QA_DESTINATIONS)[number][0]>('round-table')
  const active = run.seats.filter(({ exit }) => !exit)
  const role = castleRoleFor(run, run.humanId)
  const player = run.seats.find(({ id }) => id === run.humanId)
  const resources = socialWalletFor(run, run.humanId)
  const publicShieldId = run.publicShield?.day === run.day ? run.publicShield.id : undefined
  const recruiterId = requiredRecruiterId(run)
  const nameOf = (id: string) => run.seats.find((seat) => seat.id === id)?.name ?? id

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal?.()
    if (!element.open) element.setAttribute('open', '')
    return () => element.close?.()
  }, [])

  async function simulate(advance: QaCommand) {
    setBusy(true)
    setStatus('')
    try {
      setStatus(await onSimulate(advance))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="betrayals-utility-dialog betrayals-qa"
      aria-labelledby="betrayals-qa-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <div className="betrayals-utility-dialog__inner" aria-busy={busy || undefined}>
        <header className="betrayals-utility-dialog__header">
          <h2 id="betrayals-qa-title">Castle QA</h2>
          <button
            type="button"
            className="betrayals-utility-dialog__close"
            aria-label="Close QA"
            disabled={busy}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <p className="betrayals-qa__position">
          Day {run.day} · {phaseLabel[run.phase]} · {active.length} guests left
        </p>
        <p className="betrayals-qa__role">
          {role
            ? CASTLE_ROLE_CATALOG[role.roleId].title
            : run.private.betrayers.includes(run.humanId)
              ? 'Betrayer'
              : 'Loyal'}{' '}
          · {player?.exit ? 'Spectating' : 'In play'}
        </p>

        <section className="betrayals-qa__section" aria-label="Season navigation">
          <div className="betrayals-qa__quick">
            {quickActions.map(([advance, label]) => (
              <button
                key={advance}
                type="button"
                className="betrayals-ceremony-action--secondary"
                disabled={busy || Boolean(run.result)}
                onClick={() => void simulate(advance)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="betrayals-qa__jump">
            <label>
              Jump to
              <select
                value={destination}
                disabled={busy || Boolean(run.result)}
                onChange={(event) => {
                  const target = QA_DESTINATIONS.find(([key]) => key === event.currentTarget.value)
                  if (target) setDestination(target[0])
                }}
              >
                {QA_DESTINATIONS.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="betrayals-ceremony-action--primary"
              disabled={busy || Boolean(run.result) || qaDestinationReached(run, destination)}
              onClick={() => void simulate(destination)}
            >
              Jump
            </button>
          </div>
          <p>Simulations save progress and skip optional player powers.</p>
          {run.result && (
            <button
              className="betrayals-ceremony-action--primary"
              type="button"
              disabled={busy}
              onClick={() => void simulate('replay-ending')}
            >
              Replay winner reveal, credits and promo
            </button>
          )}
          {status && <p role="status">{status}</p>}
        </section>

        {challenge?.games.length ? (
          <section className="betrayals-qa__section" aria-label="Minigame controls">
            <label>
              Current minigame
              <select
                value={challenge.overrideKey ?? ''}
                disabled={busy}
                onChange={(event) => challenge.onChange(event.currentTarget.value)}
              >
                <option value="">Automatic rotation</option>
                {challenge.games.map(({ key, title }) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <p>Ready to play · {challenge.currentGame}</p>
          </section>
        ) : null}

        <details className="betrayals-qa__section">
          <summary>Inspect season state</summary>
          <dl className="betrayals-qa__state">
            <dt>Pot</dt>
            <dd>{run.pot.toLocaleString()}</dd>
            <dt>Immunity</dt>
            <dd>{run.immunityId ? nameOf(run.immunityId) : 'None'}</dd>
            <dt>Public Shield</dt>
            <dd>{publicShieldId ? nameOf(publicShieldId) : 'None'}</dd>
            <dt>Night Shields</dt>
            <dd>{run.private.nightShieldIds.map(nameOf).join(', ') || 'None'}</dd>
            <dt>Recruiter</dt>
            <dd>{recruiterId ? nameOf(recruiterId) : 'None'}</dd>
            <dt>Round Table</dt>
            <dd>
              {run.tableCount
                ? `Count ${run.tableCount.round}`
                : run.runoffIds?.length
                  ? `Runoff · ${run.runoffIds.map(nameOf).join(', ')}`
                  : 'No count in progress'}
            </dd>
            <dt>Social resources</dt>
            <dd>
              Energy {resources.energy} · Influence {resources.influence} · Info {resources.info}
            </dd>
            <dt>Presentation</dt>
            <dd>{run.presentation?.join(', ') || 'None'}</dd>
          </dl>
        </details>

        <details className="betrayals-qa__section">
          <summary>Inspect cast roles</summary>
          <ul className="betrayals-qa__cast">
            {run.seats.map(({ id, name, exit }) => {
              const card = castleRoleFor(run, id)
              const faction = run.private.betrayers.includes(id) ? 'Betrayer' : 'Loyal'
              return (
                <li key={id}>
                  {name} · {faction}
                  {card ? ` · ${CASTLE_ROLE_CATALOG[card.roleId].title} (${card.status})` : ''}
                  {exit
                    ? ` · ${exit.cause === 'banished' ? 'Banished' : 'Night exit'} D${exit.day}`
                    : ''}
                </li>
              )
            })}
          </ul>
        </details>
      </div>
    </dialog>
  )
}
