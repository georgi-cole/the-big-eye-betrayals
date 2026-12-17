import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import GameBackButton from '../components/ui/GameBackButton/GameBackButton'
import { usePresentationReducedMotion } from '../services/presentation/usePresentationReducedMotion'
import type { Ballot, Run, Seat, TableCount } from './run'
import { MAX_TABLE_ROUNDS } from './run'
import { tableLeaderboard, tableSwayResponse } from './table'
import { RoundTableShot } from './RoundTableShot'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './RoundTableFeed.css'
import './ceremonyActions.css'

type RoundTableFeedProps = {
  run: Run
  reducedMotion?: boolean
  onCountComplete?: () => void
  actionsTarget?: HTMLElement | null
}

const visibleLeaders = 5

function BallotGuest({
  seat,
  name,
  children,
}: {
  seat?: Seat
  name: string
  children?: ReactNode
}) {
  return (
    <strong className="round-table-ballot__guest">
      {seat?.portrait && <img src={seat.portrait} alt="" decoding="async" />}
      <span>
        {name}
        {children}
      </span>
    </strong>
  )
}

function featuredBallot(ballots: readonly Ballot[], start: number, stop: number) {
  const leadersAt = (end: number) => {
    const rows = tableLeaderboard(ballots.slice(0, end), Infinity).rows
    return rows
      .filter((row) => row.votes === rows[0].votes)
      .map(({ id }) => id)
      .join(',')
  }
  for (let end = stop; end > start; end--) {
    if (leadersAt(end) !== leadersAt(end - 1)) return ballots[end - 1]
  }
  return ballots[stop - 1]
}

function CountFeed({
  count,
  actionsTarget,
  seats,
  reducedMotion,
  onComplete,
  recap,
}: {
  count: TableCount
  actionsTarget?: HTMLElement | null
  seats: readonly Seat[]
  reducedMotion?: boolean
  onComplete?: () => void
  recap?: string
}) {
  const { t, castName } = useBetrayalsLanguage()
  const { ballots, round, tiedIds } = count
  const perShot = Math.ceil(ballots.length / 4)
  const shots = Math.ceil(ballots.length / Math.max(1, perShot))
  const [shot, setShot] = useState(0)
  const [reviewOpen, setReviewOpen] = useState(false)
  const complete = Boolean(recap || reducedMotion) || shot > shots || !shots
  const visible = complete ? ballots.length : Math.min(shot * perShot, ballots.length)
  const notified = useRef(false)
  const revealed = ballots.slice(0, visible)
  const { rows: leaders, hiddenTie } = tableLeaderboard(revealed, visibleLeaders)
  const totals = reviewOpen ? tableLeaderboard(ballots, Infinity).rows : []

  const cast = new Map(
    seats.map((seat) => [seat.id, { ...seat, name: castName(seat.id, seat.name) }])
  )
  const featured = Array.from({ length: shots }, (_, index) =>
    featuredBallot(ballots, index * perShot, Math.min((index + 1) * perShot, ballots.length))
  )
  const ballot = featured[shot - 1]
  const featuredIds = featured.map(({ voterId }) => voterId)
  const voter = ballot && cast.get(ballot.voterId)
  const nominee = ballot && cast.get(ballot.targetId)
  const dialog = useRef<HTMLDialogElement>(null)
  const dialogOpen = !complete || reviewOpen

  function viewAllVotes() {
    setShot(shots + 1)
    setReviewOpen(true)
  }

  useEffect(() => {
    const element = dialog.current
    if (!dialogOpen || !element) return
    element.showModal?.()
    if (!element.open) element.setAttribute('open', '')
    return () => {
      element.close?.()
      element.removeAttribute('open')
    }
  }, [dialogOpen])

  useEffect(() => {
    if (!complete || notified.current) return
    notified.current = true
    onComplete?.()
  }, [complete, onComplete])

  const reviewButton = complete && (
    <button
      type="button"
      className="round-table-feed__utility betrayals-ceremony-action--compact"
      onClick={viewAllVotes}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M5 3h10v14H5zM8 7h4m-4 3h4m-4 3h4" />
      </svg>
      {t('All Votes')}
    </button>
  )

  return (
    <>
      {!recap && (
        <section
          className="round-table-feed round-table-feed--count"
          aria-label={t('Round Table vote count')}
        >
          <div className="round-table-feed__lineup">
            {leaders.length > 0 && (
              <ol className="round-table-feed__leaders" aria-label={t('Current vote leaders')}>
                {leaders.map(({ id, votes }) => {
                  const seat = cast.get(id)
                  const name = seat?.name ?? t('Contestant')
                  return (
                    <li key={id}>
                      <span className="round-table-feed__portrait" aria-hidden="true">
                        {seat?.portrait ? <img src={seat.portrait} alt="" /> : name.slice(0, 1)}
                      </span>
                      <span className="round-table-feed__name" title={name}>
                        {name}
                      </span>
                      <strong
                        key={votes}
                        aria-label={t(votes === 1 ? '{count} vote' : '{count} votes', {
                          count: votes,
                        })}
                      >
                        {votes}
                      </strong>
                    </li>
                  )
                })}
              </ol>
            )}
            {!leaders.length && hiddenTie && (
              <p className="round-table-feed__tie">
                {t('{count}-way tie for the lead', { count: hiddenTie.size })}
              </p>
            )}
          </div>
          <p className="round-table-feed__sr-only" role="status">
            {complete &&
              (tiedIds.length
                ? t(
                    round >= MAX_TABLE_ROUNDS
                      ? 'Draw among {count} tied guests'
                      : 'Runoff among {count} tied guests',
                    { count: tiedIds.length }
                  )
                : t('The count is complete.'))}
          </p>
        </section>
      )}
      {actionsTarget === undefined
        ? reviewButton
        : actionsTarget && createPortal(reviewButton, actionsTarget)}
      {dialogOpen &&
        createPortal(
          <dialog
            ref={dialog}
            className="round-table-ballot"
            aria-label={t(reviewOpen ? 'All Round Table votes' : 'Round Table ballot reveal')}
            onCancel={(event) => {
              event.preventDefault()
              if (reviewOpen) setReviewOpen(false)
              else setShot(shots + 1)
            }}
          >
            {reviewOpen ? (
              <div className="round-table-ballot__frame round-table-ballot__frame--review">
                <header className="round-table-ballot__header">
                  <span>{recap ? t('Final ballot') : t('Round {round} votes', { round })}</span>
                  <GameBackButton
                    label={t(recap ? 'Back to Cocktails' : 'Return to vote totals')}
                    onClick={() => setReviewOpen(false)}
                  />
                </header>
                <div className="round-table-ballot__ledger" tabIndex={0}>
                  {recap && <p className="round-table-ballot__recap">{recap}</p>}
                  <ul className="round-table-ballot__ranking" aria-label={t('All vote totals')}>
                    {totals.map(({ id, votes }) => (
                      <li key={id}>
                        <span>{cast.get(id)?.name ?? t('Contestant')}</span>
                        <strong
                          aria-label={t(votes === 1 ? '{count} vote' : '{count} votes', {
                            count: votes,
                          })}
                        >
                          {votes}
                        </strong>
                      </li>
                    ))}
                  </ul>
                  <ol className="round-table-ballot__votes" aria-label={t('All ballots')}>
                    {ballots.map(({ voterId, targetId, weight }) => (
                      <li key={voterId}>
                        <BallotGuest
                          seat={cast.get(voterId)}
                          name={cast.get(voterId)?.name ?? t('Contestant')}
                        />
                        <span>{t('voted for')}</span>
                        <BallotGuest
                          seat={cast.get(targetId)}
                          name={cast.get(targetId)?.name ?? t('Contestant')}
                        >
                          {weight === 2 && <small aria-label={t('double vote')}> x2</small>}
                        </BallotGuest>
                      </li>
                    ))}
                  </ol>
                </div>
                <strong className="round-table-ballot__vote-count">
                  {t('{count} votes cast', { count: ballots.length })}
                </strong>
              </div>
            ) : (
              <div className="round-table-ballot__frame">
                <div className="round-table-ballot__camera">
                  <RoundTableShot
                    cast={seats}
                    featuredIds={featuredIds}
                    focusId={voter?.id}
                    close={Boolean(voter)}
                  />
                </div>
                <header className="round-table-ballot__header">
                  <span>{t(round > 1 ? 'Runoff' : 'Round Table')}</span>
                  <strong>
                    {visible} / {ballots.length}
                  </strong>
                </header>
                <div className="round-table-ballot__lower-third">
                  {voter && nominee ? (
                    <div className="round-table-ballot__card" key={shot} aria-live="polite">
                      <p>
                        <BallotGuest seat={voter} name={voter.name} /> {t('voted for')}{' '}
                        <BallotGuest seat={nominee} name={nominee.name}>
                          {ballot?.weight === 2 && <small aria-label={t('double vote')}> x2</small>}
                        </BallotGuest>
                      </p>
                    </div>
                  ) : (
                    <p className="round-table-ballot__sealed">{t('The ballots are sealed.')}</p>
                  )}
                  <div className="round-table-ballot__actions">
                    <button
                      type="button"
                      className="round-table-feed__utility"
                      onClick={viewAllVotes}
                    >
                      {t('All Votes')}
                    </button>
                    <button
                      type="button"
                      className="round-table-ballot__advance"
                      onClick={() => setShot(shot + 1)}
                    >
                      {shot === 0
                        ? t('Reveal first votes')
                        : shot < shots
                          ? t('Next votes')
                          : t('Show vote totals')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </dialog>,
          document.body
        )}
    </>
  )
}

export function RoundTableFeed(props: RoundTableFeedProps) {
  const { t } = useBetrayalsLanguage()
  const { run, reducedMotion, onCountComplete, actionsTarget } = props
  const systemReducedMotion = usePresentationReducedMotion()
  const immediate = reducedMotion || systemReducedMotion
  if (run.phase === 'cocktail' && run.lastTable?.blind === false) {
    const { revealedBallots, banishedId, tiedByDraw, tally } = run.lastTable
    const guest = run.seats.find(({ id }) => id === banishedId)
    const role = guest?.exit?.revealedRole
    const count = tally[banishedId] ?? 0
    const result = tiedByDraw
      ? t('A draw decided the banishment.')
      : t('{count} votes decided the banishment.', { count })
    if (!revealedBallots?.length) return null
    return (
      <CountFeed
        key={`${run.id}:${run.day}:cocktail`}
        count={{ round: 1, ballots: revealedBallots, tiedIds: [] }}
        seats={run.seats}
        actionsTarget={actionsTarget}
        recap={[
          t('{name} was banished.', { name: guest?.name ?? t('A guest') }),
          role && t('They were a {role}.', { role: t(role === 'betrayer' ? 'Betrayer' : 'Loyal') }),
          result,
        ]
          .filter(Boolean)
          .join(' ')}
      />
    )
  }
  if (run.tableCount) {
    return (
      <CountFeed
        key={`${run.id}:${run.day}:${run.phase}:${run.tableCount.round}`}
        count={run.tableCount}
        actionsTarget={actionsTarget}
        seats={run.seats}
        reducedMotion={immediate}
        onComplete={onCountComplete}
      />
    )
  }
  const response = tableSwayResponse(run, t)
  const challenged = run.seats.find(({ id }) => id === run.tableSway?.targetId)
  const action =
    run.tableSway?.stance === 'defend'
      ? 'You defended {name}.'
      : run.tableSway?.stance === 'question'
        ? 'You asked about {name}.'
        : 'You challenged {name}.'
  return response ? (
    <p className="round-table-feed__call" role="status">
      {challenged && <strong>{t(action, { name: challenged.name })} </strong>}
      {response}
    </p>
  ) : null
}
